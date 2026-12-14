// Life around the Ashen Camp: the clearings between the five roads, and who lives in them.
//   upper left  - the Résumé Works, a steampunk shop of résumés, with the old robot spider walking its beat outside
//   upper right - a little beach, half sand and half water, with Nibbles the shark
//   lower right - the camp kitchen: tent, cookfire and Tank (a Snorlax), fast asleep
//   bottom      - a sand volleyball court (Sir Wade and Monsieur LeBeau, mid-rally)
//   lower left  - the training yard (built in camp.js)
//   centre      - Autumn by the fire, with his two cats
// Zones are in screen space (sx east, sy north), like everything else in camp.js.
import * as THREE from 'three';
import { S, faceScreen, glowTexture } from './geo.js';
import { buildAdventurer, buildAutumn, makeKnight, makeWynn, makeShark, makeTank, makeSpiderBot, makeCat, LOOKS, bustFor } from './characters.js';
import { Fire, textSprite } from './effects.js';
import * as P from './props.js';
import { trialCleared, fourRoadsDone, hasGun } from '../game/build.js';
import { state, save } from '../game/state.js';

const TAU = Math.PI * 2;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const sstep = THREE.MathUtils.smoothstep;
export const toS = (x, z) => ({ sx: x * Math.SQRT1_2 - z * Math.SQRT1_2, sy: -x * Math.SQRT1_2 - z * Math.SQRT1_2 });
const at = (sx, sy) => S(sx, sy);
const lam = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
const basic = (color, extra = {}) => new THREE.MeshBasicMaterial({ color, toneMapped: false, ...extra });
function part(parent, geo, m, x = 0, y = 0, z = 0, shadow = true) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = shadow;
  o.receiveShadow = true;
  parent.add(o);
  return o;
}
// a cylinder from p to q (world points), added to a batch
function stick(b, p, q, r, color) {
  const dx = q[0] - p[0];
  const dy = q[1] - p[1];
  const dz = q[2] - p[2];
  const len = Math.hypot(dx, dy, dz);
  const geo = new THREE.CylinderGeometry(r, r * 1.15, len, 5);
  geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / len, dy / len, dz / len)));
  b.add(geo, color, { pos: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2] });
}

// ---------------- zones ----------------
export const COURT = { sx: 0, sy: -10.6, hx: 3.0, hy: 1.55, rot: -0.5 }; // turned so the net faces the camera
const CA = [Math.cos(COURT.rot), Math.sin(COURT.rot)]; // across the net, player to player
const CN = [-CA[1], CA[0]]; // along the net
const courtS = (a, n) => [COURT.sx + a * CA[0] + n * CN[0], COURT.sy + a * CA[1] + n * CN[1]];
const cAt = (a, n) => at(...courtS(a, n));
export const BEACH = { sx: 6.35, sy: 8.74, rx: 4.9, ry: 4.6 };
export const KITCHEN = { sx: 10.0, sy: -3.3, r: 3.7 };
export const SHOP = { sx: -6.6, sy: 9.0, hx: 3.0, hy: 2.3 };
export const WATER_Y = -0.14;
const BU = [0.588, 0.809]; // beach "up": away from the fire
const BV = [0.809, -0.588]; // along the shore

function courtD(sx, sy) {
  const dx = sx - COURT.sx;
  const dy = sy - COURT.sy;
  return Math.max(Math.abs(dx * CA[0] + dy * CA[1]) / COURT.hx, Math.abs(dx * CN[0] + dy * CN[1]) / COURT.hy);
}
const shopD = (sx, sy) => Math.max(Math.abs(sx - SHOP.sx) / SHOP.hx, Math.abs(sy - SHOP.sy) / SHOP.hy);
const kitchenD = (sx, sy) => Math.hypot(sx - KITCHEN.sx, sy - KITCHEN.sy) / KITCHEN.r;
function beachUV(sx, sy) {
  const dx = sx - BEACH.sx;
  const dy = sy - BEACH.sy;
  return { u: dx * BU[0] + dy * BU[1], v: dx * BV[0] + dy * BV[1] };
}
// The beach's shape: the sand is the near half of an oval; the water is a bay that keeps opening
// out between the Gate and Forge roads all the way to the edge of the world. The two roads leave
// the fire 36° either side of the beach, so the bay can widen by sin 36° per step and still keep
// two units clear of each road. 1 on the edge, < 1 inside.
const BEACH_D = Math.hypot(BEACH.sx, BEACH.sy);
const SEA_FAR = 42; // the bay fades into the horizon about here
export const seaHalfW = (u) => Math.max(BEACH.rx, 0.588 * (BEACH_D + u) - 2.0);
const beachE = (u, v) => (u <= 0 ? Math.hypot(v / BEACH.rx, u / BEACH.ry) : Math.max(Math.abs(v) / seaHalfW(u), u / SEA_FAR));
const shore = (v) => 1.0 + 0.35 * Math.sin(v * 1.1 + 0.6);
// beach-local (u, v) to screen
const beachS = (u, v) => [BEACH.sx + u * BU[0] + v * BV[0], BEACH.sy + u * BU[1] + v * BV[1]];
const beachAt = (u, v) => at(...beachS(u, v));
function depthUV(u, v) {
  return clamp01((u - shore(v)) / 0.9) * clamp01((0.96 - beachE(u, v)) / 0.16);
}
// 0 on land, rising to 1 in the deepest water
export function waterDepth(x, z) {
  const { sx, sy } = toS(x, z);
  const { u, v } = beachUV(sx, sy);
  return depthUV(u, v);
}

// How flat the ground is kept (1 = dead flat), for the terrain.
export function zoneFlat(x, z) {
  const { sx, sy } = toS(x, z);
  const { u, v } = beachUV(sx, sy);
  return Math.max(
    1 - sstep(courtD(sx, sy), 1.0, 1.5),
    1 - sstep(beachE(u, v), 1.0, 1.6),
    1 - sstep(kitchenD(sx, sy), 0.9, 1.4),
    1 - sstep(shopD(sx, sy), 1.0, 1.5),
  );
}
// Height added on top of the (flattened) terrain: a sandy bank and the water's bed.
export function zoneHeight(x, z) {
  const { sx, sy } = toS(x, z);
  const { u, v } = beachUV(sx, sy);
  const e = beachE(u, v);
  if (e > 1.6) return 0;
  return 0.02 * (1 - sstep(e, 1.0, 1.6)) - 0.62 * depthUV(u, v);
}
// true where scatter (grass, rocks, bushes) should stay away
export function inZone(x, z, pad = 0) {
  const { sx, sy } = toS(x, z);
  const { u, v } = beachUV(sx, sy);
  return courtD(sx, sy) < 1 + pad || beachE(u, v) < 1 + pad || kitchenD(sx, sy) < 1 + pad || shopD(sx, sy) < 1 + pad;
}
const SAND = new THREE.Color(0xa58c5c);
const WET = new THREE.Color(0x6e5c40);
const BED = new THREE.Color(0x22383c);
const COURT_SAND = new THREE.Color(0x9a8256);
const TRAMPLED = new THREE.Color(0x4f4232);
const COBBLE = new THREE.Color(0x4a4440);
// Ground colour inside the zones (n2 is a 0..1 noise for ragged edges).
export function zoneColor(x, z, c, n2) {
  const { sx, sy } = toS(x, z);
  c.lerp(COURT_SAND, 1 - sstep(courtD(sx, sy), 0.92, 1.1 + n2 * 0.25));
  const { u, v } = beachUV(sx, sy);
  const e = beachE(u, v);
  c.lerp(SAND, 1 - sstep(e, 0.95, 1.08 + n2 * 0.2));
  if (e < 1.05) {
    const d = depthUV(u, v);
    c.lerp(WET, clamp01(1 - Math.abs(u - shore(v) - 0.1) / 0.55) * 0.8);
    c.lerp(BED, sstep(d, 0.1, 0.5));
  }
  c.lerp(TRAMPLED, (1 - sstep(kitchenD(sx, sy), 0.6, 1.0 + n2 * 0.3)) * 0.75);
  c.lerp(COBBLE, (1 - sstep(shopD(sx, sy), 0.85, 1.1 + n2 * 0.25)) * 0.85);
}

// ---------------- dialogue ----------------
// A talk handler in main.js opens whatever an interactable's talk() returns.
function cycler(lines, per) {
  let i = 0;
  return () => {
    const out = [];
    for (let k = 0; k < per; k++) out.push(lines[(i + k) % lines.length]);
    i = (i + per) % lines.length;
    return out;
  };
}
function picker(pool, n) {
  return () => {
    const rest = pool.slice();
    const out = [];
    while (out.length < n && rest.length) out.push(rest.splice(Math.floor(Math.random() * rest.length), 1)[0]);
    return out;
  };
}

// Lines that remember which ones you've heard (saved), so the camp knows when you've heard them all.
// random: pick unheard lines first; otherwise go round in order.
function tracked(key, lines, per, random) {
  heardLines[key] = lines.length;
  let i = 0;
  return () => {
    state.heard ||= {};
    const seen = new Set(state.heard[key] || []);
    let idx = [];
    if (random) {
      const fresh = lines.map((_, k) => k).filter((k) => !seen.has(k));
      const rest = lines.map((_, k) => k).filter((k) => seen.has(k));
      const shuffle = (a) => a.sort(() => Math.random() - 0.5);
      idx = [...shuffle(fresh), ...shuffle(rest)].slice(0, per);
    } else {
      for (let k = 0; k < per; k++) idx.push((i + k) % lines.length);
      i = (i + per) % lines.length;
    }
    idx.forEach((k) => seen.add(k));
    state.heard[key] = [...seen];
    save();
    return idx.map((k) => lines[k]);
  };
}
const heardLines = {};
const heardAll = (key) => (state.heard?.[key] || []).length >= heardLines[key];
// once both Sir Wade and Monsieur LeBeau have said everything, each sends you to Autumn (once)
function gunHint(who, lines) {
  if (hasGun() || trialCleared('gate') || fourRoadsDone()) return null;
  if (!heardAll('wade') || !heardAll('lebeau')) return null;
  state.heard ||= {};
  if (state.heard[`${who}Hint`]) return null;
  state.heard[`${who}Hint`] = true;
  state.gunHint = true;
  save();
  return lines;
}

const knightLines = (() => {
  let first = true;
  const more = tracked(
    'wade',
    [
      'Yeah, I know. I’m stuck inside Akhilesh’s portfolio. Trust me, I’ve filed several complaints. None have been answered.',
      'Fun fact: Akhilesh built every polygon of me by hand. In code. If you’re hiring, that’s your cue. I accept payment in tacos.',
      'I asked for a dragon to fight. I got a volleyball net. Honestly? Character development.',
      'You can’t scroll through this portfolio. You have to walk it. Beautiful concept. Terrible for my knees.',
      'Every time someone opens this page, the rally starts over. This is rally number ten thousand. I stopped counting after three.',
      'Don’t tell Monsieur LeBeau, but I practise my serves in the training yard. The training dummy has requested a restraining order.',
      'See Autumn by the fire? Masked, quiet, two cats. I still say: final boss energy. Keep your distance.',
      'I asked the developer for guns. He gave me a volleyball. I asked for freedom. He gave me another dialogue line.'
    ],
    2,
    true,
  );
  return () => {
    const hint = gunHint('wade', [
      'Okay. You’ve officially heard every line I’ve got. The developer only wrote so many.',
      'So here’s a bonus one. Go talk to Autumn. He’s been sitting on something by that fire. Something that goes bang.',
      'You didn’t hear it from me. I’m a knight. Knights don’t snitch. Much.',
    ]);
    if (hint) return hint;
    if (first) {
      first = false;
      return [
         'Oh! A visitor. Hey! Yes, I know I’m a knight trapped inside Akhilesh’s portfolio. Trust me, I’m still processing that too.',
         'Well, while I’m stuck in someone’s portfolio, I might as well make the most of it. So I’ve decided to become the greatest volleyball player this kingdom has ever seen.'
      ];
    }
    return more();
  };
})();

const wynnMore = tracked(
  'lebeau',
  [
    "Keep your eyes on the ball, ma belle, not on the knight. He talks enough for both of us. Trust me, cher.",

    "Forty years on the road, and here I am... a volleyball setter. Ah, la vie! At least I've still got my charm.",

    "The trick is soft hands, mon ami. Works with cards, works with people... and works wonders with the ladies.",

    "Bumpwell thinks he's winning. I let him think it. A gentleman knows when to let another man have his little victories.",

    "There's a shark down at the beach who plays better than both of us. Magnifique teeth, terrible manners. Quel dommage!",

    "Ah, Rouage! Now there's a fellow with a few screws loose. Wonderful chap, though. Got a heart bigger than his toolbox.",

    "Sir Wade keeps blabbering about being trapped in some portfolio. I keep telling him to enjoy the game. He never listens.",

    "Well, hello there, gorgeous. Name's Remy. But for you, cher, you can call me whenever you like."
  ],
  3,
  false,
);
const wynnLines = () =>
  gunHint('lebeau', [
    'Ah, cher. I am out of stories. Even a card shark runs out of cards eventually.',
    'But Autumn, now... Autumn has an ace up his sleeve. A very loud ace.',
    'Go ask him about it, mon ami. And maybe do not tell the knight I sent you.',
  ]) || wynnMore();

