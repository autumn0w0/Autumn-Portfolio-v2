// The Ashen Camp: the central hub of the Forgotten Kingdom.
// Builds terrain, props, distant landmarks, lights and the camp's characters,
// and returns what the game loop needs (colliders, interactables, updaters).
import * as THREE from 'three';
import { Batch, flatMat, fbm, rng, S, faceScreen, PAL, glowTexture, mistTexture } from './geo.js';
import * as P from './props.js';
import { Fire, Ash, Mist, veil } from './effects.js';
import { makeDagger } from './player.js';
import { makeAnkylosaurus, makeGuardianKnight, bustFor } from './characters.js';
import { locations } from '../content.js';
import { ROUTE, TRIALS, roadOpen, trialPassed, fourRoadsDone } from '../game/build.js';
import { state } from '../game/state.js';
import { buildCampLife, life, zoneFlat, zoneHeight, zoneColor, inZone, waterDepth } from './campLife.js';

export const CAMP_R = 15; // free-walk radius
const PATH_W = 1.25; // half-width of walkable road
const ROAD_END = 16.8; // roads are walkable up to here, then the mist veil

// Roads in screen space (sx, sy): from the camp towards each location.
const roads = locations
  .filter((l) => l.id !== 'camp')
  .map((l) => ({ id: l.id, a: [0, 0], b: l.road }));

function distSeg(px, py, [ax, ay], [bx, by]) {
  const vx = bx - ax;
  const vy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy)));
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}
function roadDist(sx, sy) {
  let d = Infinity;
  for (const r of roads) d = Math.min(d, distSeg(sx, sy, r.a, r.b));
  return d;
}

// world <-> screen helpers (the S() transform is a pure rotation)
const toS = (x, z) => ({ sx: x * Math.SQRT1_2 - z * Math.SQRT1_2, sy: -x * Math.SQRT1_2 - z * Math.SQRT1_2 });

// The training yard: a fenced clearing in the lower-left gap between the Academy and Dungeons
// roads, with a straw dummy and an archery target to try weapons on. Screen-space ellipse.
const YARD = { sx: -11.2, sy: -6.2, rx: 3.4, ry: 2.6 };
// < 1 inside the yard, 1 on its edge
function yardE(x, z) {
  const { sx, sy } = toS(x, z);
  return Math.hypot((sx - YARD.sx) / YARD.rx, (sy - YARD.sy) / YARD.ry);
}