// ---------------- the volleyball court (bottom) ----------------
function netTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const x = c.getContext('2d');
  x.strokeStyle = 'rgba(225,218,200,0.9)';
  x.lineWidth = 4;
  for (let i = 0; i <= 256; i += 14) {
    x.beginPath();
    x.moveTo(i, 8);
    x.lineTo(i, 64);
    x.stroke();
  }
  for (let j = 10; j <= 64; j += 13) {
    x.beginPath();
    x.moveTo(0, j);
    x.lineTo(256, j);
    x.stroke();
  }
  x.fillStyle = 'rgba(236,230,214,1)';
  x.fillRect(0, 0, 256, 10);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildCourt({ scene, b, addCol, updaters, interactables }) {
  const C = COURT;
  const line = (a1, n1, a2, n2) => {
    const a = cAt(a1, n1);
    const c = cAt(a2, n2);
    const m = cAt((a1 + a2) / 2, (n1 + n2) / 2);
    const len = Math.hypot(c.x - a.x, c.z - a.z);
    b.add(new THREE.BoxGeometry(0.07, 0.02, len + 0.07), 0xd8ccae, { pos: [m.x, 0.035, m.z], rot: [0, Math.atan2(c.x - a.x, c.z - a.z), 0], jitter: 0.02 });
  };
  line(-2.6, -1.25, 2.6, -1.25);
  line(-2.6, 1.25, 2.6, 1.25);
  line(-2.6, -1.25, -2.6, 1.25);
  line(2.6, -1.25, 2.6, 1.25);

  // net and posts
  const pa = cAt(0, -1.6);
  const pb = cAt(0, 1.6);
  for (const p of [pa, pb]) {
    b.add(new THREE.CylinderGeometry(0.055, 0.07, 1.75, 6), 0x3a2c20, { pos: [p.x, 0.875, p.z] });
    b.add(new THREE.CylinderGeometry(0.16, 0.2, 0.12, 6), 0x2c241c, { pos: [p.x, 0.06, p.z] });
  }
  const nc = cAt(0, 0);
  const netLen = Math.hypot(pb.x - pa.x, pb.z - pa.z);
  const net = new THREE.Mesh(
    new THREE.PlaneGeometry(netLen, 0.72),
    new THREE.MeshLambertMaterial({ map: netTexture(), transparent: true, alphaTest: 0.08, side: THREE.DoubleSide, emissive: 0x2a2620 }),
  );
  net.position.set(nc.x, 1.3, nc.z);
  const dir = S(CN[0], CN[1]);
  net.rotation.y = Math.atan2(-dir.z, dir.x);
  scene.add(net);
  for (let k = 0; k <= 6; k++) {
    const q = cAt(0, -1.6 + (3.2 * k) / 6);
    addCol([{ x: q.x, z: q.z, r: 0.18 }]);
  }

  // a ball bag and a water jug by the sideline
  const bag = cAt(-2.8, -1.8);
  b.add(new THREE.IcosahedronGeometry(0.28, 0), 0x6a5a3e, { pos: [bag.x, 0.22, bag.z], scale: [1, 0.8, 1] });
  b.add(new THREE.SphereGeometry(0.15, 8, 6), 0xe8dcc0, { pos: [bag.x + 0.3, 0.15, bag.z - 0.1] });
  const jug = cAt(2.9, -1.7);
  b.add(new THREE.CylinderGeometry(0.13, 0.16, 0.42, 7), 0x7a5a3a, { pos: [jug.x, 0.21, jug.z] });

  // the players
  const knight = makeKnight();
  const wynn = makeWynn();
  knight.root.rotation.y = faceScreen(-CA[0], -CA[1] - 0.25); // facing each other across the net
  wynn.root.rotation.y = faceScreen(CA[0], CA[1] - 0.25);
  scene.add(knight.root, wynn.root);
  const ballMat = lam(0xf0e4c4, { emissive: 0x2a2418 });
  const ball = part(scene, new THREE.SphereGeometry(0.17, 10, 8), ballMat);
  const band = part(ball, new THREE.TorusGeometry(0.17, 0.018, 4, 16), lam(0x3a6aa0), 0, 0, 0, false);
  band.rotation.x = Math.PI / 2;
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.2, 12), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);

  // The match: they rally back and forth; now and then one of them misses, the ball drops on their side,
  // the winner celebrates, and they walk round the net and swap ends. The winner serves the next rally.
  const sideOf = [1, -1]; // which end of the court each player is on: [Sir Wade, Monsieur LeBeau]
  const SX = sideOf.map((s) => s * 2.05); // across the net
  const face = sideOf.map((s) => -s);
  const facing = (i) => faceScreen(-sideOf[i] * CA[0], -sideOf[i] * CA[1] - 0.25);
  const syOf = (i, time) => (i ? Math.sin(time * 0.71 + 2) : Math.sin(time * 0.93)) * 0.75; // along the net
  const hand = (i, time) => ({ sx: SX[i] + face[i] * 0.3, sy: syOf(i, time) });
  const H = 1.25; // seconds per pass
  const MIN_PASSES = 5; // a rally lasts at least this many passes
  const MISS_CHANCE = 0.1; // chance each pass after that is missed
  const DROP = 2.4; // seconds of bouncing ball and celebrating
  const SWAP = 5; // seconds to walk round the net
  const cols = [0, 1].map((i) => {
    const q = cAt(SX[i], 0);
    const c = { x: q.x, z: q.z, r: 0.42 };
    addCol([c]);
    return c;
  });
  const its = [
    { id: 'talk:knight', r: 2.3, y: 2.7, label: 'Talk to Sir Wade', bust: bustFor('sirWade', knight), talk: () => ({ name: 'Sir Wade', title: 'Knight of the fourth-Wall', lines: knightLines() }) },
    { id: 'talk:wynn', r: 2.3, y: 2.6, label: 'Talk to Monsieur LeBeau', bust: bustFor('leBeau', wynn), talk: () => ({ name: 'Monsieur LeBeau', title: 'The Cajun Cardmaster', lines: wynnLines() }) },
  ];
  its.forEach((it) => interactables.push(it));
  const rigs = [knight, wynn];
  const lerpAng = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
  const heading = [facing(0), facing(1)];
  const posA = [SX[0], SX[1]]; // where each player stands: a = across the net, n = along it
  const posN = [0, 0];
  const lastPos = [null, null];

  // put player i at court spot (a, n) and pose them
  const place = (i, a, n, dt, t, opts) => {
    posA[i] = a;
    posN[i] = n;
    placeQ(i, cAt(a, n), dt, t, opts);
  };
  // ...or anywhere in the camp (world point q)
  const placeQ = (i, q, dt, t, { reach = 0, walk = 0, cheer = 0, slump = 0, turnTo = null } = {}) => {
    const r = rigs[i];
    const lp = lastPos[i] || q;
    const speed = Math.hypot(q.x - lp.x, q.z - lp.z) / Math.max(dt, 1e-3);
    lastPos[i] = q;
    const want = turnTo !== null ? turnTo : speed > 0.3 && walk ? Math.atan2(q.x - lp.x, q.z - lp.z) : facing(i);
    heading[i] = lerpAng(heading[i], want, Math.min(1, dt * 8));
    r.root.rotation.y = heading[i];
    if (r.light) r.light.intensity = 9 + Math.sin(t * 13 + i * 2) * 0.6 + Math.sin(t * 7.1 + i) * 0.4;
    const hop = cheer ? Math.abs(Math.sin(t * 8)) * 0.14 * cheer : 0;
    r.root.position.set(q.x, reach * reach * 0.14 + hop, q.z);
    r.arms.forEach((arm, j) => {
      arm.rotation.x = -0.35 - reach * 2.5 - cheer * (2.5 + Math.sin(t * 10 + j) * 0.2) + slump * 0.45;
      arm.rotation.z = (j ? -1 : 1) * (0.12 + reach * 0.15 + cheer * 0.25);
    });
    const step = Math.max(walk, Math.min(1, speed * 1.2));
    r.legs.forEach((leg, j) => (leg.rotation.x = Math.sin(t * 9 + j * Math.PI) * 0.45 * step));
    r.body.position.y = Math.abs(Math.sin(t * 9)) * 0.03 * step;
    r.head.rotation.x = -0.35 * reach + slump * 0.45;
    r.head.rotation.y = slump * Math.sin(t * 6) * 0.3;
    cols[i].x = q.x;
    cols[i].z = q.z;
    its[i].x = q.x;
    its[i].z = q.z;
  };
  const setBall = (sx, sy, y, t, spin = 1) => {
    const w = cAt(sx, sy);
    ball.position.set(w.x, y, w.z);
    ball.rotation.set(t * 5 * spin, t * 3 * spin, 0);
    shadow.position.set(w.x, 0.04, w.z);
    shadow.material.opacity = Math.max(0.05, 0.35 - (y - 0.17) * 0.06);
  };
  // a walk along court waypoints [[a, n], ...], f from 0 to 1
  const along = (pts, f) => {
    const seg = pts.slice(1).map((p, k) => Math.hypot(p[0] - pts[k][0], p[1] - pts[k][1]));
    let d = f * seg.reduce((x, y) => x + y, 0);
    for (let k = 0; k < seg.length; k++) {
      if (d <= seg[k] || k === seg.length - 1) {
        const u = seg[k] ? Math.min(1, d / seg[k]) : 1;
        return [pts[k][0] + (pts[k + 1][0] - pts[k][0]) * u, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * u];
      }
      d -= seg[k];
    }
    return pts[pts.length - 1];
  };

  let mode = 'rally';
  let mt = 0; // time in the current mode

  // Before the first-visit intro they stand by the campfire with Sir Wade's ball at his feet.
  // When it's over, Sir Wade picks it up and the two of them walk to the court; the match starts there.
  const FIRE = [
    [-2.9, -0.35],
    [-2.45, 1.45],
  ]; // screen spots left of the fire, clear of the log seats, the stump and the spawn
  const fireBall = [-2.55, -0.95];
  let walkPaths = null;
  let walkT = 1;
  volley.wait = () => {
    mode = 'fire';
    mt = 0;
  };
  volley.play = () => {
    if (mode !== 'fire') return;
    // down past the left of the log seat, then on to their ends of the court
    // (Sir Wade goes round the far post so he never walks through the net)
    walkPaths = [0, 1].map((i) => {
      const end = courtS(SX[i], 0);
      const lane = [FIRE[i], [-3.5 + i * 0.4, -1.7], [-2.7 + i * 0.3, -4.6], [-2.1 + i * 0.2, -7.3]];
      return i === 0 ? [...lane, [1.7, -8.3], end] : [...lane, end];
    });
    const len = (pts) => pts.slice(1).reduce((d, p, k) => d + Math.hypot(p[0] - pts[k][0], p[1] - pts[k][1]), 0);
    walkT = Math.max(...walkPaths.map(len)) / 2.3; // seconds, at a stroll
    mode = 'pickup';
    mt = 0;
  };
  const toFire = (q) => Math.atan2(-q.x, -q.z);
  const carry = (t) => {
    // the ball in Sir Wade's arms, a little in front of him
    const r = rigs[0].root;
    const f = r.rotation.y;
    ball.position.set(r.position.x + Math.sin(f) * 0.42, 1.05 + Math.sin(t * 9) * 0.02, r.position.z + Math.cos(f) * 0.42);
    ball.rotation.set(0, f, 0);
    shadow.position.set(ball.position.x, 0.04, ball.position.z);
    shadow.material.opacity = 0.12;
  };
  let serve = 0; // who serves the first pass of the rally
  let passK = -1;
  let miss = null; // { from, to, target } when the current pass will be missed
  let loser = -1;
  let land = null; // where the missed ball came down, and which way it was going
  let paths = null;

  updaters.push((dt, t) => {
    mt += dt;

    if (mode === 'fire' || mode === 'pickup') {
      // chatting by the fire; on 'pickup' Sir Wade bends for the ball
      const pick = mode === 'pickup' ? clamp01(mt / 0.7) : 0;
      for (let i = 0; i < 2; i++) {
        const q = at(...FIRE[i]);
        const look = i ? Math.atan2(at(...FIRE[0]).x - q.x, at(...FIRE[0]).z - q.z) : toFire(q);
        placeQ(i, q, dt, t, { turnTo: i && Math.sin(t * 0.4) > 0.3 ? look : toFire(q), reach: i === 0 ? Math.sin(pick * Math.PI) * 0.6 : 0 });
      }
      if (pick < 0.5) {
        const w = at(...fireBall);
        ball.position.set(w.x, 0.17, w.z);
        shadow.position.set(w.x, 0.04, w.z);
        shadow.material.opacity = 0.3;
        ball.scale.setScalar(1);
      } else carry(t);
      if (mode === 'pickup' && mt >= 0.7) {
        mode = 'walk';
        mt = 0;
      }
      return;
    }
    if (mode === 'walk') {
      const f = clamp01(mt / walkT);
      for (let i = 0; i < 2; i++) {
        // LeBeau lets Sir Wade lead by a step
        const fi = i ? clamp01((mt - 0.35) / walkT) : f;
        const [sx, sy] = along(walkPaths[i], sstep(fi, 0, 1));
        placeQ(i, at(sx, sy), dt, t, { walk: fi < 1 ? 1 : 0 });
        posA[i] = SX[i];
        posN[i] = 0;
      }
      carry(t);
      if (mt >= walkT + 0.6) {
        serve = 0; // Sir Wade brought the ball, Sir Wade serves
        mode = 'rally';
        mt = 0;
        passK = -1;
        miss = null;
      }
      return;
    }

    if (mode === 'rally') {
      const k = Math.floor(mt / H);
      if (k !== passK) {
        if (miss) {
          // the missed ball has landed
          loser = miss.to;
          land = miss;
          mode = 'drop';
          mt = 0;
        } else {
          passK = k;
          const from = (k + serve) % 2;
          const to = 1 - from;
          if (k >= MIN_PASSES && Math.random() < MISS_CHANCE) {
            const c = hand(to, (k + 1) * H);
            const side = c.sy > 0 ? -1 : 1; // drop it on the open side, away from him
            miss = { from, to, start: hand(from, k * H), target: { sx: SX[to] - face[to] * 0.5, sy: c.sy + side * 1.0 } };
          }
        }
      }
    }

    if (mode === 'rally') {
      const k = passK;
      const p = clamp01(mt / H - k);
      const from = (k + serve) % 2;
      const to = 1 - from;
      const a = hand(from, k * H);
      const c = miss ? miss.target : hand(to, (k + 1) * H);
      const y = miss ? 2.0 + (0.17 - 2.0) * p + 2.5 * 4 * p * (1 - p) : 2.0 + 2.5 * 4 * p * (1 - p);
      setBall(a.sx + (c.sx - a.sx) * p, a.sy + (c.sy - a.sy) * p, y, t);
      ball.scale.setScalar(Math.min(1, mt / 0.3)); // pops back in at the serve
      for (let i = 0; i < 2; i++) {
        const reach = i === from ? clamp01(1 - p / 0.16) : clamp01((p - 0.78) / 0.22);
        place(i, SX[i], syOf(i, mt), dt, t, { reach });
      }
    } else if (mode === 'drop') {
      // the ball bounces and rolls; the winner cheers, the loser hangs his head
      const d = mt;
      const dx = land.target.sx - land.start.sx;
      const dy = land.target.sy - land.start.sy;
      const dl = Math.hypot(dx, dy) || 1;
      const roll = 0.8 * (1 - Math.exp(-d * 2));
      setBall(land.target.sx + (dx / dl) * roll, land.target.sy + (dy / dl) * roll, 0.17 + Math.abs(Math.sin(d * 7)) * 0.6 * Math.exp(-d * 2.5), t, Math.exp(-d * 2));
      for (let i = 0; i < 2; i++) {
        const won = i !== loser;
        place(i, posA[i], posN[i], dt, t, { cheer: won ? clamp01(1.6 - d) : 0, slump: won ? 0 : clamp01(d * 3) * clamp01((DROP - d) * 2) });
      }
      if (mt >= DROP) {
        // plan the walk round the net: one round each end, so they don't bump into each other
        paths = [0, 1].map((i) => {
          const aNew = -sideOf[i] * 2.05;
          const nS = i === 0 ? 2.15 : -2.15;
          return [
            [posA[i], posN[i]],
            [posA[i], nS],
            [aNew, nS],
            [aNew, syOf(i, 0)],
          ];
        });
        mode = 'swap';
        mt = 0;
      }
    } else if (mode === 'swap') {
      const f = sstep(mt / SWAP, 0, 1);
      for (let i = 0; i < 2; i++) {
        const [a, n] = along(paths[i], f);
        place(i, a, n, dt, t, { walk: f < 1 ? 1 : 0 });
      }
      ball.scale.setScalar(clamp01((SWAP - mt) / 0.4)); // tidied away before the next serve
      if (mt >= SWAP) {
        for (let i = 0; i < 2; i++) {
          sideOf[i] = -sideOf[i];
          SX[i] = sideOf[i] * 2.05;
          face[i] = -sideOf[i];
        }
        serve = 1 - loser; // the winner serves
        mode = 'rally';
        mt = 0;
        passK = -1;
        miss = null;
      }
    }
  });
}



// The sea's swell at beach-local (u, v): small by the shore, rolling bigger further out, travelling in
// towards the beach. The ship and the kraken ride the same waves.
export function waveY(u, v, t) {
  const A = 0.03 + 0.17 * sstep(u, 1.5, 14);
  return A * (Math.sin(u * 0.85 + t * 1.5 + 0.4 * Math.sin(v * 0.35)) + 0.45 * Math.sin(v * 0.6 + u * 0.35 - t * 0.9));
}

// ---------------- the beach (upper right) ----------------
function buildBeach({ scene, b, addCol, updaters, interactables, rand }) {
  // water: a rippling sheet over the whole bay, from just under the sand out to the horizon;
  // the terrain hides it wherever the ground is above the waterline
  const ROWS = [];
  for (let u = -0.8; u < SEA_FAR + 6; u += u < 6 ? 0.5 : u < 18 ? 0.9 : 1.6) ROWS.push(u);
  const COLS = 28;
  const verts = [];
  const idx = [];
  const UV = []; // each vertex's (u, v), for the waves
  ROWS.forEach((u, r) => {
    const hw = seaHalfW(Math.max(0, u)) + 0.4;
    for (let k = 0; k <= COLS; k++) {
      const v = -hw + (2 * hw * k) / COLS;
      const q = beachAt(u, v);
      verts.push(q.x, 0, q.z);
      UV.push(u, v);
      if (r && k) {
        const a = (r - 1) * (COLS + 1) + k - 1;
        const b2 = r * (COLS + 1) + k - 1;
        idx.push(a, a + 1, b2, a + 1, b2 + 1, b2);
      }
    }
  });
  const wgeo = new THREE.BufferGeometry();
  wgeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  wgeo.setIndex(idx);
  wgeo.computeVertexNormals();
  const wpos = wgeo.attributes.position;
  const base = Float32Array.from(wpos.array);
  const water = new THREE.Mesh(wgeo, lam(0x2c6a80, { emissive: 0x0c2a36, transparent: true, opacity: 0.86, side: THREE.DoubleSide }));
  water.position.y = WATER_Y;
  water.receiveShadow = true;
  scene.add(water);
  const T = S(BV[0], BV[1]);
  const shoreAngle = Math.atan2(-T.z, T.x);

  // breaking waves: lines of foam that roll in towards the beach, spread, and fade on the sand
  const breakers = [0, 1, 2].map((k) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.2), basic(0xe8f2f6, { transparent: true, opacity: 0, depthWrite: false }));
    m.rotation.set(-Math.PI / 2, 0, shoreAngle);
    scene.add(m);
    return { m, ph: k / 3 };
  });
  const BREAK = 5.5; // seconds from out in the bay to the sand
  updaters.push((dt, t) => {
    for (const br of breakers) {
      const f = (t / BREAK + br.ph) % 1; // 0 far out, 1 on the shore
      const u = 5.2 - f * 4.6;
      const q = beachAt(u, 0);
      br.m.position.set(q.x, WATER_Y + waveY(u, 0, t) + 0.03, q.z);
      br.m.scale.set(seaHalfW(Math.max(0, u)) * 1.7, 1 + f * 2.2, 1);
      br.m.material.opacity = Math.sin(f * Math.PI) ** 1.5 * 0.55;
    }
  });

  // foam along the shore, and a few glints on the water
  const foamMat = basic(0xdfeaf0, { transparent: true, opacity: 0.5, depthWrite: false });
  const foams = [];
  for (let v = -4.8; v <= 4.8; v += 0.42) {
    const u = shore(v) + 0.24;
    if (beachE(u, v) > 0.9) continue;
    const q = beachAt(u, v);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.08), foamMat.clone());
    f.rotation.set(-Math.PI / 2, 0, shoreAngle + Math.atan(0.385 * Math.cos(v * 1.1 + 0.6)));
    f.position.set(q.x, WATER_Y + 0.02, q.z);
    scene.add(f);
    foams.push({ f, v, q });
  }
  const glintMat = new THREE.SpriteMaterial({ map: glowTexture('rgba(220,240,255,1)', 'rgba(150,200,255,0)', 64), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  // moonlight glinting near the shore, and further out across the bay
  const glints = [
    [2.3, -1.0],
    [3.1, 0.8],
    [2.1, 1.6],
    [3.5, -0.4],
    [4.5, 2.6],
    [6.0, -2.8],
    [8.5, 0.6],
    [11, -4.5],
    [13, 4.2],
    [17, -1.5],
    [21, 3.5],
    [26, -5],
  ].map(([u, v], i) => {
    const s = new THREE.Sprite(glintMat.clone());
    const q = beachAt(u, v);
    s.position.set(q.x, WATER_Y + 0.08, q.z);
    const sz = u > 4 ? 0.8 + u * 0.03 : 0.5;
    s.scale.set(sz, sz, 1);
    scene.add(s);
    return { s, ph: i * 1.7 };
  });

  updaters.push((dt, t) => {
    for (let i = 0; i < wpos.count; i++) {
      const x = base[i * 3];
      const z = base[i * 3 + 2];
      wpos.setY(i, waveY(UV[i * 2], UV[i * 2 + 1], t) + Math.sin(x * 6 + t * 1.3) * 0.012 + Math.cos(z * 7 - t * 1.1) * 0.012);
    }
    wpos.needsUpdate = true;
    wgeo.computeVertexNormals();
    foams.forEach(({ f, v, q }) => {
      const k = Math.sin(t * 0.9 + v * 0.8);
      f.material.opacity = 0.18 + (k * 0.5 + 0.5) * 0.45;
      const push = (k * 0.5 + 0.5) * 0.12;
      const d = S(-BU[0], -BU[1]);
      f.position.set(q.x + d.x * push, WATER_Y + 0.02, q.z + d.z * push);
    });
    glints.forEach(({ s, ph }) => (s.material.opacity = Math.max(0, Math.sin(t * 1.1 + ph)) ** 8));
  });

  // on the sand: an umbrella, a towel, a sandcastle, a bucket, driftwood, shells
  const um = beachAt(-1.7, -1.4);
  b.add(new THREE.CylinderGeometry(0.035, 0.035, 2.1, 5), 0x8a7a64, { pos: [um.x, 1.05, um.z], rot: [0.08, 0, 0.05] });
  for (let k = 0; k < 8; k++) {
    b.add(new THREE.ConeGeometry(1.15, 0.45, 2, 1, true, (k * TAU) / 8, TAU / 8), k % 2 ? 0xe2d6bc : 0xb8483a, { pos: [um.x + 0.08, 2.05, um.z + 0.04], jitter: 0.03 });
  }
  addCol([{ x: um.x, z: um.z, r: 0.15 }]);
  const tw = beachAt(-1.2, -0.3);
  const twAng = Math.atan2(-T.z, T.x);
  b.add(new THREE.BoxGeometry(1.5, 0.03, 0.8), 0x2f5f93, { pos: [tw.x, 0.04, tw.z], rot: [0, twAng, 0], jitter: 0.03 });
  b.add(new THREE.BoxGeometry(1.5, 0.035, 0.16), 0xe2d6bc, { pos: [tw.x, 0.045, tw.z], rot: [0, twAng, 0], jitter: 0.03 });
  // sandcastle
  const sc = beachAt(-0.6, 1.9);
  const sand = 0xb89e6a;
  b.add(new THREE.BoxGeometry(0.7, 0.28, 0.7), sand, { pos: [sc.x, 0.14, sc.z], rot: [0, 0.4, 0], grad: 0.3 });
  for (const [ox, oz] of [
    [0.3, 0.3],
    [-0.3, 0.3],
    [0.3, -0.3],
    [-0.3, -0.3],
  ]) {
    b.add(new THREE.CylinderGeometry(0.11, 0.13, 0.46, 6), sand, { pos: [sc.x + ox, 0.23, sc.z + oz], grad: 0.3 });
    b.add(new THREE.ConeGeometry(0.13, 0.16, 6), 0xa48a58, { pos: [sc.x + ox, 0.54, sc.z + oz] });
  }
  b.add(new THREE.CylinderGeometry(0.14, 0.17, 0.62, 6), sand, { pos: [sc.x, 0.5, sc.z], grad: 0.3 });
  b.add(new THREE.BoxGeometry(0.02, 0.22, 0.02), 0x5a4a3a, { pos: [sc.x, 0.92, sc.z] });
  b.add(new THREE.BoxGeometry(0.14, 0.08, 0.01), 0xc0503a, { pos: [sc.x + 0.07, 0.98, sc.z] });
  addCol([{ x: sc.x, z: sc.z, r: 0.5 }]);
  const bk = beachAt(-1.0, 2.6);
  b.add(new THREE.CylinderGeometry(0.15, 0.11, 0.24, 8), 0xc0503a, { pos: [bk.x, 0.12, bk.z] });
  b.add(new THREE.BoxGeometry(0.06, 0.02, 0.4), 0x3a6aa0, { pos: [bk.x + 0.25, 0.03, bk.z], rot: [0, 0.6, 0] });
  const dw = beachAt(-2.5, 1.2);
  b.add(new THREE.CylinderGeometry(0.1, 0.14, 1.6, 6), 0x6e6252, { pos: [dw.x, 0.12, dw.z], rot: [Math.PI / 2, 0.9, 0.1] });
  for (let i = 0; i < 9; i++) {
    const u = -0.3 - rand() * 2.2;
    const v = (rand() - 0.5) * 6;
    if (beachE(u, v) > 0.9) continue;
    const q = beachAt(u, v);
    if (i % 3 === 0) {
      for (let a = 0; a < 5; a++) b.add(new THREE.BoxGeometry(0.035, 0.02, 0.13), 0xc86a3a, { pos: [q.x + Math.sin((a * TAU) / 5) * 0.05, 0.03, q.z + Math.cos((a * TAU) / 5) * 0.05], rot: [0, (a * TAU) / 5, 0] });
    } else {
      b.add(new THREE.ConeGeometry(0.05, 0.08, 5), i % 2 ? 0xe8d8c8 : 0xd8a8a0, { pos: [q.x, 0.04, q.z], rot: [1.3, rand() * 3, 0] });
    }
  }

  buildShark({ scene, updaters, interactables, towel: beachAt(-1.0, -0.3) });
  const ship = buildShip({ scene, updaters, pos: beachAt(8.5, -0.8) });
  buildKraken({ scene, updaters, ...ship, head: beachAt(11.5, 3.4) });
}
// ---------------- the kraken, beside the ship ----------------
// A charcoal low-poly kraken off the ship's stern: a low, wide faceted dome that barely breaks the
// surface, three rows of short crimson spikes over the crown, glowing red eyes under a heavy brow and
// a hooked beak at the waterline. Three of its arms are wrapped round the ship (over the waist, over
// the bow, up the stern) and squeeze every few seconds, dragging the ship down and heeling it over;
// the rest rise round the head, tips curled outwards, and every few seconds one rears high and slams
// the water. Every half a minute the whole beast surges up.
function buildKraken({ scene, updaters, ship, rock, head }) {
  const skin = lam(0x34343b);
  const skinL = lam(0x45454d);
  const skinD = lam(0x1e1e22);
  const red = lam(0xa8282c, { emissive: 0x1a0404 });
  const redD = lam(0x7a1c20);
  const eyeM = basic(0xff2a14);
  const glow = glowTexture('rgba(255,70,30,1)', 'rgba(255,20,0,0)', 64);
  const SEG = 11;
  const arms = [];
  const ringM = () => basic(0xdfeaf0, { transparent: true, opacity: 0.35, depthWrite: false });

  // one arm: a chain of tapering segments jointed to the last. It bends towards its local -x, so the
  // crimson suckers go down that (inner) side. `profile(i, f)` gives each joint's resting bend.
  function arm(parent, x, y, z, len, facing, ph, { r = 0.34, grip = false } = {}) {
    const root = new THREE.Group();
    root.position.set(x, y, z);
    root.rotation.y = facing;
    parent.add(root);
    let p = root;
    const joints = [];
    const L = len / SEG;
    for (let i = 0; i < SEG; i++) {
      const j = new THREE.Group();
      j.position.y = i ? L : 0;
      p.add(j);
      const r0 = r * (1 - i / SEG) + 0.03;
      const r1 = r * (1 - (i + 1) / SEG) + 0.03;
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, L * 1.08, 7).translate(0, L / 2, 0), i % 2 ? skin : skinL);
      seg.castShadow = true;
      j.add(seg);
      if (i < SEG - 1) {
        // a crimson sucker on the inside of the curl, two on the thicker segments
        const n = r0 > 0.2 ? 2 : 1;
        for (let k = 0; k < n; k++) {
          const s = new THREE.Mesh(new THREE.CylinderGeometry(r0 * 0.42, r0 * 0.42, r0 * 0.3, 7).rotateZ(Math.PI / 2), red);
          s.position.set(-r0 * 0.86, L * (n === 2 ? 0.28 + k * 0.45 : 0.5), 0);
          j.add(s);
          const c = new THREE.Mesh(new THREE.CylinderGeometry(r0 * 0.2, r0 * 0.2, r0 * 0.32, 6).rotateZ(Math.PI / 2), redD);
          c.position.copy(s.position).x -= 0.012;
          j.add(c);
        }
      }
      joints.push(j);
      p = j;
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.58, 18).rotateX(-Math.PI / 2), ringM());
    scene.add(ring);
    arms.push({ root, joints, ph, ring, grip, len, x, z, lash: -1, whip: 0 });
  }

  // ---- the head, where it always lurked, eyes and beak turned towards the camp ----
  const headAt = head;
  const H = new THREE.Group();
  H.position.set(headAt.x, 0, headAt.z);
  H.rotation.y = faceScreen(-0.588, -0.809);
  scene.add(H);

  // the head: the original kraken's proportions, a low wide faceted dome that barely breaks the
  // surface, a heavy brow, the eyes and beak right at the waterline; now charcoal, with three rows
  // of short crimson spikes running back over the crown
  const MS = [2.1, 1.5, 2.3];
  const mantle = new THREE.Group();
  H.add(mantle);
  const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), skin);
  dome.scale.set(...MS);
  dome.castShadow = true;
  mantle.add(dome);
  const up = new THREE.Vector3(0, 1, 0);
  for (const b of [-0.4, 0, 0.4]) {
    for (let th = -1.25; th <= 0.55; th += 0.3) {
      const cb = Math.cos(b);
      const pnt = new THREE.Vector3(MS[0] * Math.sin(b), MS[1] * cb * Math.cos(th), MS[2] * cb * Math.sin(th));
      const nrm = new THREE.Vector3(Math.sin(b) / MS[0], (cb * Math.cos(th)) / MS[1], (cb * Math.sin(th)) / MS[2]).normalize();
      const h = (0.24 + 0.2 * Math.cos(th)) * (b ? 0.8 : 1);
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.09 + h * 0.12, h, 4), red);
      sp.position.copy(pnt).addScaledVector(nrm, h * 0.25);
      sp.quaternion.setFromUnitVectors(up, nrm);
      mantle.add(sp);
    }
  }
  const brow = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6, 0), skinL);
  brow.position.set(0, 0.75, 1.5);
  brow.scale.set(2.6, 0.55, 1);
  H.add(brow);
  const eyes = [];
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), eyeM);
    e.position.set(sx * 0.85, 0.42, 2.0);
    e.scale.set(1.25, 0.6, 0.6);
    e.rotation.z = sx * 0.35; // slanted, angry
    H.add(e);
    const h = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    h.scale.set(1.5, 1.5, 1);
    e.add(h);
    eyes.push({ e, h });
  }
  // a hooked beak, open, just at the waterline
  for (const sy of [1, -1]) {
    const bk = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.75, 4), skinD);
    bk.position.set(0, -0.05 + sy * 0.18, 2.2);
    bk.rotation.x = Math.PI / 2 + sy * 0.35;
    H.add(bk);
  }
  // a red glow in the water round it
  const under = new THREE.Mesh(new THREE.CircleGeometry(5, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glow, color: 0xff2a10, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  under.position.set(headAt.x, WATER_Y + 0.04, headAt.z);
  scene.add(under);

  // ---- three arms wrapped round the ship: built in the ship's frame (bow +x, beam z), so they ride
  // its swell. Each is a tapering tube along a path: up out of the sea, round the hull and over the
  // rails, across the deck, tip curled. The sea is at about y = -0.29 here, the waist deck at 0.9,
  // the quarterdeck at 1.28 with the stern cabin on it (x -2.5..-1.35, z +-0.6).
  const wraps = [];
  function wrapArm(pts, r0, r1, ph) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    const N = 60;
    const R = 7;
    const geo = new THREE.TubeGeometry(curve, N, 1, R, false);
    const pos = geo.attributes.position;
    const c = new THREE.Vector3();
    const v = new THREE.Vector3();
    for (let i = 0; i <= N; i++) {
      curve.getPointAt(i / N, c);
      const rr = r0 + (r1 - r0) * Math.pow(i / N, 0.9);
      for (let j = 0; j <= R; j++) {
        const n = i * (R + 1) + j;
        v.fromBufferAttribute(pos, n).sub(c).multiplyScalar(rr).add(c);
        pos.setXYZ(n, v.x, v.y, v.z);
      }
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, skin);
    mesh.castShadow = true;
    rock.add(mesh);
    // crimson suckers down the inside, facing the hull
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 3; i < N - 2; i += 3) {
      const f = i / N;
      curve.getPointAt(f, c);
      const rr = r0 + (r1 - r0) * Math.pow(f, 0.9);
      const inward = new THREE.Vector3(c.x, 0.35, 0).sub(c).normalize();
      const sk = new THREE.Mesh(new THREE.CylinderGeometry(rr * 0.45, rr * 0.45, rr * 0.35, 7), red);
      sk.position.copy(c).addScaledVector(inward, rr * 0.82);
      sk.quaternion.setFromUnitVectors(up, inward);
      rock.add(sk);
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.58, 18).rotateX(-Math.PI / 2), ringM());
    scene.add(ring);
    wraps.push({ at: new THREE.Vector3(...pts[1]), ring, ph });
  }
  // across the waist, from the camera's side over to the far side and down into the sea
  wrapArm([[-0.1, -1.4, -2.0], [-0.2, -0.3, -1.5], [-0.25, 0.5, -1.3], [-0.3, 1.02, -1.12], [-0.33, 1.14, -0.65], [-0.36, 1.1, 0], [-0.4, 1.14, 0.65], [-0.43, 1.02, 1.12], [-0.45, 0.45, 1.32], [-0.45, -0.3, 1.42], [-0.4, -1.3, 1.75]], 0.3, 0.13, 0.2);
  // over the forward waist from the far side, the tip curling against the hull on the camera's side
  wrapArm([[1.35, -1.4, 2.0], [1.2, -0.35, 1.5], [1.1, 0.45, 1.28], [1.05, 1.02, 1.1], [1.0, 1.14, 0.6], [0.95, 1.1, 0], [0.9, 1.12, -0.6], [0.86, 1.02, -1.08], [0.85, 0.55, -1.26], [0.9, 0.15, -1.3], [1.02, 0.02, -1.18], [1.1, 0.2, -1.08], [1.05, 0.35, -1.12]], 0.28, 0.05, 1.7);
  // up the stern, over the rail and along the quarterdeck beside the cabin, tip curled up
  wrapArm([[-3.7, -1.4, -1.3], [-3.1, -0.3, -1.05], [-2.8, 0.7, -0.92], [-2.68, 1.45, -0.86], [-2.4, 1.6, -0.82], [-2.0, 1.48, -0.8], [-1.6, 1.45, -0.8], [-1.25, 1.5, -0.74], [-1.05, 1.68, -0.6], [-1.15, 1.85, -0.45], [-1.3, 1.82, -0.52]], 0.3, 0.05, 3.1);

  // ---- nine arms in a ring round the head; these rear up and slam the water ----
  // (none straight in front of its face, so they don't hide it)
  const fw = S(-0.588, -0.809);
  const frontA = Math.atan2(fw.z, fw.x);
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * TAU + 0.3;
    if (Math.abs(Math.atan2(Math.sin(a - frontA), Math.cos(a - frontA))) < 0.55) continue;
    const d = 2.7 + (k % 2) * 0.7;
    // tips curl outwards, away from the head
    arm(scene, headAt.x + Math.cos(a) * d, 0, headAt.z + Math.sin(a) * d, 3.8 + (k % 3) * 0.7, Math.PI - a, k * 1.3, { r: 0.34 + (k % 2) * 0.06 });
  }

  // splashes where an arm slams down: a spreading ring and a burst of droplets
  const splashes = [];
  const dropM = basic(0xe8f2f6, { transparent: true, opacity: 0.9 });
  function splash(x, z) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.75, 22).rotateX(-Math.PI / 2), basic(0xe8f2f6, { transparent: true, opacity: 0.8, depthWrite: false }));
    ring.position.set(x, WATER_Y + 0.05, z);
    scene.add(ring);
    const drops = [];
    for (let k = 0; k < 14; k++) {
      const d = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07 + Math.random() * 0.07, 0), dropM);
      d.position.set(x, WATER_Y + 0.1, z);
      const a = Math.random() * TAU;
      const sp = 1.5 + Math.random() * 2.5;
      d.userData.v = new THREE.Vector3(Math.cos(a) * sp, 4 + Math.random() * 3.5, Math.sin(a) * sp);
      scene.add(d);
      drops.push(d);
    }
    splashes.push({ ring, drops, life: 1.4 });
  }

  const RISE = 30;    // the whole beast surges up every half a minute
  const SQUEEZE = 9;  // the arms on the ship squeeze every few seconds
  const LASH = 1.6;   // seconds a free arm takes to rear up and slam down
  let nextLash = 3;
  const pull = (ship.userData.pull = { y: 0, roll: 0, pitch: 0 });
  const wp = new THREE.Vector3();
  updaters.push((dt, t) => {
    // k: 0.35 lurking, up to 1 fully risen
    const rp = (t % RISE) / RISE;
    const rise = rp < 0.5 ? 0 : Math.sin(((rp - 0.5) / 0.5) * Math.PI);
    const k = 0.35 + 0.65 * rise * rise * (3 - 2 * rise);
    // s: 0 resting, 1 at the height of a squeeze on the ship
    const sp = (t % SQUEEZE) / SQUEEZE;
    const s = sp < 0.55 ? 0 : Math.pow(Math.sin(((sp - 0.55) / 0.45) * Math.PI), 2);
    const shudder = Math.sin(t * 17) * 0.015 * s;
    pull.y = -0.25 * s;
    pull.pitch = 0.09 * s + shudder; // dragged down by the stern, the end it holds
    pull.roll = -0.06 * s + shudder;

    H.position.y = WATER_Y - 0.35 + k * 0.4 + s * 0.1 + Math.sin(t * 0.9) * 0.06;
    H.rotation.z = Math.sin(t * 0.5) * 0.05;
    H.rotation.x = -0.08 - s * 0.05; // face tipped up a little towards the camp
    under.material.opacity = 0.25 + 0.25 * k + Math.sin(t * 2.3) * 0.06;
    for (const { e, h } of eyes) {
      const blink = Math.sin(t * 0.6) > 0.985 ? 0.1 : 1;
      e.scale.y = 0.6 * blink * (1 - 0.2 * s);
      h.material.opacity = (0.6 + 0.4 * Math.max(k, s) + Math.sin(t * 4) * 0.08) * blink;
    }

    // every few seconds one free arm rears up and slams the water
    if (t > nextLash) {
      const free = arms.filter((a) => !a.grip && a.lash < 0);
      if (free.length) free[Math.floor(Math.random() * free.length)].lash = 0;
      nextLash = t + 3 + Math.random() * 3;
    }

    for (const a of arms) {
      if (a.grip) {
        // hug the hull, then hook hard over the rail; a squeeze tightens the hook
        a.joints.forEach((j, i) => {
          const f = i / SEG;
          const hook = f < 0.62 ? 0.035 : 0.44 + (f > 0.85 ? 0.3 : 0) + 0.1 * s;
          j.rotation.z = hook + Math.sin(t * 1.1 + a.ph - i * 0.5) * 0.025 * (1 - s);
          j.rotation.x = Math.sin(t * 0.8 + a.ph * 1.3 - i * 0.3) * 0.02 * f;
        });
      } else {
        let rear = 0;
        if (a.lash >= 0) {
          a.lash += dt / LASH;
          const f = a.lash;
          // rise straight and tall, hang, then whip over and down
          rear = f < 0.55 ? Math.sin((f / 0.55) * Math.PI * 0.5) : 1 - (f - 0.55) / 0.45;
          a.whip = f < 0.55 ? 0 : (f - 0.55) / 0.45;
          if (f >= 1) {
            a.lash = -1;
            a.whip = 0;
            a.joints.at(-1).getWorldPosition(wp);
            splash(wp.x, wp.z);
          }
        }
        a.root.position.y = WATER_Y - 0.35 - (1 - Math.max(k, rear)) * a.len * 0.28;
        a.joints.forEach((j, i) => {
          const f = i / SEG;
          const sway = Math.sin(t * 1.3 + a.ph - i * 0.45) * (0.1 + f * 0.2);
          const curl = 0.06 + f * (0.24 + 0.18 * k) + f * f * f * 0.9; // tips rolled tight
          j.rotation.z = curl * (1 - rear) + sway * (1 - rear * 0.7) + a.whip * (0.25 + f * 0.35);
          j.rotation.x = Math.sin(t * 0.7 + a.ph * 1.7 - i * 0.3) * 0.09 * f;
        });
      }
      // foam ring where the arm leaves the water
      a.root.getWorldPosition(wp);
      const w = (t * 0.7 + a.ph) % 1;
      a.ring.position.set(wp.x, WATER_Y + 0.03, wp.z);
      a.ring.scale.setScalar(1 + w * 1.8);
      a.ring.material.opacity = 0.4 * (1 - w) * (0.4 + 0.6 * Math.max(k, s));
    }

    for (const w of wraps) {
      wp.copy(w.at);
      rock.localToWorld(wp);
      const f = (t * 0.7 + w.ph) % 1;
      w.ring.position.set(wp.x, WATER_Y + 0.03, wp.z);
      w.ring.scale.setScalar(1 + f * 1.6 + s * 0.8);
      w.ring.material.opacity = 0.45 * (1 - f) * (0.5 + 0.5 * s);
    }

    for (const sp of splashes) {
      sp.life -= dt;
      const f = 1 - sp.life / 1.4;
      sp.ring.scale.setScalar(1 + f * 5);
      sp.ring.material.opacity = 0.8 * (1 - f);
      for (const d of sp.drops) {
        d.userData.v.y -= 14 * dt;
        d.position.addScaledVector(d.userData.v, dt);
        d.visible = d.position.y > WATER_Y;
      }
      if (sp.life <= 0) {
        scene.remove(sp.ring);
        sp.drops.forEach((d) => scene.remove(d));
      }
    }
    for (let n = splashes.length - 1; n >= 0; n--) if (splashes[n].life <= 0) splashes.splice(n, 1);
  });
}