export function buildCamp(scene, { quality = 'high' } = {}) {
  const rand = rng(42);
  const colliders = [];
  const interactables = [];
  const updaters = [];
  const addCol = (list) => colliders.push(...list);

  // ---------------- lights ----------------
  const hemi = new THREE.HemisphereLight(0x6a7596, 0x2a231c, 2.35);
  scene.add(hemi);
  const moon = new THREE.DirectionalLight(0xa9b8dc, 2.15);
  moon.position.set(-14, 26, 6);
  moon.castShadow = true;
  moon.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
  const sc = moon.shadow.camera;
  sc.left = -22;
  sc.right = 22;
  sc.top = 22;
  sc.bottom = -22;
  sc.near = 1;
  sc.far = 70;
  moon.shadow.bias = -0.0008;
  moon.shadow.normalBias = 0.03;
  scene.add(moon);
  scene.add(moon.target);

  // ---------------- terrain ----------------
  const size = 84;
  const seg = 112;
  const plane = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2).toNonIndexed();
  const pos = plane.attributes.position;
  const heightAt = (x, z) => {
    const r = Math.hypot(x, z);
    const { sx, sy } = toS(x, z);
    const rd = roadDist(sx, sy);
    let h = (fbm(x * 0.15 + 9, z * 0.15 + 3, 3) - 0.5) * 0.35;
    const hill = THREE.MathUtils.smoothstep(r, 17.5, 29) * (1.2 + fbm(x * 0.08, z * 0.08, 3) * 4.5);
    const roadFlat = THREE.MathUtils.smoothstep(rd, 1.8, 4.5);
    h += hill * roadFlat;
    if (r < 2.2) h *= r / 2.2;
    h *= THREE.MathUtils.smoothstep(yardE(x, z), 1.05, 1.9); // the yard is flat
    h *= 1 - zoneFlat(x, z); // so are the clearings between the roads
    return h + zoneHeight(x, z);
  };
  for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
  const cols = new Float32Array(pos.count * 3);
  const cGrass = [new THREE.Color(0x2e3a2e), new THREE.Color(0x384634), new THREE.Color(0x44503a), new THREE.Color(0x3a3f30)];
  const cDirt = new THREE.Color(0x4d4134);
  const cDirt2 = new THREE.Color(0x5b4c3b);
  const cAsh = new THREE.Color(0x2b2724);
  const cStone = new THREE.Color(0x55524c);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i += 3) {
    const cx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const cz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const r = Math.hypot(cx, cz);
    const { sx, sy } = toS(cx, cz);
    const n = fbm(cx * 0.12, cz * 0.12, 4);
    const n2 = fbm(cx * 0.5 + 40, cz * 0.5, 2);
    tmp.copy(cGrass[Math.min(3, Math.floor(n * 4.2))]);
    tmp.lerp(cGrass[3], THREE.MathUtils.smoothstep(r, 17, 27) * 0.6);
    const rd = roadDist(sx, sy);
    const dirt = Math.max(1 - THREE.MathUtils.smoothstep(rd, PATH_W - 0.2, PATH_W + 0.9 + n2 * 0.8), 1 - THREE.MathUtils.smoothstep(r, 3.6, 5.6 + n2));
    tmp.lerp(n2 > 0.55 ? cDirt2 : cDirt, dirt);
    // a worn stone ring around the fire
    if (r > 1.7 && r < 2.6 && n2 > 0.35) tmp.lerp(cStone, 0.7);
    if (r < 1.7) tmp.lerp(cAsh, 0.85);
    // trampled earth in the training yard
    tmp.lerp(n2 > 0.5 ? cDirt2 : cDirt, 1 - THREE.MathUtils.smoothstep(yardE(cx, cz), 0.75, 1.15 + n2 * 0.3));
    // sand, water and kitchen earth in the clearings
    zoneColor(cx, cz, tmp, n2);
    const k = 0.92 + rand() * 0.16;
    for (let j = 0; j < 3; j++) {
      cols[(i + j) * 3] = tmp.r * k;
      cols[(i + j) * 3 + 1] = tmp.g * k;
      cols[(i + j) * 3 + 2] = tmp.b * k;
    }
  }
  plane.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  plane.computeVertexNormals();
  const ground = new THREE.Mesh(plane, flatMat());
  ground.receiveShadow = true;
  scene.add(ground);

  // ---------------- props ----------------
  const b = new Batch(11);
  const at = (sx, sy) => S(sx, sy);
  const free = (x, z, rad) => colliders.every((c) => Math.hypot(c.x - x, c.z - z) > c.r + rad);

  // Bonfire
  addCol(P.bonfireBase(b, 0, 0, rand));
  const fire = new Fire(scene, 0, 0, { size: 1, light: 34, range: 22, embers: 70, shadow: quality === 'high' });
  updaters.push((dt) => fire.update(dt));
  interactables.push({ id: 'bonfire', x: 0, z: 0, r: 3.0, y: 2.4, label: 'Rest at the bonfire' });

  // Log seats around the fire
  const seatNPC = at(2.2, -0.7);
  addCol(P.logSeat(b, seatNPC.x, seatNPC.z, faceScreen(0.7, 2.2) + Math.PI / 2));
  const seat2 = at(-0.6, -2.4);
  addCol(P.logSeat(b, seat2.x, seat2.z, faceScreen(1, 0) + Math.PI / 2 + 0.15));

  // The Ashen Dagger, stuck in a stump by the fire: the wanderer's first weapon
  const dg = at(2.0, 2.6);
  b.add(new THREE.CylinderGeometry(0.42, 0.5, 0.6, 8), 0x4a3a2c, { pos: [dg.x, 0.3, dg.z], grad: 0.4 });
  b.add(new THREE.CylinderGeometry(0.36, 0.36, 0.02, 8), 0x8a7458, { pos: [dg.x, 0.61, dg.z] }); // cut face
  addCol([{ x: dg.x, z: dg.z, r: 0.55 }]);
  if (!state.items.dagger && !state.build?.gun) {
    const dagger = makeDagger();
    dagger.scale.setScalar(1.8);
    dagger.position.set(dg.x + 0.05, 0.62, dg.z);
    dagger.rotation.set(0.25, faceScreen(1, 0), -0.18); // point buried in the wood, leaning a little
    scene.add(dagger);
    const dglint = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: glowTexture('rgba(220,235,255,1)', 'rgba(160,190,255,0)', 64), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
    );
    dglint.position.set(dg.x, 1.45, dg.z);
    dglint.scale.set(0.7, 0.7, 1);
    scene.add(dglint);
    updaters.push((dt, t) => {
      dglint.material.opacity = 0.2 + Math.max(0, Math.sin(t * 1.8 + 1)) ** 6 * 0.8;
    });
    interactables.push({ id: 'dagger', x: dg.x, z: dg.z, r: 1.8, y: 1.6, label: 'Take the dagger', mesh: dagger, glint: dglint });
  }

  // Training yard (lower left): a straw dummy and an archery target that take hits but never break
  const targets = [];
  {
    const yc = at(YARD.sx, YARD.sy);
    // low fence round the far side; open towards the camp
    const toCamp = Math.atan2(-YARD.sy, -YARD.sx);
    let prev = null;
    for (let a = toCamp + 1.25; a <= toCamp + Math.PI * 2 - 1.25 + 1e-3; a += 0.36) {
      const q = at(YARD.sx + Math.cos(a) * (YARD.rx + 0.35), YARD.sy + Math.sin(a) * (YARD.ry + 0.35));
      b.add(new THREE.BoxGeometry(0.14, 0.9, 0.14), 0x3a2c20, { pos: [q.x, 0.45, q.z], rot: [0, rand(), (rand() - 0.5) * 0.12] });
      if (prev) {
        const mx = (prev.x + q.x) / 2;
        const mz = (prev.z + q.z) / 2;
        const len = Math.hypot(q.x - prev.x, q.z - prev.z);
        const ang = Math.atan2(q.x - prev.x, q.z - prev.z);
        for (const y of [0.35, 0.7]) b.add(new THREE.BoxGeometry(0.07, 0.09, len + 0.1), 0x4a3a2c, { pos: [mx, y, mz], rot: [0, ang, 0] });
      }
      prev = q;
    }
    // hay bales and a torch
    const hay = 0xb08a4a;
    for (const [sx, sy, rot] of [
      [-14.0, -6.9, 0.3],
      [-13.6, -7.7, 1.2],
    ]) {
      const q = at(sx, sy);
      b.add(new THREE.BoxGeometry(0.9, 0.55, 0.6), hay, { pos: [q.x, 0.28, q.z], rot: [0, rot, 0], grad: 0.3 });
      b.add(new THREE.BoxGeometry(0.92, 0.05, 0.62), 0x6a5030, { pos: [q.x, 0.32, q.z], rot: [0, rot, 0] });
      addCol([{ x: q.x, z: q.z, r: 0.5 }]);
    }
    const tq = at(-12.4, -8.3);
    addCol(P.torchPost(b, tq.x, tq.z));
    const yf = new Fire(scene, tq.x, tq.z, { size: 0.34, light: 10, range: 12, embers: 10 });
    yf.group.position.y = 1.9;
    updaters.push((dt) => yf.update(dt));

    // the straw dummy
    const dq = at(-10.2, -7.1);
    const dummy = makeDummy();
    dummy.obj.position.set(dq.x, 0, dq.z);
    dummy.obj.rotation.y = faceScreen(1.2, 0.9);
    scene.add(dummy.obj);
    addCol([{ x: dq.x, z: dq.z, r: 0.42 }]);
    targets.push({ ...dummy, x: dq.x, z: dq.z, r: 0.62, color: 0xe0c070, name: 'dummy' });

    // the archery target, facing back across the yard
    const aq = at(-13.6, -4.7);
    const board = makeTargetBoard();
    board.obj.position.set(aq.x, 0, aq.z);
    board.obj.rotation.y = faceScreen(1, -0.85);
    scene.add(board.obj);
    addCol([{ x: aq.x, z: aq.z, r: 0.5 }]);
    targets.push({ ...board, x: aq.x, z: aq.z, r: 0.75, color: 0xff6a4a, name: 'target' });
    void yc;
  }

  // Anky the ankylosaurus, Akhilesh's favourite dinosaur, asleep in the open grass between
  // the training yard and the north-west ruins, facing the bonfire. He wakes when you come near.
  {
    const q = at(-8.8, -0.7);
    const anky = makeAnkylosaurus(() => life.player);
    const ground = Math.max(0, heightAt(q.x, q.z));
    anky.obj.position.set(q.x, ground + 0.08, q.z); // up on his straw bed
    anky.obj.rotation.y = Math.atan2(q.z, -q.x); // his head (+x) points at the bonfire at the centre
    scene.add(anky.obj);

    // his straw bed: a low oval mound of hay under him, loose straws on top and poking out of the edge
    {
      const hay = rng(1907); // its own random stream, so the rest of the camp's scatter doesn't move
      const yaw = anky.obj.rotation.y;
      const up = new THREE.Vector3(0, 1, 0);
      const W = (lx, lz) => new THREE.Vector3(lx, 0, lz).applyAxisAngle(up, yaw).add(new THREE.Vector3(q.x, 0, q.z));
      const STRAW = [0xc9a24a, 0xd8b45a, 0xb08a38, 0xe2c46e, 0x9a7a34];
      const BX = -0.25; // centre of the bed along his body (he is longer towards the tail)
      const RX = 2.0; // half length
      const RZ = 1.25; // half width
      const c = W(BX, 0);
      b.add(new THREE.CylinderGeometry(1, 1.12, 0.1, 16), 0xb8923e, { pos: [c.x, ground + 0.05, c.z], rot: [0, yaw, 0], scale: [RX, 1, RZ], jitter: 0.12 });
      b.add(new THREE.CylinderGeometry(0.82, 1, 0.06, 16), 0xcaa24c, { pos: [c.x, ground + 0.12, c.z], rot: [0, yaw, 0], scale: [RX, 1, RZ], jitter: 0.14 });
      // loose straws lying on the bed
      for (let i = 0; i < 90; i++) {
        const a = hay() * Math.PI * 2;
        const r = Math.sqrt(hay()) * 0.95;
        const p = W(BX + Math.cos(a) * r * RX, Math.sin(a) * r * RZ);
        b.add(new THREE.BoxGeometry(0.42 + hay() * 0.3, 0.018, 0.035), STRAW[i % STRAW.length], {
          pos: [p.x, ground + 0.15 + hay() * 0.02, p.z],
          rot: [0, hay() * Math.PI, (hay() - 0.5) * 0.15],
          jitter: 0.1,
        });
      }
      // loose straws spilling over the rim, lying in every direction
      for (let i = 0; i < 40; i++) {
        const a = hay() * Math.PI * 2;
        const r = 0.9 + hay() * 0.22;
        const p = W(BX + Math.cos(a) * RX * r, Math.sin(a) * RZ * r);
        b.add(new THREE.BoxGeometry(0.3 + hay() * 0.3, 0.018, 0.032), STRAW[(i * 3) % STRAW.length], {
          pos: [p.x, ground + 0.05 + hay() * 0.05, p.z],
          rot: [0, hay() * Math.PI, (hay() - 0.5) * 0.25],
          jitter: 0.1,
        });
      }
    }
    updaters.push(anky.update);
    // colliders along his body
    const fwd = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), anky.obj.rotation.y);
    addCol([-1.0, 0, 0.9].map((d) => ({ x: q.x + fwd.x * d, z: q.z + fwd.z * d, r: 0.75 })));
    interactables.push({
      id: 'talk:anky',
      x: q.x,
      z: q.z,
      r: 2.4,
      y: 2.0,
      label: 'Say hello to Anky',
      bust: bustFor('anky', anky),
      talk: () => ({ name: 'Anky the ankylosaurus', title: 'Bonk Potato', lines: ankyLines() }),
    });
  }

  // (The tent and bedrolls moved to the camp kitchen, lower right: see campLife.js.)

  // Ruins
  const ruin = (sx, sy, h, broken) => {
    const p = at(sx, sy);
    addCol(P.pillar(b, p.x, p.z, h, broken, rand));
  };
  // the clearings between the roads are lived in now; the old ruins stand at the edge of the wood
  ruin(-2.4, 13.9, 2.6, true);
  ruin(13.2, 1.2, 3.2, false);
  ruin(-13.0, 1.0, 1.6, true);
  const w1 = at(-12.0, 7.4);
  addCol(P.wall(b, w1.x, w1.z, 3.6, 2.0, Math.PI / 4 + 0.9, rand));
  [
    [-1.6, 12.4],
    [12.6, 1.4],
    [-12.6, 2.2],
  ].forEach(([sx, sy]) => {
    const p = at(sx, sy);
    P.slab(b, p.x, p.z, 1, rand);
  });

  // Hidden note, tucked by the old wall out west, past the Résumé Works
  const note = at(-12.4, 8.4);
  const noteMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.3), new THREE.MeshLambertMaterial({ color: PAL.parchment, side: THREE.DoubleSide }));
  noteMesh.rotation.set(-Math.PI / 2, 0, 0.6);
  noteMesh.position.set(note.x, 0.03, note.z);
  noteMesh.receiveShadow = true;
  scene.add(noteMesh);
  P.rock(b, note.x + 0.5, note.z - 0.2, 0.6, rand);
  const glint = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTexture('rgba(255,235,190,1)', 'rgba(255,200,120,0)', 64), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  glint.position.set(note.x, 0.25, note.z);
  glint.scale.set(0.6, 0.6, 1);
  scene.add(glint);
  updaters.push((dt, t) => {
    glint.material.opacity = 0.15 + Math.max(0, Math.sin(t * 1.4)) ** 6 * 0.85;
  });
  interactables.push({ id: 'note', x: note.x, z: note.z, r: 1.5, y: 1.0, label: 'Pick up the note', hidden: true, mesh: noteMesh, glint });

  // the roads are dirt from the fire; their last stretch, where the trial begins, is paved
  const PAVE = 13.0;
  const SLAB = [0x5c5852, 0x524e48, 0x66615a, 0x4a4742];
  function flagstones(ux, uy) {
    const vx = -uy;
    const vy = ux; // across the road
    for (let t = PAVE; t < ROAD_END - 0.2; t += 0.62) {
      let c = -1.05;
      while (c < 1.0) {
        const w = Math.min(1.05 - c, 0.38 + rand() * 0.42);
        const along = t + (rand() - 0.5) * 0.08;
        const across = c + w / 2;
        const p = at(ux * along + vx * across, uy * along + vy * across);
        const ang = faceScreen(ux, uy) + (rand() - 0.5) * 0.12;
        b.add(new THREE.BoxGeometry(w - 0.06, 0.1, 0.54), SLAB[Math.floor(rand() * SLAB.length)], {
          pos: [p.x, heightAt(p.x, p.z) - 0.02, p.z],
          rot: [0, ang, 0],
          jitter: 0.04,
        });
        c += w;
      }
      for (const s of [-1, 1]) {
        if (rand() < 0.25) continue;
        const p = at(ux * (t + rand() * 0.3) + vx * s * 1.3, uy * (t + rand() * 0.3) + vy * s * 1.3);
        b.add(new THREE.DodecahedronGeometry(0.13 + rand() * 0.06), SLAB[3], { pos: [p.x, heightAt(p.x, p.z) + 0.04, p.z], rot: [rand(), rand(), rand()], scale: [1.2, 0.55, 1] });
      }
    }
  }

  // a trial's sign by the fire: two posts and a board painted with its number and name
  const NUMERALS = ['I', 'II', 'III', 'IV', 'V'];
  function trialSign(x, z, id, n) {
    const face = faceScreen(0, -1); // the board faces the viewer
    const ax = Math.cos(face);
    const az = -Math.sin(face); // along the board
    for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(0.12, 1.9, 0.12), 0x3a2e24, { pos: [x + ax * s * 0.7, 0.95, z + az * s * 0.7] });
    b.add(new THREE.BoxGeometry(1.7, 0.95, 0.08), 0x5a4532, { pos: [x, 1.55, z], rot: [0, face, 0] });
    b.add(new THREE.BoxGeometry(1.82, 0.08, 0.14), 0x3a2e24, { pos: [x, 2.05, z], rot: [0, face, 0] });
    const final = id === 'gate';
    const c = document.createElement('canvas');
    c.width = 340;
    c.height = 190;
    const g = c.getContext('2d');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = 'rgba(0,0,0,0.85)';
    g.shadowBlur = 4;
    g.fillStyle = '#e8c47c';
    g.font = '700 58px Cinzel, serif';
    g.fillText(final ? 'FINAL TRIAL' : `TRIAL ${NUMERALS[n]}`, 170, 72);
    g.fillStyle = '#d8c7a0';
    g.font = '600 30px Cinzel, serif';
    g.fillText(TRIALS[id].title.replace(/^The /, ''), 170, 138);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.89), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
    board.position.set(x + Math.sin(face) * 0.05, 1.55, z + Math.cos(face) * 0.05);
    board.rotation.y = face;
    scene.add(board);
    addCol([{ x: x + ax * 0.7, z: z + az * 0.7, r: 0.22 }, { x, z, r: 0.3 }, { x: x - ax * 0.7, z: z - az * 0.7, r: 0.22 }]);
    interactables.push({ id: `trialsign:${id}`, x, z, r: 2.0, y: 2.5, label: 'Read the trial sign', loc: id });
  }

  // Roads: trial signs, torches, veils
  for (const l of locations) {
    if (l.id === 'camp') continue;
    const [ex, ey] = l.road;
    const len = Math.hypot(ex, ey);
    const ux = ex / len;
    const uy = ey / len;
    // veil of mist where the road leaves the camp
    const vp = at(ux * (ROAD_END + 1.2), uy * (ROAD_END + 1.2));
    veil(scene, vp.x, vp.z, 5);
    // the paved last stretch of the road
    flagstones(ux, uy);
    // where the paving starts, beside the road: a painted sign naming its trial
    const n = ROUTE.indexOf(l.id);
    if (TRIALS[l.id] && n >= 0) {
      const tq = at(ux * PAVE - uy * 2.2, uy * PAVE + ux * 2.2);
      trialSign(tq.x, tq.z, l.id, n);
    }
    // a pair of torches where the road leaves the camp, so its end is easy to find
    for (const s of [-1, 1]) {
      const tq = at(ux * 16.0 - uy * s * 1.75, uy * 16.0 + ux * s * 1.75);
      addCol(P.torchPost(b, tq.x, tq.z));
      const tf = new Fire(scene, tq.x, tq.z, { size: 0.32, light: 0, embers: 8 });
      tf.group.position.y = 1.9;
      updaters.push((dt) => tf.update(dt));
    }
    const ep = at(ux * 16.0, uy * 16.0);
    const el = new THREE.PointLight(0xff8a3d, 9, 11, 1.6);
    el.position.set(ep.x, 2.2, ep.z);
    scene.add(el);
  }

  // ---------------- the route: what closes the roads that aren't open yet ----------------
  // The roads open one at a time, clockwise from the Forge (ROUTE in build.js). A sealed road is
  // swallowed by a wall of thick, slow-rolling mist that thins away once the road opens. The Gate
  // road has a heavy timber-and-iron gate instead, right behind the Guardian; it swings open.
  const BAR_T = 13.9; // how far along the road the seal stands
  const locById = Object.fromEntries(locations.map((l) => [l.id, l]));
  const the = (name) => name.replace(/^The /, 'the '); // mid-sentence
  const sealed = [];
  const wood = new THREE.MeshLambertMaterial({ color: 0x4a3626, flatShading: true });
  const woodD = new THREE.MeshLambertMaterial({ color: 0x35271c, flatShading: true });
  const iron = new THREE.MeshLambertMaterial({ color: 0x3b3a3e, flatShading: true });
  const stone = new THREE.MeshLambertMaterial({ color: 0x6b6862, flatShading: true });
  const fogTex = mistTexture(256, 13);
  for (const id of ROUTE) {
    const l = locById[id];
    if (!l?.road) continue;
    const [ex, ey] = l.road;
    const len = Math.hypot(ex, ey);
    const ux = ex / len;
    const uy = ey / len;
    const q = at(ux * BAR_T, uy * BAR_T);
    const g = new THREE.Group();
    g.position.set(q.x, heightAt(q.x, q.z) - 0.05, q.z);
    g.rotation.y = faceScreen(ux, uy); // local x runs across the road, local z along it (-z = away from camp)
    scene.add(g);
    const part = (geo, mat, x, y, z, parent = g) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      parent.add(m);
      return m;
    };
    const road = { id, ux, uy, g, closed: !roadOpen(id), k: roadOpen(id) ? 0 : 1 };

    if (id === 'gate') {
      // two squat stone pillars and a pair of timber leaves bound in iron
      for (const sx of [-1, 1]) {
        part(new THREE.BoxGeometry(0.55, 2.6, 0.55), stone, sx * 1.95, 1.3, 0);
        part(new THREE.BoxGeometry(0.7, 0.18, 0.7), stone, sx * 1.95, 2.67, 0);
        part(new THREE.ConeGeometry(0.22, 0.4, 4), stone, sx * 1.95, 2.95, 0).rotation.y = Math.PI / 4;
        // a low fence running off into the rocks either side
        for (let k = 0; k < 3; k++) part(new THREE.CylinderGeometry(0.07, 0.08, 1.3, 5), woodD, sx * (2.6 + k * 0.7), 0.65, 0.05);
        part(new THREE.BoxGeometry(2.2, 0.1, 0.08), wood, sx * 3.3, 1.0, 0.05);
        part(new THREE.BoxGeometry(2.2, 0.1, 0.08), wood, sx * 3.3, 0.5, 0.05);
      }
      road.leaves = [-1, 1].map((sx) => {
        const hinge = new THREE.Group();
        hinge.position.set(sx * 1.67, 0, 0);
        g.add(hinge);
        const w = 1.62; // each leaf
        const cx = -sx * w / 2;
        for (let k = 0; k < 5; k++) part(new THREE.BoxGeometry(0.26, 2.15 + (k === 4 ? 0.2 : 0), 0.1), k % 2 ? wood : woodD, cx + (-sx) * (-w / 2 + 0.16 + k * 0.32), 1.15, 0, hinge);
        for (const y of [0.45, 1.15, 1.85]) part(new THREE.BoxGeometry(w, 0.1, 0.14), iron, cx, y, 0.02, hinge);
        part(new THREE.BoxGeometry(0.08, 1.9, 0.14), iron, cx, 1.15, 0.03, hinge).rotation.z = sx * 0.62; // diagonal brace
        part(new THREE.TorusGeometry(0.1, 0.025, 4, 8), iron, -sx * (w - 0.15), 1.1, 0.12, hinge); // ring pull
        return { hinge, sx };
      });
      // a little mist pooling at the foot of the gate
      for (let k = 0; k < 4; k++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: fogTex, color: 0x9aa0b0, transparent: true, opacity: 0.25, depthWrite: false }));
        s.position.set(-1.8 + k * 1.2, 0.4, -0.6);
        s.scale.set(2.6, 1.2, 1);
        g.add(s);
      }
    } else {
      // a wall of thick mist: big fog sprites stacked across and through the road, each drifting
      road.puffs = [];
      for (let k = 0; k < 16; k++) {
        const mat = new THREE.SpriteMaterial({ map: fogTex, color: k % 3 ? 0x9298a8 : 0xb3b8c6, transparent: true, opacity: 0, depthWrite: false });
        const s = new THREE.Sprite(mat);
        const x = -2.6 + (k % 6) * 1.05 + (rand() - 0.5) * 0.5;
        const y = 0.6 + Math.floor(k / 6) * 0.9 + rand() * 0.4;
        const z = -0.4 - rand() * 2.4;
        const sc = 2.6 + rand() * 1.6;
        s.position.set(x, y, z);
        s.scale.set(sc, sc * 0.8, 1);
        s.renderOrder = 3;
        g.add(s);
        road.puffs.push({ s, x, y, z, o: 0.42 + rand() * 0.2, ph: rand() * 6.28 });
      }
      // a low blanket of fog on the ground leading into it
      const blanket = new THREE.Mesh(new THREE.PlaneGeometry(6, 5), new THREE.MeshBasicMaterial({ map: fogTex, color: 0xa0a6b4, transparent: true, opacity: 0, depthWrite: false }));
      blanket.rotation.x = -Math.PI / 2;
      blanket.position.set(0, 0.25, -1.2);
      blanket.renderOrder = 2;
      g.add(blanket);
      road.blanket = blanket;
    }
    sealed.push(road);

    // read the mist (the Gate road has the Guardian to ask instead)
    if (id !== 'gate') {
      const ip = at(ux * (BAR_T - 1.1), uy * (BAR_T - 1.1));
      road.it = {
        id: `talk:seal-${id}`,
        x: ip.x,
        z: ip.z,
        r: 1.7,
        y: 1.9,
        label: 'Look into the mist',
        talk: () => {
          const prev = ROUTE.slice(0, ROUTE.indexOf(id)).filter((r) => !trialPassed(r));
          const next = locById[prev[0]];
          return {
            name: 'A road lost in mist',
            title: l.name,
            lines: [
              `The mist here is thick as wool. Somewhere beyond it is the road to ${the(l.name)}, but every step in turns you back towards the fire.`,
              next ? `It will only lift once you have walked the road to ${the(next.name)}, to the ${next.dir}.` : 'It is already starting to thin.',
              'The roads of the kingdom open one at a time, starting at the Forge and going round like the hand of a clock.',
            ],
          };
        },
      };
      interactables.push(road.it);
    }
  }
  updaters.push((dt, t) => {
    for (const r of sealed) {
      r.closed = !roadOpen(r.id);
      // k eases from 1 (sealed) to 0 (open) so the mist thins and the gate swings slowly
      r.k += ((r.closed ? 1 : 0) - r.k) * Math.min(1, dt * 0.8);
      if (r.it) r.it.r = r.closed ? 1.7 : 0;
      if (r.leaves) {
        for (const { hinge, sx } of r.leaves) hinge.rotation.y = sx * (1 - r.k) * 1.45; // swing away from the camp
        continue;
      }
      r.g.visible = r.k > 0.01;
      if (!r.g.visible) continue;
      for (const p of r.puffs) {
        p.s.position.x = p.x + Math.sin(t * 0.25 + p.ph) * 0.45;
        p.s.position.y = p.y + Math.sin(t * 0.4 + p.ph * 2) * 0.12;
        p.s.material.rotation = Math.sin(t * 0.1 + p.ph) * 0.3;
        p.s.material.opacity = p.o * r.k * (0.85 + Math.sin(t * 0.6 + p.ph) * 0.15);
      }
      r.blanket.material.opacity = 0.35 * r.k;
      r.blanket.rotation.z = t * 0.02;
    }
  });

  // ---------------- the Guardian on the Gate road ----------------
  // He keeps the north road until the other four trials are behind you, then goes back to the
  // Eternal Gate (the same knight stands there, gate.js).
  {
    const l = locById.gate;
    const len = Math.hypot(l.road[0], l.road[1]);
    const ux = l.road[0] / len;
    const uy = l.road[1] / len;
    const q = at(ux * 12.6, uy * 12.6);
    const guard = makeGuardianKnight();
    guard.root.position.set(q.x, heightAt(q.x, q.z) - 0.05, q.z);
    guard.root.rotation.y = faceScreen(-ux, -uy); // facing the fire
    guard.root.scale.setScalar(1.25);
    scene.add(guard.root);
    const gCol = { x: q.x, z: q.z, r: 0.7 };
    addCol([gCol]);
    const ROAD_NAMES = { forge: 'the Ember Pass', hall: 'the Restless Cloister', dungeons: 'the Trapped Descent', academy: 'the Rune Archive' };
    const gIt = {
      id: 'talk:gateguard',
      x: q.x,
      z: q.z,
      r: 2.3,
      y: 3.3,
      label: 'Speak to the Guardian',
      bust: bustFor('guardian', guard),
      talk: () => {
        const left = ROUTE.slice(0, 4).filter((id) => !trialPassed(id));
        const next = locById[left[0]];
        return {
          name: 'The Guardian',
          title: 'Keeper of the Eternal Gate',
          lines:
            left.length === 4
              ? [
                  'Halt, traveller. This road ends at the Eternal Gate, and I keep it.',
                  'None pass until the four trials of the kingdom are behind them: Ember Pass, the Restless Cloister, the Trapped Descent and the Rune Archive.',
                  'Begin at the Forge, to the east, and go round as the sun does: the Hall, the Dungeons, then the Academy.',
                  'Come back when all four are done. I will be here.',
                ]
              : [
                  `You have passed ${4 - left.length} of the four trials. ${left.length === 1 ? 'One remains' : `${left.length} remain`}.`,
                  `Your next road is ${ROAD_NAMES[left[0]]}, on the way to ${the(next.name)}, to the ${next.dir}.`,
                  'Until all four are behind you, this road stays shut.',
                ],
        };
      },
    };
    interactables.push(gIt);
    let shown = null;
    updaters.push((dt, t) => {
      const here = !fourRoadsDone();
      if (here !== shown) {
        shown = here;
        guard.root.visible = here;
        gCol.r = here ? 0.7 : 0;
        gIt.r = here ? 2.3 : 0;
      }
      if (!here) return;
      guard.arms[0].rotation.x = -0.25; // hammer hand
      guard.arms[1].rotation.x = -0.5; // shield arm
      guard.torso.scale.y = 1 + Math.sin(t * 1.5) * 0.01;
      guard.head.rotation.y = Math.sin(t * 0.35) * 0.25;
    });
  }

  // ---------------- characters ----------------
  // Akhilesh and his cats at the fire, and life in the clearings between the roads
  buildCampLife({ scene, b, addCol, updaters, interactables, rand });

  // (Bramble the bear now sleeps by the cookpot: see buildBear in campLife.js)

  // ---------------- forest and scatter ----------------
  const fb = new Batch(23);
  const fr = rng(7);
  const onRoad = (x, z, pad) => {
    const { sx, sy } = toS(x, z);
    return roadDist(sx, sy) < pad;
  };
  let placed = 0;
  for (let tries = 0; placed < 210 && tries < 4000; tries++) {
    const a = fr() * Math.PI * 2;
    const r = 15.4 + Math.pow(fr(), 0.8) * 16;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (onRoad(x, z, 2.6 + (r > 16 ? 0.8 : 0))) continue;
    if (yardE(x, z) < 1.45) continue;
    if (inZone(x, z, 0.12)) continue; // no trees on the beach or out in the bay
    if (!free(x, z, 0.6)) continue;
    const y = heightAt(x, z) - 0.15;
    // trees between the camp and the camera stay low so they never hide the player
    const front = toS(x, z).sy;
    if (front < -11 && fr() < 0.45) continue;
    const s = (0.85 + fr() * 0.7) * (front < -11 ? 0.5 : front < -7 ? 0.75 : 1);
    const kind = fr();
    const make = kind < 0.62 ? P.pine : kind < 0.8 ? P.oak : P.deadTree;
    fb.yOff = y;
    const c = make(fb, x, z, s, fr);
    fb.yOff = 0;
    addCol(c);
    placed++;
  }
  // camp-edge clutter
  for (let i = 0; i < 120; i++) {
    const a = fr() * Math.PI * 2;
    const r = 4 + fr() * 11.5;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (onRoad(x, z, 1.8) || yardE(x, z) < 1.15 || inZone(x, z, 0.15)) continue;
    if (!free(x, z, 0.7)) continue;
    const k = fr();
    if (k < 0.35) P.grassTuft(fb, x, z, 1, fr);
    else if (k < 0.6) addCol(P.rock(fb, x, z, 0.5 + fr() * 0.7, fr));
    else if (r > 10.5) P.bush(fb, x, z, 0.8 + fr() * 0.6, fr);
    else P.grassTuft(fb, x, z, 0.8, fr);
  }
  for (let i = 0; i < 160; i++) {
    const a = fr() * Math.PI * 2;
    const r = 2.5 + fr() * 13;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (onRoad(x, z, 1.2) || yardE(x, z) < 0.9 || inZone(x, z, 0) || !free(x, z, 0.4)) continue;
    P.grassTuft(fb, x, z, 0.7 + fr() * 0.5, fr);
  }

  const propMat = flatMat();
  scene.add(b.build(propMat));
  scene.add(fb.build(propMat));

  // ---------------- distant landmarks ----------------
  const landmarkLights = buildLandmarks(scene, heightAt);
  updaters.push(...landmarkLights);

  // ---------------- atmosphere ----------------
  const ash = new Ash(scene, quality === 'high' ? 320 : 160);
  const mistSpots = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.2;
    const r = i % 2 ? 11 : 18;
    mistSpots.push({ x: Math.cos(a) * r, z: Math.sin(a) * r, s: 11 + (i % 3) * 3, o: i % 2 ? 0.12 : 0.22 });
  }
  const mist = new Mist(scene, mistSpots);
  updaters.push((dt) => mist.update(dt));

  // ---------------- walk test ----------------
  const PR = 0.35;
  function walkable(x, z) {
    const r = Math.hypot(x, z);
    if (r > CAMP_R && yardE(x, z) > 0.86) {
      const { sx, sy } = toS(x, z);
      if (!(roadDist(sx, sy) < PATH_W && r < ROAD_END)) return false;
    }
    if (waterDepth(x, z) > 0.18) return false; // no wading into the pool
    // a sealed road: nothing past its mist (or the Gate road's gate)
    if (r > 11) {
      const { sx, sy } = toS(x, z);
      for (const rd of sealed) {
        if (!rd.closed) continue;
        const along = sx * rd.ux + sy * rd.uy;
        if (along > BAR_T - 0.6 && Math.abs(sx * rd.uy - sy * rd.ux) < 2.4) return false;
      }
    }
    for (const c of colliders) {
      const dx = c.x - x;
      const dz = c.z - z;
      const rr = c.r + PR;
      if (dx * dx + dz * dz < rr * rr) return false;
    }
    return true;
  }

  // Roads that are open lead somewhere: walking into their mist changes area.
  const exits = [];
  const arrivals = {};
  for (const l of locations) {
    if (!l.open) continue;
    const [ex, ey] = l.road;
    const len = Math.hypot(ex, ey);
    const ux = ex / len;
    const uy = ey / len;
    const e = at(ux * 16.1, uy * 16.1);
    exits.push({ to: l.id, x: e.x, z: e.z, r: 1.3 });
    const a = at(ux * 13.4, uy * 13.4);
    arrivals[l.id] = { x: a.x, z: a.z, heading: faceScreen(-ux, -uy) };
  }

  const sp = at(0.5, -2.8);
  return {
    name: 'The Ashen Camp',
    updaters,
    interactables,
    walkable,
    targets,
    heightAt,
    roads,
    exits,
    arrivals,
    spawn: { x: sp.x, z: sp.z, heading: Math.atan2(-sp.x, -sp.z) },
    ambient: ash,
    clamp(t) {
      const r = Math.hypot(t.x, t.z);
      if (r > 10.5) t.multiplyScalar(10.5 / r);
    },
    tick(dt, t, player, target, motion) {
      life.player = player;
      moon.position.set(target.x - 14, 26, target.z + 6);
      moon.target.position.copy(target);
      if (motion) ash.update(dt, player.x, player.z);
    },
  };
}