// ---------------- a caravel pirate ship at anchor out in the bay ----------------
// Built along +x (bow at +x, beam along z), then turned so the camera sees it three-quarters on.
function buildShip({ scene, updaters, pos }) {
  const ship = new THREE.Group();
  ship.name = 'pirate-ship';
  const rock = new THREE.Group(); // rolls and pitches on the swell
  ship.add(rock);

  // Materials matching the caravel palette
  const hullWood = lam(0xc8833e);   // warm honey-brown hull
  const darkWood = lam(0x613b21);   // dark timber trim, keel & rails
  const deckWood = lam(0xe5cfa8);   // light bleached planking
  const cabinWall = lam(0xf4ead5);  // cream cabin walls
  const sheepWhite = lam(0xf2efe9); // figurehead & hull stripes
  const hornTan = lam(0xc9b496);    // sheep horns & rigging
  const iron = lam(0x474a50);       // anchor & cannon barrel
  const redPennant = lam(0xc63228, { side: THREE.DoubleSide });
  const leafGreen = lam(0x4d8a31);
  const orangeFruit = lam(0xf08218);
  const lit = basic(0xffcf86);

  // 1. ROUNDED CARAVEL HULL & KEEL
  const hg = new THREE.BoxGeometry(5.2, 1.55, 2.35, 12, 4, 4);
  const hp = hg.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    let x = hp.getX(i);
    let y = hp.getY(i);
    let z = hp.getZ(i);
    const nx = x / 2.6; // -1 (stern) to +1 (bow)
    const ny = (y + 0.775) / 1.55; // 0 (keel) to 1 (gunwale)

    // Taper smoothly toward bow and slightly toward stern
    const bowTaper = 1 - 0.78 * Math.pow(Math.max(0, nx), 1.8);
    const sternTaper = 1 - 0.35 * Math.pow(Math.max(0, -nx), 2.0);
    // Rounded belly cross-section
    const belly = Math.sin(Math.max(0.08, ny) * Math.PI * 0.68);
    z *= bowTaper * sternTaper * belly;

    // Sheer curve (swept-up bow and higher stern castle)
    if (ny > 0.45) {
      y += 0.28 * Math.pow(Math.max(0, nx), 2) + 0.42 * Math.pow(Math.max(0, -nx), 1.8);
    }
    // Rocker keel curve
    if (ny <= 0.45) {
      y += 0.35 * Math.pow(Math.abs(nx), 2.2);
    }
    hp.setXYZ(i, x, y, z);
  }
  hg.computeVertexNormals();
  part(rock, hg, hullWood, 0, 0.15, 0);

  // Dark wooden keel, stern rudder & stempost
  part(rock, new THREE.BoxGeometry(4.4, 0.18, 0.16), darkWood, 0, -0.52, 0);
  part(rock, new THREE.BoxGeometry(0.55, 1.25, 0.14), darkWood, -2.55, 0.25, 0); // rudder
  for (const ry of [0.05, 0.45]) {
    part(rock, new THREE.BoxGeometry(0.62, 0.06, 0.18), iron, -2.52, ry, 0);
  }

  // White vertical hull ribs & dark gunwale rails
  for (const s of [-1, 1]) {
    part(rock, new THREE.BoxGeometry(3.6, 0.12, 0.12), darkWood, 0.1, 0.96, s * 1.02);
    // Decorative scroll-blocks on gunwales
    part(rock, new THREE.CylinderGeometry(0.13, 0.13, 0.14, 8).rotateX(Math.PI / 2), darkWood, 0.35, 1.04, s * 1.02);
    part(rock, new THREE.CylinderGeometry(0.13, 0.13, 0.14, 8).rotateX(Math.PI / 2), darkWood, -1.05, 1.12, s * 0.98);
    // Vertical cream ribs
    for (const rx of [0.15, -1.25]) {
      part(rock, new THREE.BoxGeometry(0.12, 0.95, 0.06), sheepWhite, rx, 0.42, s * 1.05, true, [s * 0.18, 0, 0]);
    }
  }

  // 2. DECKS, RAILINGS & STERN CABIN
  // Main waist deck & raised foredeck
  part(rock, new THREE.BoxGeometry(2.6, 0.1, 1.9), deckWood, 0.1, 0.85, 0);
  part(rock, new THREE.BoxGeometry(1.5, 0.1, 1.55), deckWood, 1.75, 1.06, 0);
  // Raised quarterdeck (stern)
  part(rock, new THREE.BoxGeometry(1.75, 0.32, 1.78), darkWood, -1.82, 1.06, 0);
  part(rock, new THREE.BoxGeometry(1.7, 0.08, 1.72), deckWood, -1.82, 1.24, 0);

  // Curved bow & stern wooden railings
  const makeRail = (cx, y, rx, rz, startA, endA, posts) => {
    for (let i = 0; i <= posts; i++) {
      const a = startA + (i / posts) * (endA - startA);
      const px = cx + Math.cos(a) * rx;
      const pz = Math.sin(a) * rz;
      part(rock, new THREE.CylinderGeometry(0.03, 0.03, 0.28, 5), darkWood, px, y + 0.14, pz);
    }
    const pts = [];
    for (let i = 0; i <= 16; i++) {
      const a = startA + (i / 16) * (endA - startA);
      pts.push(new THREE.Vector3(cx + Math.cos(a) * rx, y + 0.28, Math.sin(a) * rz));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    part(rock, new THREE.TubeGeometry(curve, 16, 0.04, 5, false), darkWood, 0, 0, 0);
  };
  makeRail(1.65, 1.08, 1.15, 0.82, -Math.PI * 0.45, Math.PI * 0.45, 7); // bow rail
  makeRail(-1.85, 1.26, 0.92, 0.84, Math.PI * 0.55, Math.PI * 1.45, 7); // stern rail

  // White-walled arched cabin on the quarterdeck
  part(rock, new THREE.BoxGeometry(1.15, 0.72, 1.18), cabinWall, -1.92, 1.62, 0);
  // Arched wooden roof
  const roofG = new THREE.CylinderGeometry(0.62, 0.62, 1.24, 10, 1, false, 0, Math.PI);
  roofG.rotateZ(Math.PI / 2);
  roofG.rotateY(Math.PI / 2);
  const roof = part(rock, roofG, hullWood, -1.92, 1.98, 0);
  roof.scale.set(1, 0.42, 1);
  // Cabin front door & side mullioned windows
  part(rock, new THREE.BoxGeometry(0.06, 0.52, 0.34), darkWood, -1.33, 1.54, 0);
  part(rock, new THREE.BoxGeometry(0.07, 0.14, 0.14), lit, -1.33, 1.66, 0, false);
  for (const s of [-1, 1]) {
    for (const wx of [-1.68, -2.12]) {
      part(rock, new THREE.BoxGeometry(0.24, 0.24, 0.05), darkWood, wx, 1.66, s * 0.60);
      part(rock, new THREE.BoxGeometry(0.18, 0.18, 0.06), lit, wx, 1.66, s * 0.60, false);
    }
  }

  // Tangerine trees in planter boxes flanking the cabin door
  for (const s of [-1, 1]) {
    part(rock, new THREE.BoxGeometry(0.45, 0.24, 0.28), darkWood, -1.12, 1.38, s * 0.66);
    for (const bx of [-1.22, -1.02]) {
      part(rock, new THREE.DodecahedronGeometry(0.17, 0), leafGreen, bx, 1.58, s * 0.66);
      part(rock, new THREE.SphereGeometry(0.035, 5, 5), orangeFruit, bx + 0.08, 1.62, s * 0.78);
      part(rock, new THREE.SphereGeometry(0.035, 5, 5), orangeFruit, bx - 0.06, 1.54, s * 0.80);
    }
  }

  // Side cannon ports & hanging iron anchors
  for (const s of [-1, 1]) {
    part(rock, new THREE.BoxGeometry(0.26, 0.24, 0.08), darkWood, -1.55, 0.78, s * 0.96);
    part(rock, new THREE.CylinderGeometry(0.06, 0.07, 0.2, 6).rotateX(Math.PI / 2), iron, -1.55, 0.78, s * 1.0);
    // Anchor
    const az = s * 1.02;
    part(rock, new THREE.CylinderGeometry(0.025, 0.025, 0.48, 5), iron, -1.95, 0.64, az);
    part(rock, new THREE.BoxGeometry(0.24, 0.04, 0.04), iron, -1.95, 0.82, az);
    part(rock, new THREE.TorusGeometry(0.16, 0.025, 4, 8, Math.PI).rotateZ(Math.PI), iron, -1.95, 0.44, az);
  }

  // 3. SHEEP FIGUREHEAD ("MERRY") & BOW CANNON
  const bowGroup = new THREE.Group();
  bowGroup.position.set(2.55, 0.95, 0);
  rock.add(bowGroup);

  // Curved white neck & chest wrap
  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.35, -0.35, 0),
    new THREE.Vector3(0.05, 0.05, 0),
    new THREE.Vector3(0.28, 0.55, 0),
  ]);
  part(bowGroup, new THREE.TubeGeometry(neckCurve, 8, 0.17, 7, false), sheepWhite, 0, 0, 0);
  // White chest garland wrapping back onto the bow cheeks
  for (const s of [-1, 1]) {
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.05, -0.18, 0),
      new THREE.Vector3(-0.25, -0.32, s * 0.45),
      new THREE.Vector3(-0.95, -0.15, s * 0.78),
    ]);
    part(bowGroup, new THREE.TubeGeometry(armCurve, 8, 0.10, 6, false), sheepWhite, 0, 0, 0);
  }
  // Bow cannon protruding beneath the neck
  part(bowGroup, new THREE.CylinderGeometry(0.09, 0.11, 0.35, 8).rotateZ(Math.PI / 2), iron, 0.22, -0.22, 0);

  // Sheep head, snout, eyes & curled horns
  const head = part(bowGroup, new THREE.DodecahedronGeometry(0.32, 1), sheepWhite, 0.45, 0.72, 0);
  head.scale.set(1.25, 0.95, 0.92);
  for (const s of [-1, 1]) {
    // Eyes
    part(bowGroup, new THREE.SphereGeometry(0.055, 6, 6), sheepWhite, 0.54, 0.78, s * 0.25);
    part(bowGroup, new THREE.SphereGeometry(0.032, 6, 6), basic(0x181818), 0.57, 0.78, s * 0.28, false);
    // Curled ram horns
    const hornCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.36, 0.88, s * 0.18),
      new THREE.Vector3(0.15, 0.96, s * 0.34),
      new THREE.Vector3(0.08, 0.74, s * 0.40),
      new THREE.Vector3(0.24, 0.66, s * 0.36),
    ]);
    part(bowGroup, new THREE.TubeGeometry(hornCurve, 10, 0.065, 6, false), hornTan, 0, 0, 0);
  }

  // 4. STRAW HAT JOLLY ROGER SAIL TEXTURE
  const sc = document.createElement('canvas');
  sc.width = 256;
  sc.height = 256;
  const ctx = sc.getContext('2d');
  ctx.fillStyle = '#efe7d6';
  ctx.fillRect(0, 0, 256, 256);

  // Crossbones
  ctx.strokeStyle = '#24201e';
  ctx.fillStyle = '#faf6ee';
  ctx.lineWidth = 16;
  ctx.lineCap = 'round';
  for (const [x1, y1, x2, y2] of [[56, 56, 200, 200], [200, 56, 56, 200]]) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    for (const [kx, ky] of [[x1, y1], [x2, y2]]) {
      ctx.beginPath();
      ctx.arc(kx - 5, ky, 9, 0, TAU);
      ctx.arc(kx + 5, ky, 9, 0, TAU);
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.lineWidth = 16;
    }
  }
  // Skull & jaw
  ctx.lineWidth = 5;
  ctx.fillStyle = '#faf6ee';
  ctx.beginPath();
  ctx.arc(128, 124, 44, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(104, 154, 48, 26);
  ctx.strokeRect(104, 154, 48, 26);
  // Teeth grid
  ctx.beginPath();
  ctx.moveTo(104, 167);
  ctx.lineTo(152, 167);
  for (const tx of [116, 128, 140]) {
    ctx.moveTo(tx, 154);
    ctx.lineTo(tx, 180);
  }
  ctx.stroke();
  // Eye sockets & nose
  ctx.fillStyle = '#24201e';
  ctx.beginPath();
  ctx.arc(112, 126, 11, 0, TAU);
  ctx.arc(144, 126, 11, 0, TAU);
  ctx.arc(128, 143, 5, 0, TAU);
  ctx.fill();
  // Straw hat
  ctx.fillStyle = '#f2c844';
  ctx.beginPath();
  ctx.arc(128, 96, 40, Math.PI, 0);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#d6382c'; // red ribbon
  ctx.fillRect(88, 86, 80, 10);
  ctx.strokeRect(88, 86, 80, 10);
  ctx.fillStyle = '#f2c844'; // brim
  ctx.beginPath();
  ctx.ellipse(128, 97, 68, 10, 0, 0, TAU);
  ctx.fill();
  ctx.stroke();

  const sailTex = new THREE.CanvasTexture(sc);
  sailTex.colorSpace = THREE.SRGBColorSpace;
  const mainSailMat = new THREE.MeshLambertMaterial({ map: sailTex, side: THREE.DoubleSide });
  const aftSailMat = lam(0xefe7d6, { side: THREE.DoubleSide });

  // 5. MASTS, BILLOWING SAILS, CROW'S NEST, RIGGING & RED PENNANT
  const makeSail = (w, h) => {
    const g = new THREE.PlaneGeometry(w, h, 6, 4);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / (w / 2);
      const v = p.getY(i) / (h / 2);
      p.setZ(i, 0.34 * (1 - u * u) * (1 - 0.35 * v * v));
    }
    g.computeVertexNormals();
    return g;
  };

  // Mainmast (amidships)
  part(rock, new THREE.CylinderGeometry(0.08, 0.11, 4.4, 8), hullWood, 0.35, 3.05, 0);
  // Main yardarm & Jolly Roger square sail
  part(rock, new THREE.CylinderGeometry(0.055, 0.055, 2.75, 6).rotateX(Math.PI / 2), hullWood, 0.42, 4.15, 0);
  const mainSail = part(rock, makeSail(2.45, 2.05), mainSailMat, 0.52, 3.12, 0);
  mainSail.rotation.y = Math.PI / 2;
  // Crow's nest
  part(rock, new THREE.CylinderGeometry(0.34, 0.25, 0.32, 8), hullWood, 0.35, 4.52, 0);
  part(rock, new THREE.CylinderGeometry(0.36, 0.36, 0.06, 8), darkWood, 0.35, 4.68, 0);

  // Red triangular pennant at mainmast peak
  const flagShape = new THREE.Shape();
  flagShape.moveTo(0, 0.14);
  flagShape.lineTo(-0.85, 0.02);
  flagShape.lineTo(0, -0.14);
  const flag = part(rock, new THREE.ShapeGeometry(flagShape), redPennant, 0.35, 5.05, 0, false);

  // Mizzenmast (aft) with lateen / triangular sail
  part(rock, new THREE.CylinderGeometry(0.055, 0.075, 2.6, 7), hullWood, -1.75, 3.1, 0);
  const aftYard = part(rock, new THREE.CylinderGeometry(0.04, 0.04, 1.85, 6), hullWood, -1.72, 3.65, 0);
  aftYard.rotation.z = -0.68;
  const aftSailGeo = new THREE.BufferGeometry();
  aftSailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    -1.0, 3.05, 0,
    -2.35, 4.22, 0,
    -2.32, 3.18, 0.16,
  ]), 3));
  aftSailGeo.computeVertexNormals();
  part(rock, aftSailGeo, aftSailMat, 0, 0, 0);

  // Standing rigging stays & rope shrouds
  const addStay = (p1, p2, r = 0.016) => {
    const v1 = new THREE.Vector3(...p1);
    const v2 = new THREE.Vector3(...p2);
    const mid = v1.clone().add(v2).multiplyScalar(0.5);
    const len = v1.distanceTo(v2);
    const stay = part(rock, new THREE.CylinderGeometry(r, r, len, 4), hornTan, mid.x, mid.y, mid.z, false);
    stay.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v2.clone().sub(v1).normalize());
  };
  addStay([0.35, 4.92, 0], [2.65, 1.45, 0]);   // forestay to sheep neck
  addStay([0.35, 4.92, 0], [-1.75, 4.35, 0]);  // topmast stay
  for (const s of [-1, 1]) {
    addStay([0.35, 4.45, 0], [-0.45, 1.05, s * 0.95], 0.014);
    addStay([0.35, 4.45, 0], [-0.85, 1.08, s * 0.95], 0.014);
    // Ratline rungs on shrouds
    for (let k = 1; k <= 6; k++) {
      const t = k / 7;
      addStay(
        [0.35 + (-0.45 - 0.35) * t, 4.45 + (1.05 - 4.45) * t, s * 0.95 * t],
        [0.35 + (-0.85 - 0.35) * t, 4.45 + (1.08 - 4.45) * t, s * 0.95 * t],
        0.012
      );
    }
  }

  // 6. PLACEMENT & GENTLE ANCHOR MOTION
  ship.position.set(pos.x, WATER_Y + 0.32, pos.z);
  ship.rotation.y = faceScreen(1, 0.55) - Math.PI / 2 + Math.PI; // turned 180°: bow points the other way
  ship.scale.setScalar(1.1);
  scene.add(ship);

  // the kraken (buildKraken) drags on it through ship.userData.pull
  ship.userData.pull = { y: 0, roll: 0, pitch: 0 };
  updaters.push((dt, t) => {
    const pull = ship.userData.pull;
    ship.position.y = WATER_Y + 0.32 + Math.sin(t * 0.8) * 0.06 + pull.y;
    rock.rotation.x = Math.sin(t * 0.7) * 0.04 + pull.roll; // roll
    rock.rotation.z = Math.sin(t * 0.5 + 1) * 0.02 + pull.pitch; // pitch
    flag.rotation.y = Math.sin(t * 3.2) * 0.16;
  });
  return { ship, rock };
}

// Nibbles, a chubby little shark: two minutes on the sand, then two minutes cruising the water, and round again.
function buildShark({ scene, updaters, interactables, towel }) {
  const { root, core, head, tail, legs, STAND_Y } = makeShark();
  scene.add(root);

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.4, 12), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  scene.add(shadow);
  const ripple = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 20).rotateX(-Math.PI / 2), basic(0xdfeaf0, { transparent: true, opacity: 0.4, depthWrite: false }));
  scene.add(ripple);

  const PERIOD = 90; // 30 s on land, then about a minute in the water
  const LAND = 30;
  const WALK = 4;
  const entryU = shore(0.2) + 0.35;
  const entry = beachAt(entryU, 0.2);
  const loop = (ph) => {
    const a = ph * TAU;
    const u = entryU + 0.95 - 0.95 * Math.cos(a);
    const v = 0.2 + 1.9 * Math.sin(a);
    return { u, v };
  };
  const it = {
    id: 'talk:nibbles',
    x: towel.x,
    z: towel.z,
    r: 2.0,
    y: 1.3,
    label: 'Say hello to Nibbles',
    bust: bustFor('nibbles', root),
    talk: () =>
      inWater
        ? {
            name: 'Nibbles',
            title: 'Cruising the shallows',
            lines: ['Nibbles is circling the shallows with its fin up, trying very hard to look scary.', 'It isn’t working. It waves a fin at you when it passes.'],
          }
        : { name: 'Nibbles', title: 'A small land shark who loves the beach', lines: nibblesLines() },
  };
  interactables.push(it);
  let inWater = false;

  updaters.push((dt, t) => {
    const ph = (t + 15) % PERIOD; // start on the sand; into the water about 15 s after loading
    let x;
    let z;
    let heading = 0;
    inWater = false;
    core.rotation.set(0, 0, 0);
    if (ph < LAND) {
      // standing on the towel, looking about, now and then wiggling happily
      x = towel.x;
      z = towel.z;
      heading = faceScreen(-0.4, -1);
      const happy = Math.sin(t * 0.37) > 0.7;
      core.position.y = STAND_Y + Math.sin(t * 2) * 0.008 + (happy ? Math.abs(Math.sin(t * 8)) * 0.03 : 0);
      head.rotation.set(Math.sin(t * 0.8) * 0.08, Math.sin(t * 0.5) * 0.5, 0);
      tail.rotation.y = Math.sin(t * (happy ? 10 : 3)) * (happy ? 0.4 : 0.2);
      legs.forEach((l) => (l.rotation.x = 0));
    } else if (ph < LAND + WALK || ph > PERIOD - WALK) {
      // waddling between the towel and the water
      const k = ph < LAND + WALK ? (ph - LAND) / WALK : 1 - (ph - (PERIOD - WALK)) / WALK;
      x = towel.x + (entry.x - towel.x) * k;
      z = towel.z + (entry.z - towel.z) * k;
      heading = Math.atan2(entry.x - towel.x, entry.z - towel.z) + (ph > LAND + WALK ? Math.PI : 0);
      core.position.y = STAND_Y + Math.abs(Math.sin(t * 10)) * 0.03;
      core.rotation.z = Math.sin(t * 10) * 0.06;
      head.rotation.set(0, 0, 0);
      tail.rotation.y = Math.sin(t * 8) * 0.3;
      legs.forEach((l, j) => (l.rotation.x = Math.sin(t * 10 + (j === 0 || j === 3 ? 0 : Math.PI)) * 0.5)); // diagonal gait
    } else {
      // swimming loops, mostly underwater: fin, back and eyes above the surface
      inWater = true;
      const s = (ph - LAND - WALK) / (PERIOD - LAND - 2 * WALK);
      const lp = (s * 2) % 1; // two laps of the pool
      const a = loop(lp);
      const n = loop(lp + 0.01);
      const q = beachAt(a.u, a.v);
      const qn = beachAt(n.u, n.v);
      x = q.x;
      z = q.z;
      heading = Math.atan2(qn.x - q.x, qn.z - q.z);
      core.position.y = WATER_Y - 0.06 + Math.sin(t * 2) * 0.02;
      core.rotation.z = Math.sin(t * 1.5) * 0.06; // gentle banking
      head.rotation.set(0, Math.sin(t * 1.2) * 0.1, 0);
      tail.rotation.y = Math.sin(t * 6) * 0.45;
      legs.forEach((l, j) => (l.rotation.x = Math.sin(t * 6 + j * (Math.PI / 2)) * 0.6)); // paddling
    }
    root.position.set(x, 0, z);
    root.rotation.y = heading;
    shadow.visible = !inWater;
    shadow.position.set(x, 0.04, z);
    ripple.visible = inWater;
    ripple.position.set(x, WATER_Y + 0.03, z);
    ripple.scale.setScalar(1 + ((t * 0.6) % 1) * 0.8);
    ripple.material.opacity = 0.45 * (1 - ((t * 0.6) % 1));
    it.x = x;
    it.z = z;
    it.r = inWater ? 3.2 : 2.0;
    it.label = inWater ? 'Watch Nibbles swim' : 'Say hello to Nibbles';
  });
}
const nibblesLines = cycler(
  [
    'Nibbles grins at you with every single tooth. It means it as a compliment.',
    'Most sharks never stop swimming. Nibbles stops all the time, mostly for naps on the towel.',
    'It sniffs your boots, wiggles its whole tail, and decides you can stay.',
    'Nibbles has made it very clear that the towel is its towel.',
  ],
  1,
);