// Silhouettes of the other five locations, seen through the trees and fog.
function buildLandmarks(scene, heightAt) {
  const b = new Batch(99);
  const glowMat = (c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
  const updaters = [];
  const stone = 0x3e3d44;
  const stoneD = 0x2c2b31;
  const roof = 0x2a2530;

  const base = (l) => {
    const p = S(...l.landmark);
    return { x: p.x, z: p.z, y: Math.max(0, heightAt(p.x, p.z) - 0.3) };
  };
  const byId = Object.fromEntries(locations.map((l) => [l.id, l]));

  // Academy of Knowledge: towers and a floating, glowing book
  {
    const { x, z, y } = base(byId.academy);
    b.add(new THREE.BoxGeometry(7, 4, 5), stone, { pos: [x, y + 2, z], rot: [0, Math.PI / 4, 0], grad: 0.4 });
    b.add(new THREE.CylinderGeometry(1.5, 1.8, 12, 8), stone, { pos: [x, y + 6, z], grad: 0.5 });
    b.add(new THREE.ConeGeometry(2.1, 4.5, 8), roof, { pos: [x, y + 14.2, z] });
    b.add(new THREE.CylinderGeometry(1, 1.2, 8, 8), stoneD, { pos: [x + 3, y + 4, z - 1], grad: 0.5 });
    b.add(new THREE.ConeGeometry(1.4, 3.2, 8), roof, { pos: [x + 3, y + 9.6, z - 1] });
    const book = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.2, 1), glowMat(0xf1dcae));
    book.position.set(x - 2.5, y + 9, z + 1.5);
    scene.add(book);
    for (let i = 0; i < 4; i++) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.6, 0.05), glowMat(0xd9a75a));
      const a = (i / 4) * Math.PI * 2;
      w.position.set(x + Math.cos(a) * 1.62, y + 7 + (i % 2) * 2.5, z + Math.sin(a) * 1.62);
      w.rotation.y = -a + Math.PI / 2;
      scene.add(w);
    }
    updaters.push((dt, t) => {
      book.position.y = y + 9 + Math.sin(t * 0.8) * 0.4;
      book.rotation.y = t * 0.3;
    });
  }

  // Forge of Creation: a squat workshop with a glowing chimney, set back in the eastern trees and
  // smaller than the others, so the treetops hide its walls and only the roof, the chimney's ember
  // and the glowing mouth show through (out in the open by the bay it read as a black box)
  {
    const { x, z, y } = base(byId.forge);
    const k0 = 0.62;
    b.add(new THREE.BoxGeometry(6 * k0, 3.2 * k0, 4.5 * k0), stone, { pos: [x, y + 1.6 * k0, z], rot: [0, Math.PI / 4, 0], grad: 0.4 });
    const r = new THREE.CylinderGeometry(3.4 * k0, 3.4 * k0, 6.4 * k0, 3).rotateX(-Math.PI / 2);
    b.add(r, roof, { pos: [x, y + 4.3 * k0, z], rot: [0, Math.PI / 4 + Math.PI / 2, 0], scale: [1, 0.55, 1] });
    b.add(new THREE.BoxGeometry(1.2 * k0, 7 * k0, 1.2 * k0), stoneD, { pos: [x + 1.6 * k0, y + 4.5 * k0, z + 1.6 * k0] });
    const ember = new THREE.Mesh(new THREE.BoxGeometry(1 * k0, 0.3 * k0, 1 * k0), glowMat(0xff7a2e));
    ember.position.set(x + 1.6 * k0, y + 8.1 * k0, z + 1.6 * k0);
    scene.add(ember);
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(1.4 * k0, 1.2 * k0, 0.1), glowMat(0xd76b35));
    const f = S(-1, -0.2);
    mouth.position.set(x + f.x * 2.6 * k0, y + 0.9 * k0, z + f.z * 2.6 * k0);
    mouth.rotation.y = Math.PI / 4;
    scene.add(mouth);
    updaters.push((dt, t) => {
      const k = 0.8 + Math.sin(t * 6) * 0.1 + Math.sin(t * 13) * 0.1;
      ember.material.color.setRGB(1 * k, 0.48 * k, 0.18 * k);
      mouth.material.color.setRGB(0.84 * k, 0.42 * k, 0.2 * k);
    });
  }

  // Forgotten Dungeons: a rocky outcrop around a dark doorway
  {
    const { x, z, y } = base(byId.dungeons);
    const rr = rng(5);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      b.add(new THREE.DodecahedronGeometry(2.2 + rr() * 1.6, 0), i % 2 ? stone : stoneD, {
        pos: [x + Math.cos(a) * 2.6, y + 1.5 + rr() * 2.5, z + Math.sin(a) * 2.6],
        rot: [rr() * 3, rr() * 3, rr() * 3],
        scale: [1, 1.3, 1],
      });
    }
    const door = S(0.9, -0.2);
    const dx = x + door.x * 3.4;
    const dz = z + door.z * 3.4;
    b.add(new THREE.BoxGeometry(0.6, 3.6, 0.6), stoneD, { pos: [dx + 1.1, y + 1.8, dz - 1.1] });
    b.add(new THREE.BoxGeometry(0.6, 3.6, 0.6), stoneD, { pos: [dx - 1.1, y + 1.8, dz + 1.1] });
    b.add(new THREE.BoxGeometry(3.6, 0.6, 0.7), stoneD, { pos: [dx, y + 3.7, dz], rot: [0, Math.PI / 4, 0] });
    const hole = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.2), glowMat(0x2f4a3c));
    hole.position.set(dx - door.x * 0.2, y + 1.6, dz - door.z * 0.2);
    hole.rotation.y = Math.atan2(door.x, door.z);
    scene.add(hole);
    updaters.push((dt, t) => {
      const k = 0.75 + Math.sin(t * 0.9) * 0.25;
      hole.material.color.setRGB(0.16 * k, 0.32 * k, 0.24 * k);
    });
  }

  // Hall of Echoes: columns under a heavy roof
  {
    const { x, z, y } = base(byId.hall);
    b.add(new THREE.BoxGeometry(8, 0.8, 6), stoneD, { pos: [x, y + 0.4, z], rot: [0, Math.PI / 4, 0] });
    for (let i = 0; i < 4; i++)
      for (const side of [-1, 1]) {
        const o = S(-3 + i * 2, side * 2.2);
        b.add(new THREE.CylinderGeometry(0.4, 0.45, 5, 8), stone, { pos: [x + o.x, y + 3.3, z + o.z], grad: 0.4 });
      }
    b.add(new THREE.BoxGeometry(8.6, 0.8, 6.4), stone, { pos: [x, y + 6.2, z], rot: [0, Math.PI / 4, 0] });
    const pr = new THREE.CylinderGeometry(3.6, 3.6, 8.6, 3).rotateX(-Math.PI / 2);
    b.add(pr, roof, { pos: [x, y + 7.6, z], rot: [0, Math.PI / 4 + Math.PI / 2, 0], scale: [1, 0.35, 1] });
  }

  // Eternal Gate: two towers and a great door with light through the seam
  {
    const { x, z, y } = base(byId.gate);
    const side = S(1, 0);
    for (const s of [-1, 1]) {
      const tx = x + side.x * s * 4.5;
      const tz = z + side.z * s * 4.5;
      b.add(new THREE.CylinderGeometry(1.8, 2.1, 14, 8), stone, { pos: [tx, y + 7, tz], grad: 0.5 });
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        b.add(new THREE.BoxGeometry(0.6, 0.8, 0.6), stoneD, { pos: [tx + Math.cos(a) * 1.7, y + 14.4, tz + Math.sin(a) * 1.7] });
      }
    }
    b.add(new THREE.BoxGeometry(7.4, 3, 1.6), stone, { pos: [x, y + 11, z], rot: [0, Math.PI / 4, 0] });
    b.add(new THREE.BoxGeometry(5.6, 9.5, 0.6), 0x2b231d, { pos: [x, y + 4.75, z], rot: [0, Math.PI / 4, 0] });
    const seam = new THREE.Mesh(new THREE.BoxGeometry(0.12, 9.2, 0.7), glowMat(0xe8c07a));
    seam.position.set(x, y + 4.7, z);
    seam.rotation.y = Math.PI / 4;
    scene.add(seam);
    updaters.push((dt, t) => {
      const k = 0.7 + Math.sin(t * 0.7) * 0.3;
      seam.material.color.setRGB(0.91 * k, 0.75 * k, 0.48 * k);
    });
  }

  const mesh = b.build(flatMat(), { cast: true, receive: true });
  scene.add(mesh);
  return updaters;
}