// ---------------- the camp kitchen (lower right) ----------------
function buildKitchen({ scene, b, addCol, updaters, interactables, rand }) {
  // the tent, moved here from the old resting spot, opening towards the fire
  const tp = at(12.6, -3.6);
  addCol(P.tent(b, tp.x, tp.z, faceScreen(-1, 0.28)));
  const br = at(10.9, -3.0);
  P.bedroll(b, br.x, br.z, faceScreen(0.3, 1));
  for (const [sx, sy, s, a] of [
    [12.2, -1.5, 0.9, 0.4],
    [12.9, -2.0, 0.65, 1.1],
    [12.4, -5.6, 0.8, 0.2],
  ]) {
    const q = at(sx, sy);
    addCol(P.crate(b, q.x, q.z, s, a));
  }
  const ba = at(11.3, -5.7);
  addCol(P.barrel(b, ba.x, ba.z));

  // the cookfire: stone ring, tripod and a bubbling pot
  const cf = at(8.6, -2.2);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    b.add(new THREE.DodecahedronGeometry(0.16, 0), i % 2 ? 0x6a665f : 0x4b4945, { pos: [cf.x + Math.cos(a) * 0.5, 0.08, cf.z + Math.sin(a) * 0.5], rot: [rand(), rand(), rand()] });
  }
  b.add(new THREE.CylinderGeometry(0.42, 0.45, 0.05, 8), 0x2a2522, { pos: [cf.x, 0.03, cf.z] });
  const fire = new Fire(scene, cf.x, cf.z, { size: 0.36, light: 10, range: 9, embers: 14 });
  updaters.push((dt) => fire.update(dt));
  const apex = [cf.x, 1.55, cf.z];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.4;
    stick(b, [cf.x + Math.cos(a) * 0.75, 0, cf.z + Math.sin(a) * 0.75], apex, 0.035, 0x3a2c20);
  }
  b.add(new THREE.CylinderGeometry(0.01, 0.01, 0.62, 4), 0x2a2420, { pos: [cf.x, 1.22, cf.z] });
  b.add(new THREE.CylinderGeometry(0.3, 0.24, 0.32, 9), 0x2a2a2e, { pos: [cf.x, 0.76, cf.z], grad: 0.3 });
  b.add(new THREE.TorusGeometry(0.3, 0.025, 4, 12), 0x3a3a3e, { pos: [cf.x, 0.92, cf.z], rot: [Math.PI / 2, 0, 0] });
  const soup = new THREE.Mesh(new THREE.CircleGeometry(0.27, 12), basic(0xa8642c));
  soup.rotation.x = -Math.PI / 2;
  soup.position.set(cf.x, 0.9, cf.z);
  scene.add(soup);
  addCol([{ x: cf.x, z: cf.z, r: 0.75 }]);
  const steamMat = new THREE.SpriteMaterial({ map: glowTexture('rgba(230,225,215,0.7)', 'rgba(200,200,200,0)', 64), transparent: true, depthWrite: false });
  const steam = [0, 1, 2].map(() => {
    const s = new THREE.Sprite(steamMat.clone());
    scene.add(s);
    return s;
  });
  updaters.push((dt, t) => {
    soup.material.color.setRGB(0.66 + Math.sin(t * 4) * 0.04, 0.39, 0.17);
    steam.forEach((s, i) => {
      const p = (t * 0.3 + i / 3) % 1;
      s.position.set(cf.x + Math.sin(t + i * 2) * 0.12, 1.0 + p * 1.3, cf.z + Math.cos(t * 0.8 + i) * 0.1);
      const k = 0.3 + p * 0.6;
      s.scale.set(k, k, 1);
      s.material.opacity = Math.sin(p * Math.PI) * 0.35;
    });
  });

  // the prep table, with the good stuff on it
  const tb = at(10.3, -1.2);
  const ta = faceScreen(1, 0.05);
  const ca = Math.cos(ta);
  const sa = Math.sin(ta);
  const onT = (lx, lz) => [tb.x + lx * ca + lz * sa, tb.z - lx * sa + lz * ca];
  b.add(new THREE.BoxGeometry(1.5, 0.08, 0.75), 0x5a4532, { pos: [tb.x, 0.78, tb.z], rot: [0, ta, 0] });
  for (const [lx, lz] of [
    [-0.65, -0.3],
    [0.65, -0.3],
    [-0.65, 0.3],
    [0.65, 0.3],
  ]) {
    const [x, z] = onT(lx, lz);
    b.add(new THREE.BoxGeometry(0.08, 0.76, 0.08), 0x33281f, { pos: [x, 0.38, z] });
  }
  const food = (lx, lz, geo, col, y, o = {}) => {
    const [x, z] = onT(lx, lz);
    b.add(geo, col, { pos: [x, 0.82 + y, z], ...o });
  };
  food(-0.45, 0.05, new THREE.SphereGeometry(0.2, 8, 6), 0xb07a3c, 0.07, { scale: [1.5, 0.6, 0.8], rot: [0, ta, 0] }); // bread
  for (const [lx, lz] of [
    [-0.05, -0.2],
    [0.08, -0.08],
    [-0.1, 0.0],
  ])
    food(lx, lz, new THREE.SphereGeometry(0.07, 7, 5), 0xa83228, 0.07); // apples
  food(0.4, 0.1, new THREE.CylinderGeometry(0.16, 0.16, 0.12, 9, 1, false, 0, Math.PI * 1.6), 0xd8b04a, 0.06); // cheese
  food(0.3, -0.22, new THREE.SphereGeometry(0.12, 7, 5), 0x7a8a98, 0.04, { scale: [2, 0.5, 0.7], rot: [0, ta, 0] }); // fish
  food(0.6, -0.22, new THREE.ConeGeometry(0.08, 0.12, 3), 0x6a7a88, 0.04, { rot: [0, 0, Math.PI / 2] });
  food(0.62, 0.22, new THREE.CylinderGeometry(0.06, 0.055, 0.14, 7), 0x6a4a30, 0.07); // mug
  addCol([
    { x: onT(-0.45, 0)[0], z: onT(-0.45, 0)[1], r: 0.45 },
    { x: onT(0.45, 0)[0], z: onT(0.45, 0)[1], r: 0.45 },
  ]);
  // a sack of potatoes and a basket of apples by Tank
  const sk = at(11.4, -1.0);
  b.add(new THREE.IcosahedronGeometry(0.3, 0), 0x8a7450, { pos: [sk.x, 0.27, sk.z], scale: [1, 1.1, 1], grad: 0.3 });
  const bs = at(8.4, -4.4);
  b.add(new THREE.CylinderGeometry(0.28, 0.22, 0.24, 8), 0x7a5a32, { pos: [bs.x, 0.12, bs.z] });
  for (let i = 0; i < 6; i++) b.add(new THREE.SphereGeometry(0.07, 6, 4), i % 3 ? 0xa83228 : 0x9aa83a, { pos: [bs.x + Math.cos(i) * 0.12, 0.27 + (i % 2) * 0.04, bs.z + Math.sin(i) * 0.12] });
  addCol([{ x: bs.x, z: bs.z, r: 0.32 }]);
  const ls = at(7.4, -3.4);
  addCol(P.logSeat(b, ls.x, ls.z, faceScreen(1.2, 1) + Math.PI / 2));

  interactables.push({
    id: 'talk:pot',
    x: cf.x,
    z: cf.z,
    r: 1.9,
    y: 1.9,
    label: 'Look into the cookpot',
    talk: () => ({
      name: 'The cookpot',
      title: 'Always bubbling',
      lines: potLines(),
    }),
  });

  buildTank({ scene, addCol, updaters, interactables, pos: at(9.4, -5.2) });
}
const potLines = cycler(
  [
    'Something is bubbling in the pot. It smells like every one of Akhilesh’s favourite foods at once.',
    'A note is pinned to the table: “Whoever finishes the stew makes the next one. This means you, Tank.”',
    'You try a spoonful. It is very good. You feel ready for at least one more dungeon.',
  ],
  1,
);

// small helpers for limbs drawn between two points (a unit cylinder, aimed and stretched each frame)
const _UP = new THREE.Vector3(0, 1, 0);
const _dv = new THREE.Vector3();
function aim(o, a, b) {
  _dv.subVectors(b, a);
  const len = _dv.length();
  o.position.copy(a);
  o.quaternion.setFromUnitVectors(_UP, _dv.divideScalar(len));
  o.scale.set(1, len, 1);
}

// Tank: a huge low-poly teal-blue creature sitting down,
// wearing a blue sleep mask with red eye-patches, fast asleep.
function buildTank({ scene, addCol, updaters, interactables, pos }) {
  const { root, body, head } = makeTank();
  root.position.set(pos.x, 0, pos.z);
  root.rotation.y = faceScreen(-0.2, -1);
  scene.add(root);

  // floating Zs above his head
  root.updateMatrixWorld(true);
  const zAnchor = root.localToWorld(new THREE.Vector3(0.35, 2.8, 0.2));
  const zs = [0, 1, 2].map(() => {
    const z = textSprite('Z', { h: 0.45 });
    scene.add(z);
    return z;
  });

  updaters.push((dt, t) => {
    const br = Math.sin(t * 1.1); // slow, heavy breathing
    body.scale.set(1 + br * 0.02, 1 + br * 0.025, 1 + br * 0.02);
    head.rotation.x = 0.05 + br * 0.03;
    head.rotation.z = Math.sin(t * 0.4) * 0.03;

    zs.forEach((z, i) => {
      const p = (t * 0.32 + i / 3) % 1;
      z.position.set(zAnchor.x + p * 0.45, zAnchor.y + p * 1.1, zAnchor.z - p * 0.25);
      z.material.opacity = Math.sin(p * Math.PI) * 0.9;
      const s = 0.24 + p * 0.3;
      z.scale.set(s, s, 1);
    });
  });

  addCol([{ x: pos.x, z: pos.z, r: 1.35 }]);
  interactables.push({
    id: 'talk:tank',
    x: pos.x,
    z: pos.z,
    r: 2.7,
    y: 2.4,
    label: 'Look at Tank',
    bust: bustFor('tank', root),
    talk: () => ({ name: 'Tank', title: 'Professionally asleep', lines: tankLines() }),
  });
}

const tankLines = cycler(
  [
    'Tank is completely out. The sleep mask is doing its job, though the red patches look a little intense.',
    'Every inhale pulls the nearby leaves in an inch. Every exhale pushes them back out.',
    'You could probably move a boulder easier than you could wake him up.',
  ],
  1,
);

// ---------------- the Résumé Works (upper left) ----------------
// A little steampunk shop: copper barrel roof, a boiler, pipes and gauges, two cogs turning over the
// awning, steam from the stacks, and one framed résumé per role on the front of the counter.
// It is built in its own frame (front = +Z, facing the fire) and turned into place.
const SHOP_YAW = faceScreen(0.3, -1);
const _qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), SHOP_YAW);
// shop-local (x, z) to a world point
function shopW(x, z) {
  const c = at(SHOP.sx, SHOP.sy);
  const v = new THREE.Vector3(x, 0, z).applyQuaternion(_qy);
  return { x: c.x + v.x, z: c.z + v.z };
}

// a cog wheel in the XY plane, extruded along +Z
function gearGeo(r, teeth, depth = 0.07, tooth = 0.1) {
  const sh = new THREE.Shape();
  for (let i = 0; i < teeth * 4; i++) {
    const a = (i / (teeth * 4)) * TAU;
    const rr = i % 4 < 2 ? r + tooth : r;
    const x = Math.cos(a) * rr;
    const y = Math.sin(a) * rr;
    if (i) sh.lineTo(x, y);
    else sh.moveTo(x, y);
  }
  const hole = new THREE.Path();
  hole.absarc(0, 0, r * 0.28, 0, TAU, true);
  sh.holes.push(hole);
  for (let k = 0; k < 4; k++) {
    // four spoke windows
    const a0 = (k / 4) * TAU + 0.25;
    const w = new THREE.Path();
    w.absarc(Math.cos(a0 + 0.5) * r * 0.62, Math.sin(a0 + 0.5) * r * 0.62, r * 0.17, 0, TAU, true);
    sh.holes.push(w);
  }
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 6 });
  g.translate(0, 0, -depth / 2);
  return g;
}

// a framed résumé page for the wall: a coloured header with the role, then lines of "text"
function posterTexture(title, accent) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 176;
  const x = c.getContext('2d');
  x.fillStyle = '#e8dfc8';
  x.fillRect(0, 0, 128, 176);
  x.fillStyle = accent;
  x.fillRect(0, 0, 128, 34);
  x.fillStyle = '#f6efdc';
  x.font = '700 16px Cinzel, serif';
  x.textAlign = 'center';
  x.fillText(title, 64, 23);
  for (let i = 0; i < 12; i++) {
    x.fillStyle = i % 4 === 0 ? accent : 'rgba(60,45,30,0.5)';
    x.fillRect(12, 46 + i * 10, i % 4 === 0 ? 46 : 62 + ((i * 29) % 42), i % 4 === 0 ? 5 : 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildShop({ scene, b, addCol, updaters, interactables }) {
  const qy = _qy;
  const ql = new THREE.Quaternion();
  const eu = new THREE.Euler();
  // a batched part at shop-local (x, y, z), local rotation rot
  const put = (geo, color, x, y, z, rot = [0, 0, 0], scale = 1, jitter = 0.06) => {
    const w = shopW(x, z);
    ql.setFromEuler(eu.set(rot[0], rot[1], rot[2])).premultiply(qy);
    eu.setFromQuaternion(ql);
    b.add(geo, color, { pos: [w.x, y, w.z], rot: [eu.x, eu.y, eu.z], scale, jitter });
  };
  // moving and glowing parts live in a group in the shop's frame
  const g = new THREE.Group();
  const c0 = at(SHOP.sx, SHOP.sy);
  g.position.set(c0.x, 0, c0.z);
  g.rotation.y = SHOP_YAW;
  scene.add(g);

  const WOOD = 0x3a281c;
  const WOOD2 = 0x6a4428;
  const BRASS = 0xb8903f;
  const COPPER = 0x9a5a32;
  const PATINA = 0x5f8a74;
  const IRON = 0x2b2a2c;
  const half = Math.PI / 2;

  // platform and building
  put(new THREE.BoxGeometry(4.8, 0.14, 3.4), 0x4b4340, 0, 0.07, -0.2);
  put(new THREE.BoxGeometry(4.8, 0.05, 0.08), BRASS, 0, 0.16, 1.48);
  put(new THREE.BoxGeometry(3.8, 2.3, 1.7), WOOD, 0, 1.29, -0.95);
  put(new THREE.BoxGeometry(3.62, 2.1, 0.06), 0x4a3424, 0, 1.25, -0.08);
  for (const sx of [-1, 1]) put(new THREE.CylinderGeometry(0.09, 0.1, 2.4, 8), BRASS, sx * 1.9, 1.34, -0.1);
  put(new THREE.BoxGeometry(3.95, 0.14, 0.12), BRASS, 0, 2.38, -0.06);
  put(new THREE.BoxGeometry(3.95, 0.1, 0.1), BRASS, 0, 0.3, -0.06);
  for (let k = 0; k < 9; k++) put(new THREE.SphereGeometry(0.03, 5, 4), 0xd8b060, -1.8 + k * 0.45, 2.38, 0.01, [0, 0, 0], 1, 0); // rivets
  // copper barrel roof with brass ribs
  put(new THREE.CylinderGeometry(1.05, 1.05, 4.1, 14, 1, false, 0, Math.PI), PATINA, 0, 2.44, -0.95, [0, 0, half]);
  for (const x of [-1.7, 0, 1.7]) put(new THREE.CylinderGeometry(1.09, 1.09, 0.09, 14, 1, true, 0, Math.PI), BRASS, x, 2.44, -0.95, [0, 0, half]);
  // smokestacks
  put(new THREE.CylinderGeometry(0.2, 0.25, 1.5, 9), COPPER, 1.3, 3.2, -1.25);
  put(new THREE.CylinderGeometry(0.31, 0.27, 0.14, 9), BRASS, 1.3, 3.98, -1.25);
  put(new THREE.CylinderGeometry(0.12, 0.14, 1.0, 8), BRASS, -1.45, 3.05, -1.4);
  put(new THREE.CylinderGeometry(0.18, 0.15, 0.1, 8), COPPER, -1.45, 3.58, -1.4);

  // the sign board on the ridge
  put(new THREE.BoxGeometry(4.2, 0.52, 0.07), 0x24180f, 0, 3.78, -0.92);
  put(new THREE.BoxGeometry(4.3, 0.06, 0.1), BRASS, 0, 4.06, -0.92);
  put(new THREE.BoxGeometry(4.3, 0.06, 0.1), BRASS, 0, 3.5, -0.92);
  for (const x of [-1.6, 1.6]) put(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 5), BRASS, x, 3.35, -0.92);
  // the lettering is painted on the board itself, so it can never clip or float off it
  const sc = document.createElement('canvas');
  sc.width = 1024;
  sc.height = 128;
  const sx2 = sc.getContext('2d');
  sx2.fillStyle = '#24180f';
  sx2.fillRect(0, 0, 1024, 128);
  sx2.font = '700 74px Cinzel, Georgia, serif';
  sx2.textAlign = 'center';
  sx2.textBaseline = 'middle';
  sx2.shadowColor = 'rgba(255,170,60,0.85)';
  sx2.shadowBlur = 18;
  sx2.fillStyle = '#f4cc72';
  sx2.fillText('RÉSUMÉ WORKS', 512, 72);
  for (const x of [34, 990]) {
    sx2.beginPath();
    sx2.arc(x, 64, 12, 0, TAU);
    sx2.fillStyle = '#b8903f';
    sx2.fill();
  }
  const stex = new THREE.CanvasTexture(sc);
  stex.colorSpace = THREE.SRGBColorSpace;
  stex.anisotropy = 4;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.16, 0.52), new THREE.MeshBasicMaterial({ map: stex, toneMapped: false }));
  sign.position.set(0, 3.78, -0.88);
  g.add(sign);
  const signGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTexture('rgba(255,190,90,0.9)', 'rgba(255,140,40,0)', 64), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  signGlow.position.set(0, 3.8, -0.6);
  signGlow.scale.set(4.6, 1.1, 1);
  g.add(signGlow);

  // awning on brass posts, with lighter stripes
  put(new THREE.BoxGeometry(4.0, 0.06, 1.12), 0x6e4a2a, 0, 2.26, 0.55, [0.32, 0, 0]);
  for (const x of [-1.4, -0.47, 0.47, 1.4]) put(new THREE.BoxGeometry(0.42, 0.02, 1.13), 0xb07a3a, x, 2.3, 0.55, [0.32, 0, 0], 1, 0.03);
  for (const x of [-1.85, 1.85]) put(new THREE.CylinderGeometry(0.05, 0.06, 2.08, 6), BRASS, x, 1.04, 1.06);

  // the counter: papers, a bell, a little typesetting press
  put(new THREE.BoxGeometry(2.8, 0.9, 0.6), WOOD2, 0, 0.59, 0.75);
  put(new THREE.BoxGeometry(3.0, 0.07, 0.72), BRASS, 0, 1.07, 0.75);
  for (const x of [-1.4, -0.7, 0, 0.7, 1.4]) put(new THREE.BoxGeometry(0.06, 0.8, 0.04), BRASS, x, 0.58, 1.06);
  [[-1.05, 0.7, 3], [-0.62, 0.8, 5], [0.95, 0.68, 2]].forEach(([x, z, n]) => {
    for (let k = 0; k < n; k++) put(new THREE.BoxGeometry(0.34, 0.025, 0.26), 0xe8dcc0, x + (k % 2) * 0.02, 1.12 + k * 0.026, z, [0, (k % 3) * 0.08, 0], 1, 0.03);
  });
  put(new THREE.SphereGeometry(0.1, 10, 6, 0, TAU, 0, half), 0xd8b060, 1.25, 1.1, 0.85);
  put(new THREE.BoxGeometry(0.52, 0.22, 0.36), IRON, 0.2, 1.21, 0.66);
  put(new THREE.CylinderGeometry(0.06, 0.06, 0.6, 8), BRASS, 0.2, 1.37, 0.62, [0, 0, half]);

  // boiler on the left, piped into the wall
  put(new THREE.CylinderGeometry(0.46, 0.46, 1.4, 12), COPPER, -2.4, 0.84, -0.55);
  put(new THREE.SphereGeometry(0.46, 12, 6, 0, TAU, 0, half), COPPER, -2.4, 1.54, -0.55);
  for (const y of [0.4, 0.9, 1.4]) put(new THREE.CylinderGeometry(0.48, 0.48, 0.06, 12), BRASS, -2.4, y, -0.55);
  put(new THREE.CylinderGeometry(0.07, 0.07, 0.6, 7), BRASS, -2.0, 1.25, -0.55, [0, 0, half]);
  put(new THREE.TorusGeometry(0.14, 0.03, 5, 12), 0x8a2a20, -2.4, 1.0, -0.08); // valve wheel
  // pipe up the right corner, over to the big stack
  put(new THREE.CylinderGeometry(0.07, 0.07, 2.3, 7), COPPER, 2.06, 1.3, -0.35);
  put(new THREE.SphereGeometry(0.1, 7, 5), BRASS, 2.06, 2.46, -0.35);
  put(new THREE.CylinderGeometry(0.07, 0.07, 0.95, 7), COPPER, 2.06, 2.46, -0.82, [half, 0, 0]);
  // crates, a barrel and a gas lamp
  put(new THREE.BoxGeometry(0.55, 0.55, 0.55), 0x6a4a2c, 2.4, 0.42, 0.85, [0, 0.3, 0]);
  put(new THREE.BoxGeometry(0.42, 0.42, 0.42), 0x7a5634, 2.45, 0.9, 0.8, [0, -0.2, 0]);
  put(new THREE.CylinderGeometry(0.3, 0.27, 0.7, 10), 0x5a3c24, -2.35, 0.49, 1.0);
  put(new THREE.CylinderGeometry(0.31, 0.31, 0.04, 10), IRON, -2.35, 0.7, 1.0);
  put(new THREE.CylinderGeometry(0.05, 0.07, 2.3, 6), IRON, -2.65, 1.15, 1.75);
  put(new THREE.CylinderGeometry(0.16, 0.1, 0.1, 6), IRON, -2.65, 2.32, 1.75);

  // the résumés, framed on the front of the counter, one per role
  const ROLES = [
    ['AI / ML', '#3a5a8a'],
    ['AI ENGINEER', '#2f6f6a'],
    ['FWD DEPLOYED', '#8a5a2a'],
    ['DATA', '#6a3a6a'],
  ];
  ROLES.forEach(([title, accent], k) => {
    const x = -1.05 + k * 0.7;
    put(new THREE.BoxGeometry(0.58, 0.76, 0.03), 0x8a6a30, x, 0.6, 1.06);
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.68), new THREE.MeshLambertMaterial({ map: posterTexture(title, accent), emissive: 0x3a3020 }));
    pm.position.set(x, 0.6, 1.08);
    g.add(pm);
  });

  // two cogs turning over the awning, and a pressure gauge whose needle twitches
  const big = new THREE.Mesh(gearGeo(0.5, 12), lam(BRASS, { emissive: 0x1a1206 }));
  big.position.set(-1.2, 2.72, -0.04);
  big.castShadow = true;
  const small = new THREE.Mesh(gearGeo(0.3, 8), lam(COPPER, { emissive: 0x140a04 }));
  small.position.set(-0.43, 2.97, -0.02);
  small.castShadow = true;
  g.add(big, small);
  const gauge = new THREE.Mesh(new THREE.CircleGeometry(0.15, 16), basic(0xe8dfc8));
  gauge.position.set(1.62, 1.95, 0.0);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 5, 16), lam(BRASS));
  rim.position.copy(gauge.position);
  const needle = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.12, 0.01), basic(0x8a1a10));
  needle.geometry.translate(0, 0.05, 0);
  needle.position.set(1.62, 1.95, 0.01);
  g.add(gauge, rim, needle);

  // lanterns under the awning and on the lamp post
  const lampMat = basic(0xffc070);
  const lamps = [[-1.3, 1.9, 0.95], [1.3, 1.9, 0.95], [-2.65, 2.45, 1.75]].map(([x, y, z]) => {
    const m = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), lampMat);
    m.position.set(x, y, z);
    m.scale.set(1, 1.4, 1);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(0.9, 0.9, 1);
    m.add(halo);
    g.add(m);
    return halo;
  });
  const light = new THREE.PointLight(0xffaa55, 7, 7, 1.6);
  light.position.set(0, 1.9, 1.2);
  g.add(light);
  const boilerGlow = new THREE.PointLight(0xff7a30, 2.5, 3, 1.8);
  boilerGlow.position.set(-2.4, 0.6, 0.0);
  g.add(boilerGlow);

  // steam from the stacks
  const steamTex = glowTexture('rgba(225,225,220,0.85)', 'rgba(200,200,200,0)', 64);
  const puffs = [];
  for (let k = 0; k < 9; k++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, transparent: true, opacity: 0, depthWrite: false }));
    const stack = k % 3 === 2 ? [-1.45, 3.63, -1.4] : [1.3, 4.05, -1.25];
    g.add(s);
    puffs.push({ s, stack, off: k / 9 });
  }

  // colliders and the counter
  for (let x = -1.8; x <= 1.81; x += 0.6) addCol([{ ...shopW(x, -0.95), r: 0.85 }]);
  for (const x of [-1.1, -0.4, 0.3, 1.0]) addCol([{ ...shopW(x, 0.78), r: 0.4 }]);
  addCol([{ ...shopW(-2.4, -0.55), r: 0.55 }, { ...shopW(2.42, 0.85), r: 0.45 }, { ...shopW(-2.35, 1.0), r: 0.35 }, { ...shopW(-2.65, 1.75), r: 0.15 }]);
  const front = shopW(0, 1.55);
  interactables.push({ id: 'resumeshop', x: front.x, z: front.z, r: 1.9, y: 2.7, label: 'Browse the Résumé Works' });

  updaters.push((dt, t) => {
    big.rotation.z = t * 0.6;
    small.rotation.z = -t * 0.6 * (0.5 / 0.3) + 0.2;
    needle.rotation.z = -0.6 + Math.sin(t * 0.7) * 0.5 + Math.sin(t * 9) * 0.05;
    const flick = 0.9 + Math.sin(t * 11) * 0.05 + Math.sin(t * 6.3) * 0.05;
    light.intensity = 7 * flick;
    boilerGlow.intensity = 2.2 + Math.sin(t * 3) * 0.6;
    lamps.forEach((h, k) => (h.material.opacity = 0.6 * flick + Math.sin(t * 5 + k) * 0.05));
    signGlow.material.opacity = 0.3 + Math.sin(t * 1.5) * 0.05;
    for (const p of puffs) {
      const f = (t * 0.22 + p.off) % 1;
      p.s.position.set(p.stack[0] + f * 0.6 + Math.sin(t + p.off * 9) * 0.1, p.stack[1] + f * 1.8, p.stack[2] + f * 0.2);
      const sc = 0.35 + f * 1.1;
      p.s.scale.set(sc, sc, 1);
      p.s.material.opacity = Math.sin(f * Math.PI) * 0.45;
    }
  });
}