// ---------------- training yard pieces ----------------
// Both wobble when hit (Combat sets hitT and hitX/hitZ) and spring back.
const lam = (color) => new THREE.MeshLambertMaterial({ color, flatShading: true, emissive: 0x000000 });
function piece(group, geo, m, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  group.add(o);
  return o;
}

function wobble(pivot) {
  return (e) => {
    const k = e.hitT || 0;
    const sw = Math.sin(k * 26) * k * 0.55;
    // tip away from the blow, in the dummy's own frame
    const ry = e.obj.rotation.y;
    const lx = (e.hitX || 0) * Math.cos(ry) - (e.hitZ || 0) * Math.sin(ry);
    const lz = (e.hitX || 0) * Math.sin(ry) + (e.hitZ || 0) * Math.cos(ry);
    pivot.rotation.x = lz * sw;
    pivot.rotation.z = -lx * sw;
  };
}

function makeDummy() {
  const obj = new THREE.Group();
  const wood = lam(0x4a3626);
  const straw = lam(0xc9a45a);
  const sack = lam(0x9a8460);
  const rope = new THREE.MeshLambertMaterial({ color: 0x5a4028, flatShading: true });
  piece(obj, new THREE.CylinderGeometry(0.42, 0.5, 0.12, 8), wood, 0, 0.06, 0); // base
  const pivot = new THREE.Group();
  pivot.position.y = 0.1;
  obj.add(pivot);
  piece(pivot, new THREE.CylinderGeometry(0.06, 0.07, 1.9, 6), wood, 0, 0.95, 0); // post
  const body = piece(pivot, new THREE.CylinderGeometry(0.3, 0.27, 0.85, 8), straw, 0, 1.15, 0);
  body.scale.z = 0.8;
  for (const y of [0.85, 1.45]) piece(pivot, new THREE.CylinderGeometry(0.31, 0.31, 0.06, 8), rope, 0, y, 0).scale.z = 0.8;
  const arms = piece(pivot, new THREE.CylinderGeometry(0.07, 0.07, 1.3, 6), straw, 0, 1.45, 0);
  arms.rotation.z = Math.PI / 2;
  piece(pivot, new THREE.SphereGeometry(0.22, 8, 6), sack, 0, 1.8, 0);
  // a painted face so you know which way it looks
  const paint = new THREE.MeshBasicMaterial({ color: 0x2a1a12 });
  for (const s of [-1, 1]) piece(pivot, new THREE.BoxGeometry(0.05, 0.05, 0.02), paint, s * 0.08, 1.84, 0.2).castShadow = false;
  piece(pivot, new THREE.BoxGeometry(0.14, 0.03, 0.02), paint, 0, 1.72, 0.2).castShadow = false;
  // straw tufts sticking out
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const t = piece(pivot, new THREE.ConeGeometry(0.04, 0.22, 3), straw, Math.cos(a) * 0.62, 1.45 + (i % 2) * 0.04, Math.sin(a) * 0.05);
    t.rotation.z = Math.cos(a) > 0 ? -1.4 : 1.4;
  }
  return { obj, mats: [straw, sack], animate: wobble(pivot) };
}