// ---------------- the old guardian (by the Résumé Works) ----------------
// Rivet: an angular red-and-blue mechanical spider with a segmented abdomen,
// glowing red optics, and eight articulated legs, patrolling its old beat beside the shop.
function buildGuardian({ scene, addCol, updaters, interactables }) {
  const P0 = shopW(-2.5, 2.45);
  const P1 = shopW(-1.15, 2.7);
  const LOOK = shopW(-1.2, 7); // out towards the fire, and whoever is coming
  const { red, RED_EYE, AMBER, bot, BODY_Y, body, eyeMat, mand, eyeLight, beam, beamMesh, BASE, legs } = makeSpiderBot();
  scene.add(bot);

  const col = { x: P0.x, z: P0.z, r: 0.7 };
  addCol([col]);
  const it = {
    id: 'talk:guardian',
    x: P0.x,
    z: P0.z,
    r: 2.4,
    y: 1.9,
    label: 'Face Rivet',
    bust: bustFor('spiderBot', bot),
    talk: () => ({ name: 'Rivet', title: 'Mechanical arachnid · last sentinel of the Spider Order', lines: guardianLines() }),
  };
  interactables.push(it);

  const hip = new THREE.Vector3();
  const knee = new THREE.Vector3();
  const foot = new THREE.Vector3();
  const headingTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
  const lerpAng = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
  let heading = headingTo(P0, LOOK);

  // 20 second loop: walk the beat, stop and stand watch (rearing up), walk back, watch again
  const WALK = 5;
  const WATCH = 5;
  updaters.push((dt, t) => {
    const c = t % (2 * (WALK + WATCH));
    let x;
    let z;
    let want;
    let walking = false;
    let watch = -1; // 0..1 through a watch, -1 while walking
    if (c < WALK) {
      const k = sstep(c / WALK, 0, 1);
      x = P0.x + (P1.x - P0.x) * k;
      z = P0.z + (P1.z - P0.z) * k;
      want = headingTo(P0, P1);
      walking = true;
    } else if (c < WALK + WATCH) {
      x = P1.x;
      z = P1.z;
      want = headingTo(P1, LOOK);
      watch = (c - WALK) / WATCH;
    } else if (c < 2 * WALK + WATCH) {
      const k = sstep((c - WALK - WATCH) / WALK, 0, 1);
      x = P1.x + (P0.x - P1.x) * k;
      z = P1.z + (P0.z - P1.z) * k;
      want = headingTo(P1, P0);
      walking = true;
    } else {
      x = P0.x;
      z = P0.z;
      want = headingTo(P0, LOOK);
      watch = (c - 2 * WALK - WATCH) / WATCH;
    }
    heading = lerpAng(heading, want, Math.min(1, dt * 3));
    bot.position.set(x, 0, z);
    bot.rotation.y = heading;
    const step = walking ? 1 : 0;
    // rear up in the middle of each watch
    const threat = watch >= 0 ? Math.max(0, Math.sin(((watch - 0.3) / 0.4) * Math.PI)) * (watch > 0.3 && watch < 0.7 ? 1 : 0) : 0;

    body.position.y = BODY_Y + Math.sin(t * 2.2) * 0.01 + (walking ? Math.abs(Math.sin(t * 7)) * 0.025 : 0) + threat * 0.14;
    body.rotation.x = -threat * 0.35;
    body.rotation.z = walking ? Math.sin(t * 7) * 0.03 : 0;
    mand.forEach((m, j) => (m.rotation.y = (j ? 1 : -1) * (0.1 + threat * 0.45 + (threat > 0 ? Math.max(0, Math.sin(t * 14)) * 0.2 : 0))));
    // the beam sweeps while walking, scans slowly side to side while watching
    beam.rotation.y = walking ? Math.sin(t * 1.6) * 0.6 : Math.sin(t * 0.9) * 0.9 * (1 - threat);
    beamMesh.rotation.x = -Math.PI / 2 + 0.4 - threat * 0.3;
    // eyes flare from red to amber when it rears
    eyeMat.color.copy(RED_EYE).lerp(AMBER, threat);
    eyeLight.color.copy(eyeMat.color);
    beamMesh.material.color.copy(eyeMat.color);
    beamMesh.material.opacity = 0.08 + 0.05 * Math.sin(t * 5) ** 2 + threat * 0.12;
    eyeLight.intensity = 2 + 0.5 * Math.sin(t * 2.5) + threat * 3;

    legs.forEach((L) => {
      const { i, s } = L;
      const ph = t * 7 + L.group * Math.PI;
      hip.set(s * 0.22, body.position.y - 0.02, 0.24 - i * 0.13);
      foot.set(s * BASE[i][0], 0.02, BASE[i][1] + Math.sin(ph) * 0.14 * step);
      foot.y += Math.max(0, Math.cos(ph)) * 0.12 * step;
      if (i === 0 && threat > 0) {
        foot.y += threat * 1.0;
        foot.z += threat * 0.25;
        foot.x -= s * threat * 0.3;
      }
      knee.lerpVectors(hip, foot, 0.45);
      knee.y += 0.36 + (i === 0 ? threat * 0.25 : 0);
      knee.x += s * 0.14;
      aim(L.femur, hip, knee);
      aim(L.tibia, knee, foot);
      L.knee.position.copy(knee);
      L.knee.quaternion.copy(L.femur.quaternion);
    });

    col.x = x;
    col.z = z;
    it.x = x;
    it.z = z;
  });
}
const guardianLines = cycler(
    [
      'I was built by the Spider Order to guard this ground. Long after they vanished, my watch continues.',

      'There used to be something here worth guarding. I forget what. I guard it anyway.',

      'Scanning... no hostile intent detected. You may pass, little human. Try not to break anything. I have enough repairs to do.',

      'My creators are long gone, and so is whatever they built here. I remain. I am rather impressive, after all.'
    ],
  1,
);

// ---------------- the hearth (centre): Akhilesh and his cats ----------------
function buildHearth({ scene, b, addCol, updaters, interactables }) {
  // the masked wanderer sitting on his log by the fire
  const seat = at(2.2, -0.7);
  const akh = buildAutumn();
  akh.root.position.set(seat.x, -0.33, seat.z);
  akh.root.rotation.y = faceScreen(-2.2, 0.7);
  akh.legs.forEach((l) => (l.rotation.x = -1.05));
  akh.body.rotation.x = 0.12;
  akh.arms.forEach((a) => (a.rotation.x = -0.75));
  scene.add(akh.root);
  const col = { x: seat.x, z: seat.z, r: 0.55 };
  addCol([col]);

  // a note left on the log while he is away at the Gate
  const noteMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.22), new THREE.MeshLambertMaterial({ color: 0xd8c7a0, side: THREE.DoubleSide }));
  noteMesh.rotation.set(-Math.PI / 2, 0, 0.4);
  noteMesh.position.set(seat.x, 0.52, seat.z);
  scene.add(noteMesh);

  // the cats: Bober Kulba (black) sitting up beside him, Snowbell (white) on her feet at the end of the log
  const tux = makeCat({ fur: 0x1a1a1e, eyes: 0xf2b23a });
  const tq = at(2.85, -1.6);
  tux.g.position.set(tq.x, 0, tq.z);
  tux.g.scale.setScalar(1.35);
  tux.g.rotation.y = faceScreen(-0.5, -1);
  scene.add(tux.g);
  const tuxCol = { x: tq.x, z: tq.z, r: 0.3 };
  addCol([tuxCol]);
  const org = makeCat({ fur: 0xe4e2dc, eyes: 0x5aaaff, nose: 0xd89aa0, stand: true });
  const oq = at(2.5, 0.12);
  org.g.position.set(oq.x, 0.46, oq.z); // up on the end of the log
  org.g.scale.setScalar(1.35);
  org.g.rotation.y = faceScreen(-1, -0.6);
  scene.add(org.g);

  // the four roads passed: he has gone ahead to the Gate (he is the boss there) and taken his cats,
  // leaving a note. The Gate won: he was Akhilesh all along, and the note is gone too.
  const away = () => fourRoadsDone() && !trialCleared('gate');
  const gone4good = () => trialCleared('gate');
  const it = { id: 'npc', x: seat.x, z: seat.z, r: 2.2, y: 2.2, label: 'Talk to Autumn', bust: bustFor('autumn', akh) };
  const noteIt = {
    id: 'talk:akhnote',
    x: seat.x,
    z: seat.z,
    r: 0,
    y: 1.0,
    label: 'Read the note on the log',
    talk: () => ({
      name: 'A note on the log',
      title: 'In a hurried hand',
      lines: ['“Gone to the Eternal Gate. Someone has to guard the last road, and it may as well be me.”', '“Took the cats with me. Snowbell would only have sat in the fire. — A.”'],
    }),
  };
  interactables.push(
    it,
    noteIt,
    {
      id: 'talk:tux',
      x: tq.x,
      z: tq.z,
      r: 1.3,
      y: 1.0,
      label: 'Pet Bober Kulba',
      bust: bustFor('blackCat', tux),
      talk: () => ({ name: 'Bober Kulba', title: 'The black cat · two amber eyes in the dark', lines: tuxLines() }),
    },
    {
      id: 'talk:orange',
      x: oq.x,
      z: oq.z,
      r: 1.3,
      y: 1.1,
      label: 'Pet Snowbell',
      bust: bustFor('greyCat', org),
      talk: () => ({ name: 'Snowbell', title: 'The white cat · always on the move, never far away', lines: orangeLines() }),
    },
  );

  let wasAway = null;
  updaters.push((dt, t) => {
    const final = gone4good();
    const gone = away() || final;
    const key = final ? 'final' : gone ? 'away' : 'here';
    if (key !== wasAway) {
      wasAway = key;
      akh.root.visible = !gone;
      noteMesh.visible = gone && !final;
      col.r = gone ? 0 : 0.55;
      it.r = gone ? 0 : 2.2;
      noteIt.r = gone && !final ? 1.6 : 0;
      // the cats go with him
      tux.g.visible = org.g.visible = !gone;
      tuxCol.r = gone ? 0 : 0.3;
      for (const ci of interactables) if (ci.id === 'talk:tux' || ci.id === 'talk:orange') ci.r = gone ? 0 : 1.3;
    }
    // Akhilesh breathes, watches the fire, and looks up at whoever comes close
    const pl = life.player;
    let look = 0;
    if (pl && !gone) {
      const d = Math.hypot(pl.x - seat.x, pl.z - seat.z);
      if (d < 4) {
        const want = Math.atan2(pl.x - seat.x, pl.z - seat.z) - akh.root.rotation.y;
        look = THREE.MathUtils.clamp(Math.atan2(Math.sin(want), Math.cos(want)), -1.1, 1.1);
      }
    }
    akh.head.rotation.y += (look - akh.head.rotation.y) * Math.min(1, dt * 4);
    akh.head.rotation.x = look ? -0.05 : 0.18;
    akh.torso.scale.y = 1 + Math.sin(t * 1.3) * 0.012;
    // the cats
    tux.tail.rotation.y = Math.sin(t * 1.4) * 0.25;
    tux.head.rotation.y = Math.sin(t * 0.4) * 0.5 + (Math.sin(t * 0.13) > 0.8 ? 0.6 : 0);
    tux.head.rotation.z = Math.sin(t * 0.9) > 0.95 ? 0.15 : 0;
    org.body.scale.y = 0.12 * (1 + Math.sin(t * 1.6) * 0.04);
    org.tail.rotation.y = Math.sin(t * 1.1) * 0.3;
    org.head.rotation.y = Math.sin(t * 0.3) * 0.4;
  });
}
const tuxLines = cycler(
  [
    'Bober Kulba sits very upright by the fire, amber eyes half closed. He is clearly in charge here.',
    'He accepts exactly three pets, then looks at you as if to say: that will do.',
    'He slow-blinks at you. In cat, that means you can stay.',
  ],
  1,
);
const orangeLines = cycler(
  [
    'Snowbell winds round your boots once, twice, then goes back to watching the fire with pale blue eyes.',
    'You pet her. She leans into your hand, purring, then wanders three steps away and sits as if nothing happened.',
    'She stares at the masked man on the log for a long moment, then at you. She seems to be comparing notes.',
  ],
  1,
);

// ---------------- entry point ----------------
export const life = { player: null };
// Sir Wade and Monsieur LeBeau: wait() keeps them by the campfire, play() sends them to the court
export const volley = { wait: () => {}, play: () => {} };
export function buildCampLife(ctx) {
  buildShop(ctx);
  buildCourt(ctx);
  buildBeach(ctx);
  buildKitchen(ctx);
  buildGuardian(ctx);
  buildHearth(ctx);
}