function makeTargetBoard() {
  const obj = new THREE.Group();
  const wood = lam(0x4a3626);
  const pivot = new THREE.Group();
  pivot.position.y = 0.05;
  obj.add(pivot);
  // an A-frame stand
  for (const s of [-1, 1]) {
    const leg = piece(pivot, new THREE.BoxGeometry(0.09, 1.7, 0.09), wood, s * 0.45, 0.8, -0.12);
    leg.rotation.z = s * 0.18;
  }
  const back = piece(pivot, new THREE.BoxGeometry(0.08, 1.5, 0.08), wood, 0, 0.7, -0.45);
  back.rotation.x = -0.4;
  // the boss: straw ring, then painted rings out to the gold
  const face = new THREE.Group();
  face.position.set(0, 1.25, 0);
  face.rotation.x = -0.12;
  pivot.add(face);
  const rings = [
    [0.62, 0xc9a45a, 0.16],
    [0.55, 0xece2cc, 0.17],
    [0.44, 0x2a2a34, 0.175],
    [0.33, 0x3a6ab0, 0.18],
    [0.23, 0xc0392b, 0.185],
    [0.12, 0xf0c040, 0.19],
  ];
  const mats = [];
  rings.forEach(([r, c, d], i) => {
    const m = lam(c);
    mats.push(m);
    const disc = piece(face, new THREE.CylinderGeometry(r, r, i ? 0.02 : 0.16, 20), m, 0, 0, i ? d - 0.08 : 0);
    disc.rotation.x = Math.PI / 2;
  });
  return { obj, mats, animate: wobble(pivot) };
}

// ---------------- Anky the ankylosaurus ----------------
// Original low-poly model: a broad armoured body, rows of plates and side spikes, a small
// head, four stubby legs and a tail ending in a bony club. Built along +x (head forward).
// He sleeps curled up by the fire, with Zzz drifting up, and wakes when the player comes
// near: he stands, opens his eyes and turns his head to watch them. Once they leave, he
// settles back down.
let ankyTurn = 0;
const ANKY_LINES = [
  'Anky the ankylosaurus blinks awake, yawns an enormous yawn, and decides you’re a friend.',
  'Armour from nose to tail and a club on the end of it. Nothing in the training yard is brave enough to spar with Anky.',
  'Akhilesh’s favourite dinosaur. He doesn’t do much. He doesn’t need to.',
  'Anky swings his tail, very slowly, at a fly. The fly is fine. The fence post is not.',
  'He likes the warmth of the bonfire. Most nights he falls asleep facing it.',
];
function ankyLines() {
  const line = ANKY_LINES[ankyTurn % ANKY_LINES.length];
  ankyTurn++;
  return [line];
}
