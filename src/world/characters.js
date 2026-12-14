// Every character in the kingdom, in one place.
//
//   1. LOOKS   colours of the hooded people (you, Akhilesh, the keepers, the ghosts, the knights)
//   2. BUSTS   how each one is framed in the dialogue portrait
//   3. Models  the 3D builders: the Wanderer (you), the hooded adventurer (every hooded NPC), Sir Wade,
//              Monsieur LeBeau, Anky, Nibbles, Tank, the spider guardian and the cats
//
// Where they stand, what they say and how they move around the world stays with each place
// (camp.js, campLife.js, academy.js, forge.js, gate.js, hall.js); those files build them from here.
// The front of every model is +Z, except Anky, whose head points to +X.
import * as THREE from 'three';
import { PAL } from './geo.js';
import { textSprite } from './effects.js';

// ============================================================================================
// 1. LOOKS: colours for buildAdventurer. Change a value here and the character changes everywhere.
// ============================================================================================
export const LOOKS = {
  // the playable character, "The Wanderer": a hooded knight (buildWanderer), so different keys:
  //   steel: armour plates   steelDark: shaded plates and joints   trim: the brass edging and studs
  //   cloth: hood, cloak, scarf and tabard   clothDark: their inside   leather: belts and pouches
  //   under: the padding between plates   eyes: the glow behind the visor
  wanderer: { steel: 0xa8a59c, steelDark: 0x6e6c68, trim: 0x3e4249, cloth: 0x2c4485, clothDark: 0x131d3d, leather: 0x5a4230, under: 0x1f2026, eyes: 0xa8ecff }, // aged-silver plate, dark-steel details, a midnight-blue hood and cape
  // Autumn, the masked wanderer by the fire (buildAutumn): coat and hood, their inside, two patch
  // colours, tunic, scarf, trousers, leather, boots, skin, the mask and its shading, the buckles
  autumn: { cloth: 0x515056, clothDark: 0x27262a, patch: 0x6a5a4a, patch2: 0x3c3b40, tunic: 0x64636a, scarf: 0x2f2e33, trousers: 0x2a292d, leather: 0x6e4c34, leatherDark: 0x4a3324, boots: 0x5a4332, skin: 0xd1a27f, mask: 0xddd6bf, maskShade: 0xb3ab94, metal: 0x9a9890 },
  // Akhilesh, at the very end (buildAkhilesh): blackened plate, bronze trim, mail, the deep-red hood,
  // cloak and tabard, the crown, the mask, and the colours of his two eyes and spirits
  akhilesh: { steel: 0x3a3a40, steelDark: 0x26262b, trim: 0x9a7a4a, mail: 0x2e2e33, cloth: 0x5c1c20, clothDark: 0x2a0c0e, leather: 0x4a3222, crown: 0x8c8c94, mask: 0xddd6bf, maskShade: 0xb3ab94, fire: 0xff8a2a, ice: 0x7fd8ff },
  // the three keepers have their own models (makeArchivist, makeSmith, makeGuardianKnight), so their own keys
  archivist: { robe: 0x2c3247, robeDark: 0x1e2232, mantle: 0x4e4234, trim: 0x6a5640, panel: 0x433440, rune: 0x8a7458, skin: 0xc49a80, beard: 0x9d9a94, eyes: 0xa8e4ff, leather: 0x5e3e26, iron: 0x6a6c72, paper: 0xd8cba4, book: 0x6a3e26, boots: 0x3e2c20 },
  smith: { skin: 0xd59f80, hair: 0x3e2c22, shirt: 0x55555a, apron: 0x6b4630, patch: 0x7f5b3e, leather: 0x4a3224, trousers: 0x2c2828, boots: 0x33261e, iron: 0x5c5e64, wood: 0x7a5434 },
  guardian: { steel: 0x80838b, steelDark: 0x4f5159, trim: 0xa8844a, mail: 0x3c3d42, cloth: 0x6e2428, leather: 0x6b4a30, wood: 0x5c4634, grip: 0x5a2a26, eyes: 0xffb347 },
  sirWade: { cloak: 0x8e2a24, trim: 0xd8a84a, leather: 0x2e2a2c, boots: 0x1e1b1c, pack: false, lantern: true },
  leBeau: { cloak: 0x7a4a2c, trim: 0x5a3420, leather: 0x2e2c34, boots: 0x24222a, pack: false, lantern: true },
  // the Hall's echoes: the body turns see-through in hall.js; NDA shadows get the violet eyes
  ghost: { pack: false, lantern: false, eyes: 0xffffff },
  ghostDark: { pack: false, lantern: false, eyes: 0xb070ff },
};

// ============================================================================================
// 2. BUSTS: the dialogue portrait (src/ui/bust.js draws it). Per character:
//   frame  share of the figure in view, from the top down (0.5 head and shoulders, 1 everything)
//   turn   camera angle round the character in radians (0 straight on, -0.5 three-quarter)
//   focus  [x, y, z] nudge of the aim point, in the model's own units
//   front  the model's forward axis (default [0, 0, 1])
//   on     'head' (a part name): frame that part instead; then size = world units in view and
//          drop = how far the shot moves down (a bigger number lifts the character in the frame)
//   face   'head': point the camera where that part is looking (a head that turns to you)
//   fit    true: back off until the whole outline fits across (long or wide creatures)
// ============================================================================================
export const BUSTS = {
  autumn: { face: 'head' },
  akhilesh: { face: 'head' },
  archivist: {},
  smith: {},
  guardian: { frame: 0.6 },
  echo: {},
  sirWade: {},
  leBeau: {},
  anky: { front: [1, 0, 0], on: 'head', face: 'head', size: 1.45, drop: -0.04, turn: -0.4 },
  nibbles: { frame: 1, fit: true },
  tank: { frame: 0.85 },
  spiderBot: { frame: 1 },
  blackCat: { frame: 1, focus: [0, 0, 0.15] },
  greyCat: { frame: 1, fit: true },
};

// bustFor('anky', anky): the portrait settings for a model. `model` is the Object3D itself or
// what a builder returns ({ root | obj | g, head, ... }); part names in BUSTS are looked up on it.
export function bustFor(key, model) {
  const obj = model?.isObject3D ? model : model?.root || model?.obj || model?.g;
  const spec = { ...BUSTS[key], obj };
  for (const k of ['on', 'face']) if (typeof spec[k] === 'string') spec[k] = model?.[spec[k]];
  return spec;
}

// ============================================================================================
// 3. MODELS
// ============================================================================================
const TAU = Math.PI * 2;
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
// a unit cylinder for a limb drawn between two points (aimed and stretched each frame in campLife.js)
function limb(parent, r1, r2, m) {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, 1, 5).translate(0, 0.5, 0), m);
  o.castShadow = true;
  parent.add(o);
  return o;
}

// ---------------- the hooded adventurer: the Wanderer (you) and every hooded NPC ----------------
const mat = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });

function mesh(geo, m, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = true;
  o.receiveShadow = true;
  return o;
}

// Front of the model is +Z.
export function buildAdventurer({
  cloak = 0x423f52,
  trim = PAL.gold,
  leather = 0x4a3a2c,
  boots = 0x231d19,
  pack = true,
  lantern = true,
  eyes = 0xffc070,
} = {}) {
  const root = new THREE.Group();
  const body = new THREE.Group(); // bobs and leans
  root.add(body);
  const M = {
    cloak: mat(cloak, { side: THREE.DoubleSide }),
    trim: mat(trim),
    leather: mat(leather),
    boots: mat(boots),
    dark: mat(0x0b0a0d),
    metal: mat(0x2c2a2a),
    pack: mat(0x5a4330),
  };

  // legs: pivot at the hip
  const legs = [-1, 1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.12, 0.8, 0);
    pivot.add(mesh(new THREE.BoxGeometry(0.17, 0.5, 0.19), M.leather, 0, -0.25, 0));
    pivot.add(mesh(new THREE.BoxGeometry(0.19, 0.34, 0.24), M.boots, 0, -0.63, 0.02));
    body.add(pivot);
    return pivot;
  });

  const torso = new THREE.Group();
  torso.position.y = 0.8;
  body.add(torso);
  torso.add(mesh(new THREE.CylinderGeometry(0.23, 0.28, 0.62, 7), M.leather, 0, 0.32, 0));
  torso.add(mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.07, 7), M.boots, 0, 0.06, 0)); // belt
  torso.add(mesh(new THREE.BoxGeometry(0.08, 0.07, 0.04), M.trim, 0, 0.06, 0.28)); // buckle

  // cloak: an open cone around the body, open at the front
  const cloakGeo = new THREE.CylinderGeometry(0.3, 0.6, 1.08, 10, 1, true, Math.PI * 0.18, Math.PI * 1.64);
  const cloakMesh = mesh(cloakGeo, M.cloak, 0, 0.18, 0);
  torso.add(cloakMesh);
  const hem = mesh(new THREE.TorusGeometry(0.6, 0.025, 4, 20, Math.PI * 1.64), M.trim, 0, -0.35, 0);
  hem.rotation.x = Math.PI / 2;
  hem.rotation.z = Math.PI / 2 + Math.PI * 0.18;
  torso.add(hem);
  // mantle over the shoulders
  torso.add(mesh(new THREE.CylinderGeometry(0.2, 0.42, 0.28, 10), M.cloak, 0, 0.62, 0));
  torso.add(mesh(new THREE.SphereGeometry(0.05, 6, 4), M.trim, 0.13, 0.66, 0.25)); // clasp

  // head: hood with a shadowed face and two faint eyes
  const head = new THREE.Group();
  head.position.y = 0.86;
  torso.add(head);
  const hood = mesh(new THREE.SphereGeometry(0.25, 9, 7), M.cloak, 0, 0, -0.02);
  hood.scale.set(1, 1.12, 1.08);
  head.add(hood);
  const tip = mesh(new THREE.ConeGeometry(0.12, 0.3, 6), M.cloak, 0, 0.12, -0.2);
  tip.rotation.x = -1.1;
  head.add(tip);
  const face = mesh(new THREE.SphereGeometry(0.17, 8, 6), M.dark, 0, -0.03, 0.1);
  face.scale.set(1, 1.05, 0.7);
  head.add(face);
  const eyeMat = new THREE.MeshBasicMaterial({ color: eyes, toneMapped: false });
  [-1, 1].forEach((s) => head.add(new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.02, 0.01), eyeMat).translateX(s * 0.06).translateY(-0.01).translateZ(0.215)));

  // arms: pivot at the shoulder
  const arms = [-1, 1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.33, 0.58, 0);
    pivot.add(mesh(new THREE.BoxGeometry(0.13, 0.5, 0.14), M.cloak, 0, -0.24, 0));
    pivot.add(mesh(new THREE.BoxGeometry(0.11, 0.12, 0.12), M.leather, 0, -0.53, 0));
    torso.add(pivot);
    return pivot;
  });

  if (pack) {
    torso.add(mesh(new THREE.BoxGeometry(0.38, 0.44, 0.2), M.pack, 0, 0.36, -0.3));
    const roll = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.46, 7), mat(0x6e3439), 0, 0.64, -0.3);
    roll.rotation.z = Math.PI / 2;
    torso.add(roll);
  }

  let light = null;
  let core = null;
  if (lantern) {
    const lan = new THREE.Group();
    lan.position.set(0, -0.62, 0.05);
    arms[1].add(lan);
    lan.add(mesh(new THREE.BoxGeometry(0.02, 0.1, 0.02), M.metal, 0, 0.0, 0));
    lan.add(mesh(new THREE.BoxGeometry(0.16, 0.03, 0.16), M.metal, 0, -0.06, 0));
    lan.add(mesh(new THREE.BoxGeometry(0.16, 0.03, 0.16), M.metal, 0, -0.26, 0));
    core = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.17, 0.11), new THREE.MeshBasicMaterial({ color: 0xffc977, toneMapped: false }));
    core.position.y = -0.16;
    lan.add(core);
    light = new THREE.PointLight(0xffb060, 9, 10, 1.4);
    light.position.y = -0.16;
    lan.add(light);
  }

  return { root, body, torso, head, legs, arms, cloak: cloakMesh, light, core };
}

// ---------------- the Wanderer: the playable character ----------------
// A knight in worn steel plate with brass edging, a great helm with two cold blue eyes behind the
// visor, a tattered crimson hood, scarf, cloak and tabard, and a leather belt with pouches.
// Same skeleton as buildAdventurer (legs pivot at the hip, arms at the shoulder, hands at -0.56,
// head on the torso), so every walk, strike, weapon and accessory in player.js fits it unchanged.
// A small lantern hangs at the left hip: the kingdom is dark and it keeps you easy to see.

// ragged hem: push the bottom ring of a cylinder's vertices up and down by a fixed pseudo-random amount
function tatter(geo, amount, seed = 1) {
  const pos = geo.attributes.position;
  let minY = Infinity;
  for (let i = 0; i < pos.count; i++) minY = Math.min(minY, pos.getY(i));
  for (let i = 0; i < pos.count; i++) {
    if (Math.abs(pos.getY(i) - minY) > 1e-4) continue;
    const a = Math.atan2(pos.getZ(i), pos.getX(i));
    const k = Math.round(a * 40) + seed * 13;
    const r = Math.abs(Math.sin(k * 12.9898 + seed * 78.233) * 43758.5453) % 1; // the same tear on both copies of a seam
    pos.setY(i, minY + r * amount);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export function buildHoodedKnight(look = LOOKS.wanderer) {
  const L = { ...LOOKS.wanderer, ...look };
  const root = new THREE.Group();
  const body = new THREE.Group(); // bobs and leans
  root.add(body);
  const M = {
    steel: mat(L.steel),
    steelDark: mat(L.steelDark),
    trim: mat(L.trim),
    cloth: mat(L.cloth, { side: THREE.DoubleSide }),
    clothDark: mat(L.clothDark, { side: THREE.DoubleSide }),
    leather: mat(L.leather),
    under: mat(L.under),
    void: mat(0x07070a),
  };
  const add = (parent, geo, m, x = 0, y = 0, z = 0) => {
    const o = mesh(geo, m, x, y, z);
    parent.add(o);
    return o;
  };
  // a hexagonal brass stud facing outward along `dir`
  const stud = (parent, x, y, z, r = 0.05, dir = [0, 0, 1]) => {
    const o = add(parent, new THREE.CylinderGeometry(r, r, 0.03, 6), M.trim, x, y, z);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir).normalize());
    add(o, new THREE.ConeGeometry(r * 0.55, 0.035, 6), M.steel, 0, 0.03, 0);
    return o;
  };

  // ---- legs: pivot at the hip; padded thigh, knee cop with a side fin, greave, sabaton ----
  const legs = [-1, 1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.12, 0.8, 0);
    body.add(pivot);
    add(pivot, new THREE.BoxGeometry(0.18, 0.34, 0.2), M.under, 0, -0.17, 0); // thigh
    add(pivot, new THREE.BoxGeometry(0.19, 0.12, 0.17), M.steelDark, 0, -0.1, 0.03); // cuisse
    const knee = add(pivot, new THREE.SphereGeometry(0.1, 6, 4), M.steel, 0, -0.38, 0.06);
    knee.scale.set(1, 0.95, 0.8);
    const fin = add(pivot, new THREE.ConeGeometry(0.04, 0.12, 3), M.steel, s * 0.1, -0.38, 0.03);
    fin.rotation.z = -s * Math.PI / 2;
    add(pivot, new THREE.CylinderGeometry(0.1, 0.085, 0.3, 6), M.steel, 0, -0.58, 0.01); // greave
    add(pivot, new THREE.BoxGeometry(0.2, 0.03, 0.19), M.leather, 0, -0.5, 0.01); // strap
    add(pivot, new THREE.BoxGeometry(0.2, 0.11, 0.25), M.steelDark, 0, -0.75, 0.03); // sabaton
    const toe = add(pivot, new THREE.ConeGeometry(0.1, 0.12, 4), M.steel, 0, -0.76, 0.18);
    toe.rotation.set(Math.PI / 2, Math.PI / 4, 0);
    toe.scale.set(1, 1, 0.55);
    return pivot;
  });

  // ---- torso ----
  const torso = new THREE.Group();
  torso.position.y = 0.8;
  body.add(torso);
  add(torso, new THREE.CylinderGeometry(0.2, 0.22, 0.6, 7), M.under, 0, 0.32, 0); // padding underneath
  const chest = add(torso, new THREE.CylinderGeometry(0.29, 0.25, 0.5, 8), M.steel, 0, 0.41, 0.01); // breastplate
  chest.scale.z = 0.86;
  const keel = add(torso, new THREE.OctahedronGeometry(0.14, 0), M.steel, 0, 0.36, 0.19); // the ridge down the middle
  keel.scale.set(0.85, 1.3, 0.4);
  // brass edging: the arch across the chest and the lower rim
  const arch = add(torso, new THREE.TorusGeometry(0.22, 0.017, 3, 12, Math.PI), M.trim, 0, 0.6, 0.2);
  arch.rotation.z = Math.PI; // dips in the middle, from shoulder to shoulder
  arch.scale.set(1.05, 0.6, 1);
  add(torso, new THREE.CylinderGeometry(0.255, 0.255, 0.03, 8), M.trim, 0, 0.17, 0.0).scale.z = 0.88;
  add(torso, new THREE.CylinderGeometry(0.21, 0.29, 0.03, 8), M.trim, 0, 0.655, 0.0).scale.z = 0.86;
  // belts, buckle and pouches
  add(torso, new THREE.CylinderGeometry(0.28, 0.28, 0.07, 8), M.leather, 0, 0.12, 0).scale.z = 0.9;
  const sash = add(torso, new THREE.CylinderGeometry(0.285, 0.285, 0.05, 8), M.leather, 0, 0.07, 0);
  sash.rotation.z = 0.16;
  sash.scale.z = 0.9;
  add(torso, new THREE.BoxGeometry(0.09, 0.08, 0.03), M.steel, 0.03, 0.12, 0.26); // buckle
  add(torso, new THREE.BoxGeometry(0.035, 0.18, 0.02), M.leather, 0.05, 0.0, 0.26); // the belt's loose end
  for (const s of [-1, 1]) {
    const pouch = add(torso, new THREE.BoxGeometry(0.11, 0.12, 0.08), M.leather, s * 0.2, 0.07, 0.19);
    pouch.rotation.y = s * 0.5;
    add(pouch, new THREE.BoxGeometry(0.115, 0.04, 0.085), mat(0x5a3b24), 0, 0.05, 0.005); // flap
  }
  // tassets: steel plates over the hips, brass-edged
  for (const [x, ry, w] of [[-0.17, 0.45, 0.15], [0, 0, 0.13], [0.17, -0.45, 0.15]]) {
    const plate = add(torso, new THREE.BoxGeometry(w, 0.2, 0.03), M.steel, x, -0.04, 0.24 - Math.abs(x) * 0.25);
    plate.rotation.set(-0.12, ry, 0);
    add(plate, new THREE.BoxGeometry(w + 0.01, 0.025, 0.035), M.trim, 0, -0.1, 0);
    stud(plate, 0, 0.05, 0.02, 0.018);
  }
  // crimson tabard, front and back, ragged at the bottom
  for (const front of [true, false]) {
    const len = front ? 0.46 : 0.34;
    const tab = add(torso, tatter(new THREE.CylinderGeometry(0.17, 0.21, len, 8, 1, true, front ? -Math.PI * 0.36 : Math.PI * 0.7, Math.PI * (front ? 0.72 : 0.6)), 0.1, front ? 3 : 5), M.cloth, 0, 0.02 - len / 2, 0);
    tab.scale.z = 1.3;
  }

  // ---- the cloak: from the shoulders round the back, falling to the calves, torn along the hem ----
  const cloakGeo = tatter(new THREE.CylinderGeometry(0.31, 0.56, 1.18, 14, 3, true, Math.PI * 0.3, Math.PI * 1.4), 0.3, 2);
  const cloakMesh = mesh(cloakGeo, M.cloth, 0, 0.12, -0.02);
  torso.add(cloakMesh);
  const lining = mesh(new THREE.CylinderGeometry(0.29, 0.52, 1.0, 14, 1, true, Math.PI * 0.35, Math.PI * 1.3), M.clothDark, 0, 0.2, -0.03);
  cloakMesh.add(lining);
  lining.position.set(0, 0.08, -0.01);
  // scarf wound round the neck, its end hanging over the chest
  add(torso, new THREE.CylinderGeometry(0.18, 0.3, 0.2, 10), M.cloth, 0, 0.66, 0);
  const drape = add(torso, tatter(new THREE.CylinderGeometry(0.25, 0.31, 0.2, 6, 1, true, -Math.PI * 0.3, Math.PI * 0.45), 0.08, 7), M.cloth, -0.03, 0.55, 0.0);
  drape.rotation.x = -0.08;
  drape.scale.z = 0.92;

  // ---- head: great helm under a pointed crimson hood ----
  const head = new THREE.Group();
  head.position.y = 0.86;
  torso.add(head);
  add(head, new THREE.CylinderGeometry(0.155, 0.16, 0.28, 8), M.steelDark, 0, -0.02, 0.01); // helm body
  const crown = add(head, new THREE.SphereGeometry(0.155, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), M.steelDark, 0, 0.12, 0.01);
  crown.scale.y = 0.6;
  // faceplate: two angled halves meeting at a ridge, the eye slit across them
  for (const s of [-1, 1]) {
    const half = add(head, new THREE.BoxGeometry(0.13, 0.27, 0.05), M.steel, s * 0.055, -0.02, 0.15);
    half.rotation.y = s * 0.42;
  }
  add(head, new THREE.BoxGeometry(0.025, 0.28, 0.04), M.steel, 0, -0.02, 0.18); // ridge
  add(head, new THREE.BoxGeometry(0.24, 0.035, 0.04), M.void, 0, 0.045, 0.165); // eye slit
  const eyeMat = new THREE.MeshBasicMaterial({ color: L.eyes, toneMapped: false });
  for (const s of [-1, 1]) {
    const eye = add(head, new THREE.BoxGeometry(0.05, 0.016, 0.01), eyeMat, s * 0.06, 0.045, 0.19);
    eye.rotation.z = s * 0.18; // a little slanted: they look stern
    eye.castShadow = false;
    // breathing vents below the slit
    for (let k = 0; k < 3; k++) add(head, new THREE.BoxGeometry(0.012, 0.08, 0.02), M.void, s * (0.03 + k * 0.025), -0.07, 0.175 - k * 0.01);
  }
  // the hood: open at the front, framing the helm, rising to a point
  const hood = add(head, new THREE.SphereGeometry(0.24, 10, 8, Math.PI * 0.8, Math.PI * 1.4), M.cloth, 0, 0.01, -0.01);
  hood.scale.set(1, 1.15, 1.08);
  add(head, new THREE.SphereGeometry(0.225, 10, 8, Math.PI * 0.8, Math.PI * 1.4), M.clothDark, 0, 0.01, -0.01).scale.set(0.97, 1.12, 1.05);
  const peak = add(head, new THREE.ConeGeometry(0.12, 0.2, 6), M.cloth, 0, 0.24, -0.07);
  peak.rotation.x = -0.6;

  // ---- arms: pivot at the shoulder; pauldron with a brass stud, elbow cop, vambrace, gauntlet ----
  const arms = [-1, 1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.33, 0.58, 0);
    torso.add(pivot);
    add(pivot, new THREE.BoxGeometry(0.12, 0.3, 0.13), M.under, 0, -0.16, 0); // padding
    // pauldron: a dome over the shoulder with two plates fanning down the upper arm
    const pad = add(pivot, new THREE.SphereGeometry(0.16, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.62), M.steel, s * 0.02, -0.02, 0);
    pad.scale.set(1.05, 1.0, 1.0);
    pad.rotation.z = -s * 0.25;
    add(pad, new THREE.TorusGeometry(0.148, 0.013, 3, 14), M.trim, 0, 0.055, 0).rotation.x = Math.PI / 2;
    for (let k = 0; k < 2; k++) {
      const lame = add(pivot, new THREE.CylinderGeometry(0.105 - k * 0.012, 0.11 - k * 0.012, 0.06, 8), k ? M.steel : M.steelDark, s * 0.01, -0.13 - k * 0.065, 0);
      lame.rotation.z = -s * 0.12;
    }
    stud(pivot, s * 0.06, 0.07, 0.1, 0.045, [s * 0.45, 0.7, 0.8]);
    add(pivot, new THREE.SphereGeometry(0.075, 6, 4), M.steel, 0, -0.3, 0); // elbow
    add(pivot, new THREE.CylinderGeometry(0.075, 0.068, 0.18, 6), M.steel, 0, -0.42, 0); // vambrace
    for (const y of [-0.33, -0.51]) add(pivot, new THREE.CylinderGeometry(0.08, 0.08, 0.025, 6), M.trim, 0, y, 0);
    add(pivot, new THREE.BoxGeometry(0.12, 0.1, 0.13), M.steelDark, 0, -0.56, 0.01); // gauntlet
    add(pivot, new THREE.BoxGeometry(0.1, 0.06, 0.05), M.steel, 0, -0.62, 0.05); // fingers
    return pivot;
  });

  // ---- a small lantern hung at the left hip ----
  const lan = new THREE.Group();
  lan.position.set(-0.3, 0.04, 0.02);
  lan.rotation.z = 0.08;
  torso.add(lan);
  add(lan, new THREE.BoxGeometry(0.015, 0.08, 0.015), M.steelDark, 0, 0, 0);
  add(lan, new THREE.BoxGeometry(0.11, 0.02, 0.11), M.steelDark, 0, -0.05, 0);
  add(lan, new THREE.BoxGeometry(0.11, 0.02, 0.11), M.steelDark, 0, -0.19, 0);
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.12, 0.075), new THREE.MeshBasicMaterial({ color: 0xffc977, toneMapped: false }));
  core.position.y = -0.12;
  lan.add(core);
  const light = new THREE.PointLight(0xffb060, 9, 10, 1.4);
  light.position.set(0.05, -0.12, 0.1);
  lan.add(light);

  return { root, body, torso, head, legs, arms, cloak: cloakMesh, light, core };
}

// ---------------- the Wanderer: the playable character ----------------
// An original dark knight: chunky charcoal plate with crimson trim, a vented great helm with
// glowing red eyes and backswept horns, big spiked pauldrons, spiked bracers, a ragged crimson
// cape, and a chibi-heavy head. A sword on the back and a lantern at the hip.
// Same skeleton as buildAdventurer, so every walk, strike and held weapon in player.js fits it.
export function buildWanderer() {
  const r = buildAdventurer({ cloak: 0x4e3020, trim: 0xb02a2e, leather: 0x1c1b1f, boots: 0x141317, pack: false, lantern: true });
  r.head.children.forEach((c) => (c.visible = false));
  // hide the rig's cloak, hem, mantle and clasp: the new cape below replaces them
  r.torso.children.forEach((c) => {
    const t = c.geometry && c.geometry.type;
    const g = c.geometry && c.geometry.parameters;
    if (t === 'TorusGeometry' || t === 'SphereGeometry' || (g && (g.openEnded || g.radiusBottom === 0.42))) c.visible = false;
  });

  const blk = lam(0xb4b8c0, { emissive: 0x15171a });  // main armor: silver
  const blkLt = lam(0xdde1e7, { emissive: 0x1a1c1f }); // brighter plates / grille bars: polished silver
  const blkDk = lam(0x3a3d44);                        // recesses: gunmetal
  const red = lam(0xa3262a, { emissive: 0x1a0505 });  // trim and cape
  const glow = basic(0xff2a1c);                       // eyes
  const pauld = lam(0xb4b8c0, { emissive: 0x15171a }); // shoulder pads: silver

  r.torso.scale.set(1.16, 1, 1.12);

  // ---- chest: faceted black breastplate, ribbed abdomen, crimson trim and emblem ----
  const chest = part(r.torso, new THREE.CylinderGeometry(0.32, 0.27, 0.42, 6), blk, 0, 0.5, 0.02);
  chest.rotation.y = Math.PI / 6;
  part(r.torso, new THREE.CylinderGeometry(0.28, 0.28, 0.035, 6), red, 0, 0.3, 0.02).rotation.y = Math.PI / 6; // chest hem trim
  // emblem: a crimson diamond with a dark core (original design, not a creature)
  const emb = part(r.torso, new THREE.BoxGeometry(0.17, 0.17, 0.04), red, 0, 0.52, 0.29);
  emb.rotation.z = Math.PI / 4;
  part(r.torso, new THREE.BoxGeometry(0.08, 0.08, 0.05), blkDk, 0, 0.52, 0.3).rotation.z = Math.PI / 4;
  // stacked ab plates
  [0.4, 0.33, 0.26].forEach((y, i) => part(r.torso, new THREE.BoxGeometry(0.28 - i * 0.02, 0.055, 0.07), blkLt, 0, y, 0.26 - i * 0.005));
  // waist, belt, buckle
  part(r.torso, new THREE.CylinderGeometry(0.27, 0.28, 0.14, 6), blk, 0, 0.17, 0).rotation.y = Math.PI / 6;
  part(r.torso, new THREE.CylinderGeometry(0.31, 0.31, 0.07, 7), red, 0, 0.07, 0);
  const buckle = part(r.torso, new THREE.BoxGeometry(0.11, 0.11, 0.05), blkLt, 0, 0.07, 0.31);
  buckle.rotation.z = Math.PI / 4;
  part(r.torso, new THREE.BoxGeometry(0.05, 0.05, 0.06), red, 0, 0.07, 0.32).rotation.z = Math.PI / 4;
  // front tasset: black plate with a row of crimson shards
  part(r.torso, new THREE.BoxGeometry(0.26, 0.16, 0.06), blk, 0, -0.04, 0.26).rotation.x = 0.12;
  [-0.11, -0.055, 0, 0.055, 0.11].forEach((x, i) => {
    const h = i === 2 ? 0.26 : 0.2;
    const shard = part(r.torso, new THREE.ConeGeometry(0.035, h, 4), red, x, -0.15 - (h - 0.2) / 2, 0.27);
    shard.rotation.x = Math.PI;
  });
  // side hip plates
  for (const s of [-1, 1]) {
    const hip = part(r.torso, new THREE.BoxGeometry(0.1, 0.22, 0.22), blk, s * 0.28, -0.02, 0);
    hip.rotation.z = s * 0.1;
    part(r.torso, new THREE.BoxGeometry(0.02, 0.22, 0.23), red, s * 0.335, -0.02, 0);
  }

  // ---- crimson cape: a curved sheet wrapped round the back, falling in folds to a torn hem ----
  // Pivots at the shoulders: player.js swings it (r.cloak) as he walks and runs.
  const cape = new THREE.Group();
  cape.position.set(0, 0.74, 0);
  r.torso.add(cape);
  const capeH = 1.15;
  const capeGeo = new THREE.CylinderGeometry(0.3, 0.56, capeH, 16, 5, true, Math.PI * 0.68, Math.PI * 0.64); // the back only, open at the front
  {
    // soft vertical folds that deepen towards the hem
    const pos = capeGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const t = (capeH / 2 - y) / capeH; // 0 at the shoulders, 1 at the hem
      const k = 1 + 0.09 * t * Math.cos(Math.atan2(x, z) * 9);
      pos.setX(i, x * k);
      pos.setZ(i, z * k);
    }
  }
  tatter(capeGeo, 0.22, 5);
  const capeRed = lam(0xa3262a, { emissive: 0x1a0505 });
  const capeIn = lam(0x4a1214, { side: THREE.BackSide });
  part(cape, capeGeo, capeRed, 0, -capeH / 2, 0);
  part(cape, capeGeo, capeIn, 0, -capeH / 2, 0);
  // a short standing collar behind the helm
  const collarGeo = new THREE.CylinderGeometry(0.36, 0.3, 0.15, 12, 1, true, Math.PI * 0.62, Math.PI * 0.76);
  part(cape, collarGeo, lam(0xa3262a, { emissive: 0x1a0505, side: THREE.DoubleSide }), 0, 0.07, 0);
  part(cape, new THREE.CylinderGeometry(0.305, 0.305, 0.03, 12, 1, true, Math.PI * 0.62, Math.PI * 0.76), lam(0x0d0c0f, { side: THREE.DoubleSide }), 0, 0.0, 0); // dark seam

  // ---- head: a deep crimson hood (the cape's colour) with a silver edge, over an angled silver mask ----
  r.head.scale.setScalar(1);
  r.head.position.y = 0.86;
  const hoodM = lam(0xa3262a, { emissive: 0x1a0505, side: THREE.DoubleSide }); // same crimson as the cape
  const hoodIn = lam(0x2a0a0c, { side: THREE.BackSide });
  // hood shell: a sphere open at the front (front is +z)
  const hoodGeo = new THREE.SphereGeometry(0.27, 12, 9, Math.PI / 2 + 0.75, TAU - 1.5, 0, Math.PI * 0.78);
  const hood = part(r.head, hoodGeo, hoodM, 0, 0.01, -0.03);
  hood.scale.set(1, 1.1, 1.08);
  const hoodShade = part(r.head, hoodGeo, hoodIn, 0, 0.01, -0.03);
  hoodShade.scale.set(0.98, 1.08, 1.06);
  // the hood's point, falling back
  const point = part(r.head, new THREE.ConeGeometry(0.13, 0.3, 7), hoodM, 0, 0.14, -0.22);
  point.rotation.x = -1.15;
  // cowl draped round the neck and onto the shoulders
  part(r.head, new THREE.CylinderGeometry(0.22, 0.36, 0.2, 12, 1, true), hoodM, 0, -0.27, -0.01);
  // silver edge round the hood's opening
  const edge = part(r.head, new THREE.TorusGeometry(0.205, 0.018, 4, 18, Math.PI * 1.3), blkLt, 0, 0.02, 0.17);
  edge.rotation.z = -Math.PI * 0.15; // arc over the top and down to the cheeks
  edge.scale.set(1, 1.12, 1);
  // shadow inside the hood, behind the mask
  part(r.head, new THREE.SphereGeometry(0.19, 8, 6), hoodIn, 0, -0.02, 0.04);

  // the mask: two angled silver plates meeting at a centre ridge with a pointed chin. Each plate
  // has four vertical slits (dark, a thin crimson glow inside: these are the eyes), and a crimson
  // V crest sweeps from the temples down to a point between them.
  for (const s of [-1, 1]) {
    const cheek = part(r.head, new THREE.BoxGeometry(0.15, 0.28, 0.04), blkLt, s * 0.07, -0.03, 0.15);
    cheek.rotation.y = s * 0.4;
    for (let k = 0; k < 4; k++) {
      const x = -s * 0.045 + s * k * 0.03; // from the centre outwards
      const slit = part(cheek, new THREE.BoxGeometry(0.016, 0.12 - k * 0.012, 0.02), blkDk, x, -0.03 + k * 0.004, 0.022);
      slit.rotation.z = -s * 0.12; // leaning in towards the chin
      part(slit, new THREE.BoxGeometry(0.006, 0.09 - k * 0.012, 0.02), glow, 0, 0.005, 0.006, false);
    }
    // crest wing: rising from the centre to the temple, with a swept tip
    const wing = part(cheek, new THREE.BoxGeometry(0.13, 0.028, 0.025), red, 0.005 * s, 0.085, 0.024);
    wing.rotation.z = s * 0.38;
    const tipW = part(cheek, new THREE.ConeGeometry(0.02, 0.07, 4), red, s * 0.07, 0.12, 0.024);
    tipW.rotation.z = -s * 0.5;
  }
  part(r.head, new THREE.BoxGeometry(0.022, 0.29, 0.04), blk, 0, -0.03, 0.185);                    // centre ridge
  const vPoint = part(r.head, new THREE.ConeGeometry(0.03, 0.08, 4), red, 0, 0.04, 0.2);           // the V's point
  vPoint.rotation.z = Math.PI;
  vPoint.scale.z = 0.5;
  const chin = part(r.head, new THREE.ConeGeometry(0.11, 0.1, 4), blkLt, 0, -0.215, 0.15);
  chin.rotation.set(Math.PI, Math.PI / 4, 0);
  chin.scale.z = 0.55;

  // ---- arms: Sir Wade's angled pauldrons (silver over a crimson rim), vambraces, gauntlets ----
  r.arms.forEach((a, i) => {
    const s = i ? 1 : -1;
    a.children[0].material = blkDk;
    const pd = part(a, new THREE.BoxGeometry(0.24, 0.12, 0.24), pauld, s * 0.03, 0.03, 0);
    pd.rotation.z = s * -0.35;
    part(a, new THREE.BoxGeometry(0.255, 0.03, 0.255), red, s * 0.04, -0.035, 0).rotation.z = s * -0.35;
    // vambrace with crimson bands
    part(a, new THREE.BoxGeometry(0.17, 0.22, 0.18), blk, 0, -0.36, 0);
    part(a, new THREE.BoxGeometry(0.19, 0.035, 0.2), red, 0, -0.26, 0);
    part(a, new THREE.BoxGeometry(0.19, 0.035, 0.2), red, 0, -0.46, 0);
    // gauntlet
    part(a, new THREE.BoxGeometry(0.15, 0.15, 0.15), blkLt, 0, -0.55, 0.01);
  });

  // ---- legs: black greaves, red-rimmed knee guards, heavy boots with red cuffs ----
  r.legs.forEach((l) => {
    l.children[0].material = blk;
    part(l, new THREE.BoxGeometry(0.23, 0.15, 0.14), red, 0, -0.42, 0.08).rotation.x = 0.2;
    part(l, new THREE.BoxGeometry(0.17, 0.1, 0.14), blk, 0, -0.42, 0.1).rotation.x = 0.2;
    part(l, new THREE.BoxGeometry(0.22, 0.24, 0.24), blk, 0, -0.6, 0.03);
    part(l, new THREE.BoxGeometry(0.24, 0.04, 0.26), red, 0, -0.49, 0.03);   // boot cuff
    part(l, new THREE.BoxGeometry(0.23, 0.08, 0.3), blkLt, 0, -0.7, 0.06);   // boot toe
  });

  r.cloak = cape; // the cape is what sways now (the rig's own cloak is hidden)

  hipLantern(r);
  return r;
}

// ---------------- the keepers: shared skeleton ----------------
// The same joints as buildAdventurer (legs pivot at the hip, arms at the shoulder, hands at -0.56,
// head on the torso), so the forge, the academy and the gate pose them exactly as before.
function skeleton() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const legs = [-1, 1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.12, 0.8, 0);
    body.add(pivot);
    return pivot;
  });
  const torso = new THREE.Group();
  torso.position.y = 0.8;
  body.add(torso);
  const head = new THREE.Group();
  head.position.y = 0.86;
  torso.add(head);
  const arms = [-1, 1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.33, 0.58, 0);
    torso.add(pivot);
    return pivot;
  });
  const add = (parent, geo, m, x = 0, y = 0, z = 0) => {
    const o = mesh(geo, m, x, y, z);
    parent.add(o);
    return o;
  };
  // a hexagonal stud facing along `dir`
  const stud = (parent, m, x, y, z, r = 0.05, dir = [0, 0, 1], cap = null) => {
    const o = add(parent, new THREE.CylinderGeometry(r, r, 0.03, 6), m, x, y, z);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir).normalize());
    if (cap) add(o, new THREE.ConeGeometry(r * 0.55, 0.035, 6), cap, 0, 0.03, 0);
    return o;
  };
  return { root, body, torso, head, legs, arms, add, stud };
}

// ---------------- the Smith: keeper of the forge ----------------
// A broad, bearded smith with short messy hair, a grey work shirt with rolled sleeves, bare
// forearms, a patched leather apron on two straps, heavy gloves, tongs at the belt, and his hammer.
export function makeSmith(look = LOOKS.smith) {
  const L = { ...LOOKS.smith, ...look };
  const R = skeleton();
  const { add } = R;
  const M = {
    skin: mat(L.skin),
    hair: mat(L.hair),
    shirt: mat(L.shirt),
    apron: mat(L.apron, { side: THREE.DoubleSide }),
    patch: mat(L.patch),
    leather: mat(L.leather),
    trousers: mat(L.trousers),
    boots: mat(L.boots),
    iron: mat(L.iron),
    wood: mat(L.wood),
    dark: mat(0x141012),
  };
  // legs: dark trousers, boots with a folded-down cuff
  for (const leg of R.legs) {
    add(leg, new THREE.BoxGeometry(0.2, 0.44, 0.21), M.trousers, 0, -0.21, 0);
    add(leg, new THREE.BoxGeometry(0.21, 0.3, 0.26), M.boots, 0, -0.65, 0.03);
    add(leg, new THREE.BoxGeometry(0.24, 0.08, 0.25), M.boots, 0, -0.48, 0.01);
  }
  // body: broad shirt, the apron over it
  const shirt = add(R.torso, new THREE.CylinderGeometry(0.29, 0.28, 0.64, 8), M.shirt, 0, 0.32, 0);
  shirt.scale.z = 0.82;
  add(R.torso, new THREE.CylinderGeometry(0.1, 0.12, 0.08, 6), M.skin, 0, 0.66, 0.02); // neck
  add(R.torso, new THREE.BoxGeometry(0.12, 0.08, 0.02), M.skin, 0, 0.6, 0.235); // the open neck of the shirt
  const bib = add(R.torso, new THREE.BoxGeometry(0.36, 0.34, 0.04), M.apron, 0, 0.42, 0.245);
  bib.rotation.x = -0.05;
  const skirt = add(R.torso, new THREE.BoxGeometry(0.48, 0.62, 0.04), M.apron, 0, -0.04, 0.265);
  skirt.rotation.x = 0.06;
  add(R.torso, new THREE.BoxGeometry(0.11, 0.1, 0.01), M.patch, -0.06, 0.38, 0.27); // patches
  add(R.torso, new THREE.BoxGeometry(0.09, 0.09, 0.01), M.patch, 0.13, -0.18, 0.29);
  add(R.torso, new THREE.BoxGeometry(0.04, 0.03, 0.01), M.dark, 0.1, 0.3, 0.27); // a scorch mark
  for (const s of [-1, 1]) {
    // straps over the shoulders, riveted to the bib
    add(R.torso, new THREE.BoxGeometry(0.05, 0.1, 0.03), M.leather, s * 0.14, 0.62, 0.235);
    add(R.torso, new THREE.BoxGeometry(0.05, 0.03, 0.46), M.leather, s * 0.14, 0.655, 0.0);
    add(R.torso, new THREE.CylinderGeometry(0.014, 0.014, 0.02, 6), M.iron, s * 0.14, 0.56, 0.27).rotation.x = Math.PI / 2;
  }
  // belt with a pouch and a buckle, tongs hanging at the left hip
  add(R.torso, new THREE.CylinderGeometry(0.295, 0.295, 0.06, 8), M.leather, 0, 0.16, 0).scale.z = 0.86;
  add(R.torso, new THREE.BoxGeometry(0.08, 0.07, 0.02), M.iron, 0.05, 0.16, 0.29);
  add(R.torso, new THREE.BoxGeometry(0.1, 0.12, 0.05), M.leather, -0.1, 0.08, 0.29);
  const tongs = new THREE.Group();
  tongs.position.set(-0.27, 0.1, 0.16);
  tongs.rotation.z = 0.12;
  R.torso.add(tongs);
  for (const s of [-1, 1]) {
    const jaw = add(tongs, new THREE.BoxGeometry(0.02, 0.5, 0.02), M.iron, s * 0.02, -0.2, 0);
    jaw.rotation.z = s * 0.05;
  }
  add(tongs, new THREE.BoxGeometry(0.07, 0.05, 0.025), M.iron, 0, 0.06, 0);
  // head: short messy hair, a full beard, heavy brows
  const skull = add(R.head, new THREE.SphereGeometry(0.15, 8, 6), M.skin, 0, 0.0, 0.02);
  skull.scale.set(1, 1.08, 1);
  add(R.head, new THREE.BoxGeometry(0.05, 0.06, 0.05), M.skin, 0, -0.02, 0.165); // nose
  for (const s of [-1, 1]) {
    add(R.head, new THREE.BoxGeometry(0.03, 0.05, 0.03), M.skin, s * 0.15, -0.01, 0.0); // ears
    add(R.head, new THREE.BoxGeometry(0.03, 0.016, 0.01), M.dark, s * 0.05, 0.03, 0.15); // eyes
    add(R.head, new THREE.BoxGeometry(0.06, 0.022, 0.02), M.hair, s * 0.05, 0.065, 0.145).rotation.z = s * 0.15; // brows
  }
  const hair = add(R.head, new THREE.SphereGeometry(0.157, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.42), M.hair, 0, 0.02, -0.01);
  hair.scale.set(1.02, 1.05, 1.05);
  // the back and sides of the head, down to the neck
  add(R.head, new THREE.SphereGeometry(0.157, 8, 6, Math.PI * 0.95, Math.PI * 1.1, Math.PI * 0.3, Math.PI * 0.42), M.hair, 0, 0.01, 0.0);
  for (let k = 0; k < 9; k++) {
    // messy tufts, swept back
    const a = (k / 9) * Math.PI * 2;
    const tuft = add(R.head, new THREE.ConeGeometry(0.035, 0.07, 4), M.hair, Math.sin(a) * 0.09, 0.14, Math.cos(a) * 0.08 - 0.02);
    tuft.rotation.set(-0.7 + Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.6);
  }
  // beard: jaw and chin only, front half
  const beard = add(R.head, new THREE.SphereGeometry(0.145, 8, 6, -Math.PI * 0.1, Math.PI * 1.2, Math.PI * 0.52, Math.PI * 0.42), M.hair, 0, -0.01, 0.03);
  beard.scale.set(1.05, 1.25, 1.1);
  for (const s of [-1, 1]) add(R.head, new THREE.BoxGeometry(0.03, 0.1, 0.07), M.hair, s * 0.135, -0.03, 0.06); // sideburns
  add(R.head, new THREE.ConeGeometry(0.09, 0.14, 6), M.hair, 0, -0.17, 0.1).rotation.x = Math.PI + 0.3; // chin
  add(R.head, new THREE.BoxGeometry(0.12, 0.03, 0.03), M.hair, 0, -0.055, 0.16); // moustache
  // arms: short sleeves rolled up, bare forearms, heavy gloves
  R.arms.forEach((arm, i) => {
    const s = i ? 1 : -1;
    add(arm, new THREE.BoxGeometry(0.17, 0.22, 0.17), M.shirt, 0, -0.08, 0);
    add(arm, new THREE.CylinderGeometry(0.095, 0.095, 0.06, 7), M.shirt, 0, -0.21, 0); // rolled cuff
    add(arm, new THREE.CylinderGeometry(0.07, 0.062, 0.28, 6), M.skin, 0, -0.34, 0);
    add(arm, new THREE.CylinderGeometry(0.085, 0.075, 0.09, 6), M.leather, 0, -0.47, 0); // glove cuff
    add(arm, new THREE.BoxGeometry(0.13, 0.13, 0.14), M.leather, 0, -0.56, 0.01);
    if (s < 0) add(arm, new THREE.BoxGeometry(0.03, 0.14, 0.09), M.leather, -0.07, -0.38, 0); // a bracer on the left wrist
  });
  // the hammer, in the right hand, handle forward
  const hammer = new THREE.Group();
  hammer.position.set(0, -0.56, 0.05);
  R.arms[1].add(hammer);
  add(hammer, new THREE.BoxGeometry(0.05, 0.05, 0.46), M.wood, 0, 0, 0.2);
  add(hammer, new THREE.BoxGeometry(0.13, 0.14, 0.26), M.iron, 0, 0, 0.42).rotation.z = Math.PI / 4;
  add(hammer, new THREE.CylinderGeometry(0.02, 0.02, 0.03, 6), M.wood, 0, 0.09, 0.42);
  const cloak = new THREE.Group(); // no cloak: kept so code that sways a cloak still finds one
  R.torso.add(cloak);
  return { root: R.root, body: R.body, torso: R.torso, head: R.head, legs: R.legs, arms: R.arms, hammer, cloak };
}

// ---------------- the Archivist: keeper of the academy ----------------
// An old scholar in a long dark-blue robe with rune-stitched brown borders, a hood with a pointed
// tip, a ragged brown mantle and cape, a long grey beard, round spectacles over pale glowing eyes,
// a heavy iron-cornered book held to his chest, a belt with pouches, a rolled scroll and keys.
export function makeArchivist(look = LOOKS.archivist) {
  const L = { ...LOOKS.archivist, ...look };
  const R = skeleton();
  const { add } = R;
  const M = {
    robe: mat(L.robe, { side: THREE.DoubleSide }),
    robeDark: mat(L.robeDark, { side: THREE.DoubleSide }),
    mantle: mat(L.mantle, { side: THREE.DoubleSide }),
    trim: mat(L.trim, { side: THREE.DoubleSide }),
    panel: mat(L.panel, { side: THREE.DoubleSide }),
    skin: mat(L.skin),
    beard: mat(L.beard),
    leather: mat(L.leather),
    iron: mat(L.iron),
    paper: mat(L.paper),
    book: mat(L.book),
    boots: mat(L.boots),
    rune: mat(L.rune),
    dark: mat(0x0e0c10),
  };
  // boots peek out under the robe
  for (const leg of R.legs) {
    add(leg, new THREE.BoxGeometry(0.17, 0.5, 0.18), M.robeDark, 0, -0.25, 0);
    add(leg, new THREE.BoxGeometry(0.18, 0.2, 0.25), M.boots, 0, -0.7, 0.03);
  }
  // the long robe, its brown border, and the brown panel down the front
  add(R.torso, new THREE.CylinderGeometry(0.22, 0.25, 0.62, 8), M.robe, 0, 0.32, 0).scale.z = 0.85;
  const robe = add(R.torso, tatter(new THREE.CylinderGeometry(0.25, 0.4, 0.86, 12, 1, true), 0.08, 11), M.robe, 0, -0.38, 0);
  robe.scale.z = 0.88;
  const border = add(R.torso, tatter(new THREE.CylinderGeometry(0.385, 0.415, 0.12, 12, 1, true), 0.06, 12), M.trim, 0, -0.73, 0);
  border.scale.z = 0.9;
  const panel = add(R.torso, tatter(new THREE.CylinderGeometry(0.255, 0.405, 0.9, 4, 1, true, -Math.PI * 0.12, Math.PI * 0.24), 0.14, 13), M.panel, 0, -0.33, 0.005);
  panel.scale.z = 0.9;
  for (let k = 0; k < 4; k++) {
    // runes stitched down the panel
    const r = add(R.torso, new THREE.BoxGeometry(0.06, 0.012, 0.01), M.rune, 0, -0.1 - k * 0.15, 0.3 + k * 0.022);
    r.rotation.z = (k % 2 ? 1 : -1) * 0.6;
    add(R.torso, new THREE.BoxGeometry(0.012, 0.06, 0.01), M.rune, 0, -0.1 - k * 0.15, 0.3 + k * 0.022);
  }
  // mantle over the shoulders, ragged; a cape behind
  const mantle = add(R.torso, tatter(new THREE.CylinderGeometry(0.19, 0.4, 0.34, 10, 1, true, Math.PI * 0.18, Math.PI * 1.64), 0.1, 14), M.mantle, 0, 0.55, 0); // open at the front
  mantle.scale.z = 0.9;
  const cloak = mesh(tatter(new THREE.CylinderGeometry(0.3, 0.46, 1.2, 12, 2, true, Math.PI * 0.4, Math.PI * 1.2), 0.25, 15), M.mantle, 0, 0.05, -0.04);
  R.torso.add(cloak);
  // belt, buckle, pouches, a scroll and a ring of keys
  add(R.torso, new THREE.CylinderGeometry(0.255, 0.255, 0.06, 8), M.leather, 0, 0.12, 0).scale.z = 0.88;
  const sash = add(R.torso, new THREE.CylinderGeometry(0.27, 0.27, 0.045, 8), M.leather, 0, 0.05, 0);
  sash.rotation.z = -0.15;
  sash.scale.z = 0.88;
  add(R.torso, new THREE.BoxGeometry(0.07, 0.06, 0.02), M.iron, 0.04, 0.12, 0.23);
  add(R.torso, new THREE.BoxGeometry(0.04, 0.22, 0.02), M.leather, 0.02, -0.02, 0.24);
  add(R.torso, new THREE.BoxGeometry(0.14, 0.16, 0.08), M.leather, 0.22, 0.02, 0.16).rotation.y = -0.6; // big pouch (his right)
  add(R.torso, new THREE.BoxGeometry(0.1, 0.12, 0.07), M.leather, -0.2, 0.08, 0.17).rotation.y = 0.6;
  const scroll = add(R.torso, new THREE.CylinderGeometry(0.035, 0.035, 0.2, 6), M.paper, -0.17, -0.02, 0.22);
  scroll.rotation.z = Math.PI / 2 - 0.3;
  for (const dy of [0, -0.06]) {
    const key = add(R.torso, new THREE.BoxGeometry(0.014, 0.09, 0.01), M.iron, -0.26 + dy * 0.2, -0.1 + dy, 0.17);
    add(key, new THREE.TorusGeometry(0.018, 0.006, 3, 8), M.iron, 0, 0.055, 0);
  }
  // head: old face, long grey beard, round spectacles, pale glowing eyes, under a pointed hood
  const face = add(R.head, new THREE.SphereGeometry(0.14, 8, 6), M.skin, 0, -0.01, 0.03);
  face.scale.set(0.95, 1.12, 1);
  add(R.head, new THREE.BoxGeometry(0.045, 0.07, 0.05), M.skin, 0, -0.02, 0.17); // nose
  const eyeMat = new THREE.MeshBasicMaterial({ color: L.eyes, toneMapped: false });
  const rimMat = mat(0x2a2a2e);
  for (const s of [-1, 1]) {
    add(R.head, new THREE.BoxGeometry(0.028, 0.014, 0.01), eyeMat, s * 0.052, 0.025, 0.162).castShadow = false;
    add(R.head, new THREE.BoxGeometry(0.07, 0.025, 0.03), M.beard, s * 0.055, 0.062, 0.15).rotation.z = -s * 0.2; // bushy brows
    add(R.head, new THREE.TorusGeometry(0.036, 0.006, 4, 10), rimMat, s * 0.052, 0.025, 0.176); // spectacles
  }
  add(R.head, new THREE.BoxGeometry(0.03, 0.006, 0.006), rimMat, 0, 0.03, 0.178);
  const beard = add(R.head, new THREE.ConeGeometry(0.12, 0.46, 7), M.beard, 0, -0.31, 0.25);
  beard.rotation.x = Math.PI - 0.06; // hangs down the chest, through the gap in the mantle
  beard.scale.z = 0.55;
  add(R.head, new THREE.SphereGeometry(0.12, 7, 5, -Math.PI * 0.1, Math.PI * 1.2, Math.PI * 0.5, Math.PI * 0.45), M.beard, 0, -0.03, 0.04).scale.set(1.05, 1.2, 1.1); // round the jaw
  add(R.head, new THREE.BoxGeometry(0.16, 0.035, 0.04), M.beard, 0, -0.06, 0.15); // moustache
  const hood = add(R.head, new THREE.SphereGeometry(0.23, 10, 8, Math.PI * 0.78, Math.PI * 1.44), M.robe, 0, 0.02, -0.01);
  hood.scale.set(1, 1.15, 1.1);
  add(R.head, new THREE.TorusGeometry(0.2, 0.025, 4, 12, Math.PI * 1.2), M.mantle, 0, 0.03, 0.12).rotation.set(0, 0, -Math.PI * 0.1); // hood's brown edge
  const tip = add(R.head, new THREE.ConeGeometry(0.11, 0.26, 6), M.robe, 0, 0.27, -0.06);
  tip.rotation.x = -0.5;
  // arms: wide sleeves with brown cuffs, bare old hands
  R.arms.forEach((arm) => {
    add(arm, new THREE.CylinderGeometry(0.08, 0.13, 0.5, 7, 1, true), M.robe, 0, -0.27, 0);
    add(arm, new THREE.CylinderGeometry(0.075, 0.075, 0.45, 6), M.robeDark, 0, -0.25, 0);
    add(arm, new THREE.CylinderGeometry(0.135, 0.14, 0.07, 7, 1, true), M.trim, 0, -0.5, 0);
    add(arm, new THREE.BoxGeometry(0.09, 0.12, 0.1), M.skin, 0, -0.58, 0.01);
  });
  // the book, held upright against his chest in the left arm (the arm is raised -1.1 in academy.js)
  const book = new THREE.Group();
  book.position.set(-0.02, -0.5, 0.08);
  book.rotation.set(1.1, 0.0, 0.0);
  R.arms[0].add(book);
  const inner = new THREE.Group(); // turned so the cover faces out-front and the spine faces in
  inner.rotation.y = -0.9;
  book.add(inner);
  for (const z of [-0.045, 0.045]) add(inner, new THREE.BoxGeometry(0.3, 0.38, 0.016), M.book, 0, 0, z); // boards
  add(inner, new THREE.BoxGeometry(0.025, 0.38, 0.106), M.book, -0.15, 0, 0); // spine
  add(inner, new THREE.BoxGeometry(0.28, 0.35, 0.075), M.paper, 0.004, 0, 0); // pages
  for (const [x, y] of [[0.13, 0.17], [0.13, -0.17]]) add(inner, new THREE.BoxGeometry(0.05, 0.05, 0.11), M.iron, x, y, 0); // corners
  add(inner, new THREE.BoxGeometry(0.04, 0.035, 0.112), M.iron, 0.15, 0.0, 0); // clasp
  return { root: R.root, body: R.body, torso: R.torso, head: R.head, legs: R.legs, arms: R.arms, book, cloak };
}

// ---------------- the Guardian: keeper of the Eternal Gate ----------------
// A heavy knight in battered steel plate edged in brass: a rounded great helm with a ridge and amber
// eyes behind the visor, layered pauldrons with hex studs, mail at the joints, a red sash and torn
// tabard, a war hammer in the right hand (arms[0]) and a wood-and-steel tower shield on the left (arms[1]).
export function makeGuardianKnight(look = LOOKS.guardian) {
  const L = { ...LOOKS.guardian, ...look };
  const R = skeleton();
  const { add, stud } = R;
  const M = {
    steel: mat(L.steel),
    steelDark: mat(L.steelDark),
    trim: mat(L.trim),
    mail: mat(L.mail),
    cloth: mat(L.cloth, { side: THREE.DoubleSide }),
    leather: mat(L.leather),
    wood: mat(L.wood),
    grip: mat(L.grip),
    void: mat(0x07070a),
  };
  // legs: mail thighs, knee cops with a side fin, greaves, broad sabatons
  R.legs.forEach((leg, i) => {
    const s = i ? 1 : -1;
    add(leg, new THREE.BoxGeometry(0.2, 0.34, 0.21), M.mail, 0, -0.17, 0);
    const knee = add(leg, new THREE.SphereGeometry(0.11, 6, 4), M.steel, 0, -0.38, 0.06);
    knee.scale.set(1, 0.95, 0.85);
    add(leg, new THREE.ConeGeometry(0.045, 0.12, 3), M.steel, s * 0.11, -0.38, 0.03).rotation.z = -s * Math.PI / 2;
    add(leg, new THREE.CylinderGeometry(0.11, 0.095, 0.3, 6), M.steel, 0, -0.58, 0.01);
    add(leg, new THREE.BoxGeometry(0.21, 0.03, 0.2), M.leather, 0, -0.5, 0.01);
    add(leg, new THREE.BoxGeometry(0.22, 0.11, 0.28), M.steelDark, 0, -0.75, 0.04);
    const toe = add(leg, new THREE.ConeGeometry(0.11, 0.13, 4), M.steel, 0, -0.76, 0.21);
    toe.rotation.set(Math.PI / 2, Math.PI / 4, 0);
    toe.scale.set(1, 1, 0.55);
  });
  // torso: big breastplate, gorget, brass curve, hex studs, red at the collar
  add(R.torso, new THREE.CylinderGeometry(0.22, 0.24, 0.6, 7), M.mail, 0, 0.32, 0);
  const chest = add(R.torso, new THREE.CylinderGeometry(0.32, 0.27, 0.52, 8), M.steel, 0, 0.42, 0.01);
  chest.scale.z = 0.86;
  const keel = add(R.torso, new THREE.OctahedronGeometry(0.15, 0), M.steel, 0, 0.36, 0.21);
  keel.scale.set(0.85, 1.3, 0.4);
  const arch = add(R.torso, new THREE.TorusGeometry(0.24, 0.018, 3, 12, Math.PI), M.trim, 0, 0.56, 0.22);
  arch.rotation.z = Math.PI;
  arch.scale.set(1.05, 0.55, 1);
  add(R.torso, new THREE.CylinderGeometry(0.17, 0.25, 0.14, 8), M.steelDark, 0, 0.72, 0); // gorget
  add(R.torso, new THREE.CylinderGeometry(0.255, 0.255, 0.04, 8), M.cloth, 0, 0.66, 0).scale.z = 0.9;
  for (const s of [-1, 1]) stud(R.torso, M.trim, s * 0.18, 0.6, 0.22, 0.055, [s * 0.2, 0.15, 1], M.steel);
  // red sash, belt, buckle; tassets in two rows; torn red tabard
  add(R.torso, new THREE.CylinderGeometry(0.285, 0.285, 0.07, 8), M.cloth, 0, 0.17, 0).scale.z = 0.9;
  add(R.torso, new THREE.CylinderGeometry(0.29, 0.29, 0.06, 8), M.leather, 0, 0.11, 0).scale.z = 0.9;
  add(R.torso, new THREE.BoxGeometry(0.1, 0.08, 0.03), M.steel, 0.03, 0.11, 0.27);
  add(R.torso, new THREE.BoxGeometry(0.04, 0.2, 0.02), M.leather, 0.05, 0.0, 0.27);
  for (const [row, y] of [[0, -0.02], [1, -0.17]]) {
    for (const [x, ry] of [[-0.18, 0.45], [0, 0], [0.18, -0.45]]) {
      const plate = add(R.torso, new THREE.BoxGeometry(0.16 - row * 0.01, 0.15, 0.03), row ? M.steelDark : M.steel, x, y, 0.25 - Math.abs(x) * 0.25 + row * 0.01);
      plate.rotation.set(-0.12, ry, 0);
      add(plate, new THREE.BoxGeometry(0.17, 0.02, 0.035), M.trim, 0, -0.075, 0);
    }
  }
  const tab = add(R.torso, tatter(new THREE.CylinderGeometry(0.18, 0.22, 0.5, 8, 1, true, -Math.PI * 0.3, Math.PI * 0.6), 0.12, 21), M.cloth, 0, -0.2, 0);
  tab.scale.z = 1.3;
  // head: rounded great helm with a ridge, angled visor, amber eyes, breathing slots
  add(R.head, new THREE.CylinderGeometry(0.165, 0.17, 0.26, 8), M.steelDark, 0, -0.03, 0.0);
  const dome = add(R.head, new THREE.SphereGeometry(0.17, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), M.steel, 0, 0.1, 0.0);
  dome.scale.y = 0.85;
  add(R.head, new THREE.BoxGeometry(0.03, 0.1, 0.32), M.steel, 0, 0.2, 0.0); // ridge over the top
  for (const s of [-1, 1]) {
    const half = add(R.head, new THREE.BoxGeometry(0.14, 0.24, 0.05), M.steel, s * 0.06, -0.04, 0.155);
    half.rotation.y = s * 0.45;
    const brow = add(R.head, new THREE.BoxGeometry(0.13, 0.05, 0.05), M.steel, s * 0.06, 0.075, 0.16);
    brow.rotation.set(-0.3, s * 0.45, -s * 0.2);
    for (let k = 0; k < 2; k++) add(R.head, new THREE.BoxGeometry(0.014, 0.08, 0.02), M.void, s * (0.035 + k * 0.03), -0.08, 0.18 - k * 0.012);
  }
  add(R.head, new THREE.BoxGeometry(0.03, 0.26, 0.045), M.steel, 0, -0.04, 0.185);
  add(R.head, new THREE.BoxGeometry(0.24, 0.035, 0.04), M.void, 0, 0.035, 0.17);
  const eyeMat = new THREE.MeshBasicMaterial({ color: L.eyes, toneMapped: false });
  for (const s of [-1, 1]) {
    const eye = add(R.head, new THREE.BoxGeometry(0.045, 0.016, 0.01), eyeMat, s * 0.06, 0.035, 0.195);
    eye.rotation.z = s * 0.2;
    eye.castShadow = false;
  }
  // arms: huge layered pauldrons, mail, red cloth, brass-edged vambraces, gauntlets
  R.arms.forEach((arm, i) => {
    const s = i ? 1 : -1;
    add(arm, new THREE.BoxGeometry(0.14, 0.3, 0.15), M.mail, 0, -0.16, 0);
    const pad = add(arm, new THREE.SphereGeometry(0.175, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.6), M.steel, s * 0.03, 0.0, 0);
    pad.rotation.z = -s * 0.25;
    add(pad, new THREE.TorusGeometry(0.162, 0.014, 3, 14), M.trim, 0, 0.055, 0).rotation.x = Math.PI / 2;
    for (let k = 0; k < 3; k++) {
      const lame = add(arm, new THREE.CylinderGeometry(0.13 - k * 0.015, 0.135 - k * 0.015, 0.06, 8), k % 2 ? M.steelDark : M.steel, s * 0.02, -0.11 - k * 0.06, 0);
      lame.rotation.z = -s * 0.12;
    }
    stud(arm, M.trim, s * 0.07, 0.08, 0.12, 0.05, [s * 0.45, 0.7, 0.8], M.steel);
    add(arm, new THREE.CylinderGeometry(0.08, 0.08, 0.05, 6), M.cloth, 0, -0.3, 0);
    add(arm, new THREE.SphereGeometry(0.08, 6, 4), M.steel, 0, -0.33, 0);
    add(arm, new THREE.CylinderGeometry(0.085, 0.075, 0.18, 6), M.steel, 0, -0.44, 0);
    for (const y of [-0.355, -0.53]) add(arm, new THREE.CylinderGeometry(0.09, 0.09, 0.025, 6), M.trim, 0, y, 0);
    add(arm, new THREE.BoxGeometry(0.13, 0.11, 0.14), M.steelDark, 0, -0.58, 0.01);
  });
  // the war hammer: right hand, head down by his boots
  const hammer = new THREE.Group();
  hammer.position.set(0, -0.58, 0.04);
  hammer.rotation.set(0.25, 0, -0.08); // undo the arm's lean so the shaft hangs straight
  R.arms[0].add(hammer);
  add(hammer, new THREE.CylinderGeometry(0.028, 0.028, 0.66, 6), M.wood, 0, -0.27, 0);
  add(hammer, new THREE.CylinderGeometry(0.034, 0.034, 0.22, 6), M.grip, 0, 0.0, 0); // wrapped grip
  add(hammer, new THREE.CylinderGeometry(0.04, 0.03, 0.06, 6), M.steel, 0, 0.13, 0); // pommel
  const head = add(hammer, new THREE.BoxGeometry(0.19, 0.19, 0.34), M.steel, 0, -0.66, 0.02);
  add(head, new THREE.BoxGeometry(0.2, 0.05, 0.35), M.steelDark, 0, 0.06, 0);
  add(head, new THREE.CylinderGeometry(0.05, 0.05, 0.02, 6), M.wood, 0.1, 0, 0.0).rotation.z = Math.PI / 2;
  // the tower shield on the left arm (the arm is raised -0.5 in gate.js; the shield stands upright)
  const shield = new THREE.Group();
  shield.position.set(0.1, -0.36, 0.1);
  shield.rotation.set(0.5, 0.75, 0); // stood upright, its face turned out to his left side
  R.arms[1].add(shield);
  const SW = 0.48;
  const SH = 1.02;
  add(shield, new THREE.BoxGeometry(SW, SH, 0.05), M.wood);
  for (const x of [-1, 1]) add(shield, new THREE.BoxGeometry(0.05, SH, 0.07), M.steel, (x * (SW - 0.05)) / 2, 0, 0.005);
  for (const y of [-1, 1]) add(shield, new THREE.BoxGeometry(SW, 0.05, 0.07), M.steel, 0, (y * (SH - 0.05)) / 2, 0.005);
  for (const x of [-0.13, 0.13]) add(shield, new THREE.BoxGeometry(0.03, SH - 0.1, 0.06), M.steelDark, x, 0, 0.005);
  const crest = add(shield, new THREE.OctahedronGeometry(0.17, 0), M.steel, 0, -0.03, 0.05);
  crest.scale.set(0.95, 1.5, 0.25);
  add(shield, new THREE.OctahedronGeometry(0.06, 0), M.trim, 0, 0.0, 0.09).scale.set(1, 1.6, 0.4);
  for (const [x, y] of [[-0.18, 0.42], [0.18, 0.42], [-0.18, -0.42], [0.18, -0.42], [0, 0.45]]) add(shield, new THREE.SphereGeometry(0.02, 5, 3), M.steelDark, x, y, 0.04);
  const cloak = new THREE.Group();
  R.torso.add(cloak);
  return { root: R.root, body: R.body, torso: R.torso, head: R.head, legs: R.legs, arms: R.arms, hammer, shield, cloak };
}

// ---------------- Sir Wade and Monsieur LeBeau ----------------
// The same lantern the player carries, but hung from the belt so it stays put while they play.
function hipLantern(r) {
  const lan = r.light && r.light.parent;
  if (!lan) return;
  r.torso.add(lan);
  lan.position.set(0.3, 0.02, 0.16);
  lan.rotation.set(0, 0, 0.08);
}

// Sir Wade: a stocky knight in crimson-and-charcoal plate, slab-faced great helm with an amber visor,
// and two swords crossed on his back.
export function makeKnight() {
  const r = buildAdventurer(LOOKS.sirWade);
  r.head.children.forEach((c) => (c.visible = false));
  // no cloak for this one: hide the rig's cloak, hem, mantle and clasp
  r.torso.children.forEach((c) => {
    const t = c.geometry && c.geometry.type;
    const g = c.geometry && c.geometry.parameters;
    if (t === 'TorusGeometry' || t === 'SphereGeometry' || (g && (g.openEnded || g.radiusBottom === 0.42))) c.visible = false;
  });

  const red = lam(0x9a2c26, { emissive: 0x1a0504 });
  const redDk = lam(0x6e1e1c, { emissive: 0x120303 });
  const char = lam(0x2e2a2c);
  const strap = lam(0x4a3428);
  const brass = lam(0xd8a84a);
  const steel = lam(0x8a8e94, { emissive: 0x101214 });

  r.torso.scale.set(1.14, 1, 1.12);

  // breastplate: a chunky faceted chest with a darker waist band
  const chest = part(r.torso, new THREE.CylinderGeometry(0.3, 0.25, 0.4, 6), red, 0, 0.48, 0.02);
  chest.rotation.y = Math.PI / 6;
  part(r.torso, new THREE.BoxGeometry(0.34, 0.16, 0.08), redDk, 0, 0.5, 0.25).rotation.x = -0.15;
  part(r.torso, new THREE.CylinderGeometry(0.25, 0.27, 0.16, 6), char, 0, 0.2, 0).rotation.y = Math.PI / 6;
  part(r.torso, new THREE.CylinderGeometry(0.3, 0.3, 0.08, 7), strap, 0, 0.06, 0); // heavy belt
  part(r.torso, new THREE.BoxGeometry(0.1, 0.09, 0.05), brass, 0, 0.06, 0.3);
  // tasset and a crimson fauld at the front
  part(r.torso, new THREE.BoxGeometry(0.22, 0.2, 0.06), red, 0, -0.06, 0.24).rotation.x = 0.12;

  // great helm: a squared slab face with a glowing amber slit
  part(r.head, new THREE.CylinderGeometry(0.22, 0.24, 0.46, 8), red, 0, 0.02, 0);
  part(r.head, new THREE.SphereGeometry(0.22, 8, 4, 0, TAU, 0, Math.PI / 2), red, 0, 0.25, 0);
  part(r.head, new THREE.BoxGeometry(0.05, 0.28, 0.46), char, 0, 0.3, 0); // crest ridge
  part(r.head, new THREE.BoxGeometry(0.34, 0.3, 0.08), redDk, 0, -0.04, 0.2); // face slab
  part(r.head, new THREE.BoxGeometry(0.36, 0.06, 0.1), char, 0, 0.06, 0.22); // brow
  part(r.head, new THREE.BoxGeometry(0.28, 0.035, 0.02), basic(0xffb050), 0, 0.02, 0.255, false); // visor slit
  for (const s of [-1, 1]) part(r.head, new THREE.CylinderGeometry(0.05, 0.05, 0.04, 6), char, s * 0.235, 0.0, 0).rotation.z = Math.PI / 2; // rivets
  part(r.head, new THREE.CylinderGeometry(0.2, 0.25, 0.08, 8), char, 0, -0.24, 0); // gorget

  // arms: big angled pauldrons, crimson vambraces, charcoal gauntlets
  r.arms.forEach((a, i) => {
    const s = i ? 1 : -1;
    a.children[0].material = char;
    const pd = part(a, new THREE.BoxGeometry(0.3, 0.16, 0.3), red, s * 0.04, 0.03, 0);
    pd.rotation.z = s * -0.35;
    part(a, new THREE.BoxGeometry(0.32, 0.04, 0.32), char, s * 0.06, -0.06, 0).rotation.z = s * -0.35;
    part(a, new THREE.BoxGeometry(0.17, 0.22, 0.18), red, 0, -0.36, 0);
    part(a, new THREE.BoxGeometry(0.15, 0.15, 0.15), char, 0, -0.55, 0.01);
  });

  // legs: charcoal with crimson knee guards and greaves
  r.legs.forEach((l) => {
    l.children[0].material = char;
    part(l, new THREE.BoxGeometry(0.2, 0.14, 0.12), red, 0, -0.42, 0.08).rotation.x = 0.2;
    part(l, new THREE.BoxGeometry(0.21, 0.24, 0.24), redDk, 0, -0.6, 0.03);
  });

  // two swords crossed on his back, hilts up over the shoulders
  const swordRack = new THREE.Group();
  r.torso.add(swordRack);
  swordRack.position.set(0, 0.36, -0.3); // behind the torso (front is +z)

  [-1, 1].forEach((s, i) => {
    const sword = new THREE.Group();
    swordRack.add(sword);
    sword.position.z = i ? -0.03 : 0; // small offset so the blades don't overlap
    sword.rotation.z = s * 0.65;      // the X pattern

    // blade (pointing down) with a tapered tip
    part(sword, new THREE.BoxGeometry(0.07, 0.62, 0.02), steel, 0, -0.16, 0);
    const tip = part(sword, new THREE.ConeGeometry(0.05, 0.1, 4), steel, 0, -0.52, 0);
    tip.rotation.set(Math.PI, Math.PI / 4, 0);
    tip.scale.z = 0.3;
    part(sword, new THREE.BoxGeometry(0.02, 0.5, 0.025), char, 0, -0.12, 0); // fuller (groove)

    // hilt: crossguard, leather grip, brass pommel
    part(sword, new THREE.BoxGeometry(0.22, 0.04, 0.05), brass, 0, 0.17, 0);
    part(sword, new THREE.CylinderGeometry(0.025, 0.025, 0.14, 6), strap, 0, 0.26, 0);
    part(sword, new THREE.SphereGeometry(0.035, 6, 4), brass, 0, 0.35, 0);
  });

  // X-shaped harness over the chest to hold the swords
  for (const s of [-1, 1]) {
    const band = part(r.torso, new THREE.BoxGeometry(0.05, 0.62, 0.62), strap, 0, 0.38, 0);
    band.rotation.z = s * 0.6;
  }
  part(r.torso, new THREE.CylinderGeometry(0.045, 0.045, 0.03, 8), brass, 0, 0.38, 0.32)
    .rotation.x = Math.PI / 2; // buckle where the straps cross

  hipLantern(r);
  return r;
}

// Wynn: a wandering knight in a long brown coat over charcoal plate, a steel helm with a black
// face plate and glowing red eyes, a steel staff slung across his back, and four small purple
// suns orbiting him. Hands empty.
export function makeWynn() {
  const r = buildAdventurer(LOOKS.leBeau);
  r.head.children.forEach((c) => (c.visible = false));
  // hide the rig's cloak, hem, mantle and clasp: the long coat below replaces them
  r.torso.children.forEach((c) => {
    const t = c.geometry && c.geometry.type;
    const g = c.geometry && c.geometry.parameters;
    if (t === 'TorusGeometry' || t === 'SphereGeometry' || (g && (g.openEnded || g.radiusBottom === 0.42))) c.visible = false;
  });

  const coat = lam(0x7a4a2c);
  const coatDk = lam(0x5a3420);
  const char = lam(0x3a3842);
  const charDk = lam(0x26242c);
  const steel = lam(0x8a8e96, { emissive: 0x101214 });
  const steelDk = lam(0x5e626a);
  const leather = lam(0x6a4428);
  const black = basic(0x0a0a0c);
  const redEye = basic(0xff2a1a);

  r.torso.scale.set(1.14, 1, 1.12);

  // ---- armor under the coat: segmented charcoal plate ----
  const chest = part(r.torso, new THREE.CylinderGeometry(0.29, 0.25, 0.4, 6), char, 0, 0.48, 0.02);
  chest.rotation.y = Math.PI / 6;
  part(r.torso, new THREE.BoxGeometry(0.26, 0.12, 0.06), charDk, 0, 0.36, 0.25); // chest plate edge
  part(r.torso, new THREE.CylinderGeometry(0.25, 0.27, 0.18, 6), charDk, 0, 0.2, 0).rotation.y = Math.PI / 6; // waist plates
  part(r.torso, new THREE.CylinderGeometry(0.28, 0.28, 0.07, 7), leather, 0, 0.07, 0); // belt
  part(r.torso, new THREE.BoxGeometry(0.2, 0.2, 0.06), charDk, 0, -0.06, 0.23).rotation.x = 0.1; // front tasset

  // ---- long open coat: side panels, lapels, high collar, long skirt ----
  for (const s of [-1, 1]) {
    // side/front panels leave the middle open so the armor shows
    part(r.torso, new THREE.BoxGeometry(0.15, 0.5, 0.52), coat, s * 0.25, 0.42, 0);
    // lapel folded back
    const lapel = part(r.torso, new THREE.BoxGeometry(0.1, 0.3, 0.04), coatDk, s * 0.17, 0.52, 0.27);
    lapel.rotation.z = s * 0.25;
    // collar wings
    const wing = part(r.torso, new THREE.BoxGeometry(0.06, 0.26, 0.22), coat, s * 0.24, 0.74, -0.04);
    wing.rotation.z = s * -0.25;
    // long skirt panels down to the knees, flaring slightly
    const skirt = part(r.torso, new THREE.BoxGeometry(0.2, 0.66, 0.48), coat, s * 0.2, -0.24, 0);
    skirt.rotation.z = s * 0.07;
    part(r.torso, new THREE.BoxGeometry(0.03, 0.62, 0.02), coatDk, s * 0.11, -0.24, 0.24); // front edge
  }
  part(r.torso, new THREE.BoxGeometry(0.52, 0.5, 0.1), coat, 0, 0.42, -0.23);   // back panel
  part(r.torso, new THREE.BoxGeometry(0.5, 0.66, 0.1), coatDk, 0, -0.24, -0.22); // back skirt
  const collar = part(r.torso, new THREE.BoxGeometry(0.52, 0.26, 0.07), coat, 0, 0.76, -0.2);
  collar.rotation.x = -0.3; // tall collar rising behind the helm

  // ---- helm: rounded steel dome, black face plate, glowing red eyes ----
  part(r.head, new THREE.CylinderGeometry(0.23, 0.24, 0.3, 8), steel, 0, 0.0, 0);
  const dome = part(r.head, new THREE.SphereGeometry(0.23, 8, 5, 0, TAU, 0, Math.PI / 2), steel, 0, 0.15, 0);
  dome.scale.y = 1.15;
  part(r.head, new THREE.BoxGeometry(0.06, 0.3, 0.48), steelDk, 0, 0.22, 0); // center ridge
  part(r.head, new THREE.BoxGeometry(0.38, 0.06, 0.1), steelDk, 0, 0.1, 0.2); // brow
  part(r.head, new THREE.BoxGeometry(0.32, 0.16, 0.06), black, 0, 0.0, 0.215, false); // eye band
  part(r.head, new THREE.BoxGeometry(0.15, 0.16, 0.06), black, 0, -0.14, 0.215, false); // T-shaped mouth plate
  for (const s of [-1, 1]) {
    // angry slanted red eyes
    const eye = part(r.head, new THREE.BoxGeometry(0.07, 0.035, 0.02), redEye, s * 0.07, 0.01, 0.25, false);
    eye.rotation.z = s * 0.3;
    // cheek guards beside the face plate
    part(r.head, new THREE.BoxGeometry(0.06, 0.26, 0.12), steel, s * 0.19, -0.08, 0.15);
    // round ear discs
    part(r.head, new THREE.CylinderGeometry(0.07, 0.07, 0.04, 8), steelDk, s * 0.24, 0.0, -0.02).rotation.z = Math.PI / 2;
  }
  part(r.head, new THREE.CylinderGeometry(0.18, 0.24, 0.1, 8), charDk, 0, -0.24, 0); // gorget

  // ---- arms: big coat sleeves, dark cuffs, charcoal gauntlets (hands empty) ----
  r.arms.forEach((a, i) => {
    const s = i ? 1 : -1;
    a.children[0].material = coat;
    part(a, new THREE.BoxGeometry(0.26, 0.2, 0.26), coat, s * 0.03, -0.02, 0); // shoulder bulk
    part(a, new THREE.BoxGeometry(0.2, 0.3, 0.2), coat, 0, -0.28, 0);          // sleeve
    part(a, new THREE.BoxGeometry(0.21, 0.07, 0.21), coatDk, 0, -0.44, 0);    // cuff
    part(a, new THREE.BoxGeometry(0.17, 0.17, 0.17), charDk, 0, -0.56, 0.01); // gauntlet
  });

  // ---- legs: charcoal plate with knee guards and heavy boots ----
  r.legs.forEach((l) => {
    l.children[0].material = char;
    part(l, new THREE.BoxGeometry(0.19, 0.13, 0.12), charDk, 0, -0.42, 0.08).rotation.x = 0.2;
    part(l, new THREE.BoxGeometry(0.21, 0.24, 0.24), charDk, 0, -0.6, 0.03);
    part(l, new THREE.BoxGeometry(0.22, 0.08, 0.3), charDk, 0, -0.7, 0.06); // boot toe
  });

  // ---- steel staff slung diagonally across his back ----
  const staff = new THREE.Group();
  r.torso.add(staff);
  staff.position.set(0, 0.3, -0.32); // behind the coat (front is +z)
  staff.rotation.z = -0.7;           // top end over his left shoulder (viewer's right)

  part(staff, new THREE.CylinderGeometry(0.035, 0.035, 1.6, 6), steel, 0, 0, 0); // shaft
  for (const y of [-0.8, 0.8]) part(staff, new THREE.CylinderGeometry(0.045, 0.045, 0.14, 6), steelDk, 0, y, 0); // end caps
  for (const y of [-0.42, 0.42]) part(staff, new THREE.CylinderGeometry(0.044, 0.044, 0.1, 6), leather, 0, y, 0); // grip wraps

  // cord dangling from the upper wrap, counter-rotated so it hangs straight down
  const cord = new THREE.Group();
  staff.add(cord);
  cord.position.set(0, 0.42, 0.02);
  cord.rotation.z = 0.7;
  part(cord, new THREE.BoxGeometry(0.015, 0.22, 0.015), leather, 0.02, -0.11, 0);
  part(cord, new THREE.BoxGeometry(0.03, 0.05, 0.03), steelDk, 0.02, -0.24, 0); // metal tip

  // ---- four small purple suns orbiting him ----
  const orbit = new THREE.Group();
  r.root.add(orbit); // on the root, so the torso scale and walk animation don't affect it

  const glowMat = (color, opacity) => new THREE.MeshBasicMaterial({
    color, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const coreMat = new THREE.MeshBasicMaterial({ color: 0xf2d8ff }); // white-hot center
  const innerMat = glowMat(0xc070ff, 0.55);  // bright violet glow
  const outerMat = glowMat(0x7a3cff, 0.2);   // wide soft halo
  const rayMat = glowMat(0xd090ff, 0.45);    // light rays

  const SUN_COUNT = 4;
  const ORBIT_RADIUS = 0.8;   // distance from his body
  const ORBIT_HEIGHT = 0.95;  // around chest height
  const ORBIT_SPEED = 0.6;    // radians per second
  const suns = [];

  for (let k = 0; k < SUN_COUNT; k++) {
    const sun = new THREE.Group();
    orbit.add(sun);

    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 1), coreMat);
    const inner = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 1), innerMat);
    const outer = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 1), outerMat);
    sun.add(core, inner, outer);

    // rays: crossed thin spikes that spin around the core
    const rays = new THREE.Group();
    sun.add(rays);
    for (let j = 0; j < 4; j++) {
      const ray = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.018, 0.018), rayMat);
      ray.rotation.z = (j / 4) * Math.PI;
      rays.add(ray);
    }

    [core, inner, outer, ...rays.children].forEach((m) => (m.frustumCulled = false));
    suns.push({ sun, inner, outer, rays, angle: (k / SUN_COUNT) * TAU, phase: k * 1.7 });
  }

  // animates itself every frame it's drawn, so you don't need to touch your game loop
  suns[0].sun.children[0].onBeforeRender = () => {
    const t = performance.now() / 1000;
    for (const s of suns) {
      const a = s.angle + t * ORBIT_SPEED;
      s.sun.position.set(
        Math.cos(a) * ORBIT_RADIUS,
        ORBIT_HEIGHT + Math.sin(a) * 0.18 + Math.sin(t * 1.3 + s.phase) * 0.05, // tilted ring + bob
        Math.sin(a) * ORBIT_RADIUS
      );
      const pulse = 1 + 0.12 * Math.sin(t * 3 + s.phase);
      s.inner.scale.setScalar(pulse);
      s.outer.scale.setScalar(1 + 0.2 * Math.sin(t * 2.2 + s.phase));
      s.rays.rotation.set(t * 0.8, t * 1.4 + s.phase, t * 1.1); // rays spin in 3D
      s.rays.scale.setScalar(0.85 + 0.25 * Math.sin(t * 4 + s.phase));
    }
  };

  hipLantern(r);
  return r;
}

// ---------------- Anky the ankylosaurus (model and his sleep/wake behaviour) ----------------
export function makeAnkylosaurus(getPlayer) {
  const WAKE_R = 3.4; // he wakes when the player is this close
  const SLEEP_R = 5.5; // and dozes off again a few seconds after they go past this
  const obj = new THREE.Group();
  const mat = (c) => new THREE.MeshStandardMaterial({ color: c, flatShading: true, roughness: 0.9 });
  const skin = mat(0x6e7a4e);
  const belly = mat(0x9a9468);
  const plate = mat(0x4e4a38);
  const bone = mat(0xb8ab88);
  const eyeMat = mat(0x15151a);
  const add = (parent, geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const body = new THREE.Group();
  obj.add(body);
  add(body, new THREE.SphereGeometry(1, 12, 8).scale(1.15, 0.48, 0.78), skin, 0, 0, 0);
  add(body, new THREE.SphereGeometry(1, 10, 6).scale(1.0, 0.3, 0.62), belly, 0, -0.16, 0);
  for (let i = 0; i < 6; i++) {
    const x = -0.85 + i * 0.34;
    const h = 0.42 - Math.abs(x) * 0.12;
    for (const zz of [-0.36, 0, 0.36]) add(body, new THREE.ConeGeometry(0.12, 0.16, 5), plate, x, h + (zz === 0 ? 0.04 : -0.06), zz * (1 - Math.abs(x) * 0.25));
  }
  for (let i = 0; i < 5; i++) {
    const x = -0.8 + i * 0.4;
    for (const side of [-1, 1]) add(body, new THREE.ConeGeometry(0.08, 0.32, 4), bone, x, 0.02, side * 0.74, (side * Math.PI) / 2, 0, 0);
  }
  // the head, low and wide, with little horns at the back
  const head = new THREE.Group();
  head.position.set(1.15, -0.05, 0);
  body.add(head);
  add(head, new THREE.BoxGeometry(0.46, 0.28, 0.42), skin, 0.18, 0, 0);
  add(head, new THREE.BoxGeometry(0.2, 0.18, 0.3), skin, 0.46, -0.04, 0);
  const eyes = [];
  for (const side of [-1, 1]) {
    add(head, new THREE.ConeGeometry(0.06, 0.16, 4), bone, 0.02, 0.1, side * 0.22, side * 0.9, 0, 0);
    eyes.push(add(head, new THREE.BoxGeometry(0.05, 0.05, 0.04), eyeMat, 0.32, 0.06, side * 0.2));
  }
  // four stubby legs: they fold under him while he sleeps
  const legs = [];
  for (const [x, z] of [
    [0.6, 0.42],
    [0.6, -0.42],
    [-0.6, 0.45],
    [-0.6, -0.45],
  ]) {
    const leg = new THREE.Group();
    leg.position.set(x, 0.5, z);
    obj.add(leg);
    add(leg, new THREE.CylinderGeometry(0.15, 0.17, 0.5, 6), skin, 0, -0.25, 0);
    legs.push(leg);
  }
  // the tail, in two pivoting pieces, ending in a bony club
  const tail = new THREE.Group();
  tail.position.set(-1.05, 0.0, 0);
  body.add(tail);
  add(tail, new THREE.CylinderGeometry(0.1, 0.24, 0.8, 6), skin, -0.4, 0, 0, 0, 0, Math.PI / 2);
  const tail2 = new THREE.Group();
  tail2.position.set(-0.78, 0, 0);
  tail.add(tail2);
  add(tail2, new THREE.CylinderGeometry(0.06, 0.1, 0.6, 6), skin, -0.3, 0, 0, 0, 0, Math.PI / 2);
  add(tail2, new THREE.SphereGeometry(0.2, 8, 6).scale(1.2, 0.8, 1.3), bone, -0.66, 0, 0);
  for (const side of [-1, 1]) add(tail2, new THREE.SphereGeometry(0.11, 6, 5), bone, -0.66, 0, side * 0.2);

  // Zzz drifting up while he sleeps
  const zs = [0, 1, 2].map((k) => {
    const z = textSprite('z', { color: '#d8e2f0', font: '700 96px Cinzel, serif', h: 0.3 + k * 0.08 });
    z.material.transparent = true;
    z.material.depthWrite = false;
    obj.add(z);
    return { z, ph: k / 3 };
  });
  // a little "!" when he wakes
  const bang = textSprite('!', { color: '#ffd27a', font: '700 120px Cinzel, serif', h: 0.38 });
  bang.material.transparent = true;
  bang.material.opacity = 0;
  bang.position.set(1.3, 1.6, 0);
  obj.add(bang);

  let t = Math.random() * 10;
  let awake = 0; // 0 asleep … 1 standing
  let wantAwake = false;
  let farFor = 0;
  let bangT = 0;
  const local = new THREE.Vector3();
  const update = (dt) => {
    t += dt;
    // is the player close?
    const p = getPlayer && getPlayer();
    let lookY = 0;
    if (p) {
      local.set(p.x, 0, p.z);
      obj.worldToLocal(local);
      const d = Math.hypot(local.x, local.z);
      if (d < WAKE_R) {
        if (!wantAwake) bangT = 1.2; // just woke up
        wantAwake = true;
        farFor = 0;
      } else if (d > SLEEP_R) {
        farFor += dt;
        if (farFor > 3) wantAwake = false;
      }
      // turn his head towards the player (only so far)
      lookY = THREE.MathUtils.clamp(Math.atan2(-local.z, local.x - 1.2), -0.8, 0.8);
    }
    awake += ((wantAwake ? 1 : 0) - awake) * Math.min(1, dt * (wantAwake ? 2.5 : 0.8));
    const a = awake;
    const ease = a * a * (3 - 2 * a);

    // body: low on the ground asleep, up on his legs awake
    body.position.y = 0.32 + 0.3 * ease;
    const breath = a < 0.5 ? Math.sin(t * 0.9) * 0.05 : Math.sin(t * 1.4) * 0.025; // slow, deep breaths asleep
    body.scale.y = 1 + breath;
    for (const leg of legs) {
      leg.scale.y = 0.35 + 0.65 * ease;
      leg.position.y = 0.18 + 0.32 * ease;
    }
    // head: resting on the ground asleep; awake, it grazes now and then and watches the player
    const graze = Math.max(0, Math.sin(t * 0.35)) ** 3 * (p ? 0.3 : 1);
    head.rotation.z = -0.32 * (1 - ease) - graze * 0.4 * ease;
    head.rotation.y = lookY * ease + Math.sin(t * 0.5) * 0.08 * ease;
    // eyes shut asleep, open awake (with a blink now and then)
    const blink = Math.sin(t * 2.3) > 0.97 ? 0.15 : 1;
    for (const e of eyes) e.scale.y = 0.15 + 0.85 * ease * blink;
    // tail: curled round him asleep, swaying awake
    tail.rotation.y = 0.75 * (1 - ease) + Math.sin(t * 0.7) * 0.25 * ease;
    tail2.rotation.y = 0.6 * (1 - ease) + Math.sin(t * 0.7 - 0.8) * 0.3 * ease;
    // Zzz rise and fade while asleep
    for (const { z, ph } of zs) {
      const u = (t * 0.35 + ph) % 1;
      z.position.set(1.35 + u * 0.4, 0.75 + u * 1.1, Math.sin(u * 6 + ph * 5) * 0.15);
      z.material.opacity = Math.sin(u * Math.PI) * 0.85 * (1 - ease);
    }
    // the "!" pops up for a moment when he wakes
    if (bangT > 0) bangT -= dt;
    bang.material.opacity = Math.max(0, Math.min(1, bangT * 2)) * (bangT < 1.2 ? 1 : 0);
    bang.position.y = 1.55 + Math.max(0, bangT - 0.9) * 0.6;
  };
  return { obj, head, update };
}

// ---------------- Nibbles the shark ----------------
export function makeShark() {
  const root = new THREE.Group();
  const core = new THREE.Group();
  root.add(core);
  const grey = lam(0x7f93a3);
  const greyDk = lam(0x5d6f80);
  const cream = lam(0xe6dfc8);
  const eyeMat = basic(0x0c0a10);
  const shine = basic(0xffffff);
  const mouthMat = basic(0x5a1a26);
  const toothMat = basic(0xf6f2e8);
  // built standing: head to +Z, tail to -Z, core origin at the middle of the body

  // ---- body and belly ----
  part(core, new THREE.SphereGeometry(1, 10, 8), grey).scale.set(0.27, 0.25, 0.36);
  part(core, new THREE.SphereGeometry(1, 8, 6), cream, 0, -0.08, 0.04).scale.set(0.22, 0.19, 0.3);

  // gills: three slits on each side
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const g = part(core, new THREE.BoxGeometry(0.012, 0.12, 0.025), greyDk, s * 0.25, 0.0, 0.12 - i * 0.045);
      g.rotation.y = s * 0.3;
    }
  }

  // ---- head: big round face, cream jaw, toothy smile, shiny eyes ----
  const head = new THREE.Group();
  head.position.set(0, 0.04, 0.26);
  core.add(head);
  part(head, new THREE.SphereGeometry(0.23, 10, 8), grey).scale.set(1.05, 0.9, 0.9);
  part(head, new THREE.SphereGeometry(0.19, 9, 7), cream, 0, -0.08, 0.07).scale.set(1.05, 0.65, 0.85);

  // smile: short dark segments following the curve of the jaw, rising at the corners, with teeth
  for (let i = -2; i <= 2; i++) {
    const x = i * 0.042;
    const y = -0.05 + i * i * 0.007;
    const zz = 0.07 + 0.16 * Math.sqrt(Math.max(0, 1 - (x / 0.2) ** 2 - 0.06)) - 0.004;
    const seg = part(head, new THREE.BoxGeometry(0.046, 0.04, 0.02), mouthMat, x, y, zz, false);
    seg.rotation.y = Math.asin(Math.min(1, x / 0.2)) * 0.8;
    seg.rotation.z = i * 0.12;
    const top = part(head, new THREE.ConeGeometry(0.012, 0.026, 3), toothMat, x, y + 0.01, zz + 0.008, false);
    top.rotation.x = Math.PI; // upper teeth point down
    if (i !== 0) part(head, new THREE.ConeGeometry(0.01, 0.02, 3), toothMat, x, y - 0.014, zz + 0.008, false); // lower teeth
  }
  for (const s of [-1, 1]) {
    // big glossy eyes with a white highlight
    part(head, new THREE.SphereGeometry(0.055, 8, 6), eyeMat, s * 0.14, 0.04, 0.15, false);
    part(head, new THREE.SphereGeometry(0.015, 5, 4), shine, s * 0.14 + 0.012, 0.065, 0.195, false);
    // nostrils
    part(head, new THREE.BoxGeometry(0.02, 0.008, 0.01), greyDk, s * 0.045, 0.0, 0.21, false);
  }

  // ---- fins ----
  const dorsal = part(core, new THREE.ConeGeometry(0.13, 0.34, 4), grey, 0, 0.32, -0.04);
  dorsal.scale.x = 0.25;
  dorsal.rotation.x = -0.5; // swept back
  const dorsal2 = part(core, new THREE.ConeGeometry(0.05, 0.12, 4), grey, 0, 0.21, -0.3);
  dorsal2.scale.x = 0.25;
  dorsal2.rotation.x = -0.5;
  for (const s of [-1, 1]) {
    // pectoral fins sticking out, down and back
    const pf = part(core, new THREE.ConeGeometry(0.07, 0.24, 4), grey, s * 0.27, -0.07, 0.06);
    pf.scale.x = 0.3;
    pf.rotation.set(0, s * 0.5, s * -(Math.PI / 2 + 0.4));
  }

  // ---- tail: tapering stock and a two-lobed fin, on a pivot so it can wag ----
  const tail = new THREE.Group();
  tail.position.set(0, 0.02, -0.28);
  core.add(tail);
  part(tail, new THREE.ConeGeometry(0.13, 0.34, 6), grey, 0, 0, -0.14).rotation.x = -Math.PI / 2;
  const upper = part(tail, new THREE.ConeGeometry(0.07, 0.3, 4), grey, 0, 0.1, -0.32);
  upper.scale.x = 0.25;
  upper.rotation.x = -0.6; // up and back
  const lower = part(tail, new THREE.ConeGeometry(0.06, 0.2, 4), cream, 0, -0.07, -0.3);
  lower.scale.x = 0.25;
  lower.rotation.x = Math.PI + 0.6; // down and back

  // ---- four stubby legs with little toes, pivoted at the hip ----
  const legs = [];
  for (const [s, lz] of [[-1, 0.15], [1, 0.15], [-1, -0.15], [1, -0.15]]) {
    const g = new THREE.Group();
    g.position.set(s * 0.14, -0.15, lz);
    core.add(g);
    part(g, new THREE.CylinderGeometry(0.065, 0.055, 0.16, 6), grey, 0, -0.08, 0);
    part(g, new THREE.BoxGeometry(0.12, 0.05, 0.14), greyDk, 0, -0.17, 0.02); // foot
    for (const k of [-1, 0, 1]) part(g, new THREE.BoxGeometry(0.025, 0.03, 0.03), greyDk, k * 0.035, -0.18, 0.1); // toes
    legs.push(g);
  }
  const STAND_Y = 0.35; // feet on the ground
  return { root, core, head, tail, legs, STAND_Y };
}

// ---------------- Tank ----------------
export function makeTank() {
  const root = new THREE.Group();

  const teal = lam(0x1f5363);
  const cream = lam(0xe5d3b3);
  const padBrown = lam(0x8c6244);
  const clawMat = lam(0xf2efe9);
  const maskBlue = lam(0x3b4885);
  const maskRed = lam(0xa83232);
  const dark = basic(0x14120c);

  // ---- torso: big, round, low-poly sitting body + cream belly ----
  const body = new THREE.Group();
  body.position.y = 1.05;
  root.add(body);

  const torso = part(body, new THREE.IcosahedronGeometry(1.15, 1), teal);
  torso.scale.set(1.05, 0.95, 0.95);

  const belly = part(body, new THREE.IcosahedronGeometry(0.95, 1), cream, 0, -0.05, 0.34);
  belly.scale.set(0.92, 0.88, 0.72);

  // ---- head: tucked into the shoulders with pointed ears & tiny fangs ----
  const head = new THREE.Group();
  head.position.set(0, 1.15, 0.12);
  body.add(head);

  const cranium = part(head, new THREE.IcosahedronGeometry(0.68, 1), teal);
  cranium.scale.set(1.08, 0.92, 0.95);

  const face = part(head, new THREE.IcosahedronGeometry(0.56, 1), cream, 0, -0.1, 0.24);
  face.scale.set(1.02, 0.8, 0.78);

  // pointed ears
  for (const s of [-1, 1]) {
    const ear = part(head, new THREE.ConeGeometry(0.22, 0.42, 4), teal, s * 0.42, 0.52, -0.02);
    ear.rotation.z = -s * 0.35;
    ear.rotation.y = s * 0.4;
  }

  // flat mouth & two tiny upward fangs
  part(head, new THREE.BoxGeometry(0.32, 0.018, 0.02), dark, 0, -0.22, 0.68, false);
  for (const s of [-1, 1]) {
    part(head, new THREE.ConeGeometry(0.025, 0.06, 4), clawMat, s * 0.11, -0.19, 0.67, false);
  }

  // ---- sleep mask: blue visor, strap around the head, and red eye-patches ----
  const mask = new THREE.Group();
  mask.position.set(0, 0.08, 0.18);
  head.add(mask);

  const visor = part(mask, new THREE.BoxGeometry(0.92, 0.28, 0.24), maskBlue, 0, 0, 0.38);
  visor.scale.set(1, 1, 0.8);
  // strap wrapping around the back of the head
  part(mask, new THREE.CylinderGeometry(0.66, 0.66, 0.09, 12, 1, true), maskBlue, 0, 0.02, -0.18);

  for (const s of [-1, 1]) {
    const patch = part(mask, new THREE.BoxGeometry(0.22, 0.1, 0.08), maskRed, s * 0.23, 0.01, 0.48);
    patch.rotation.y = s * 0.15;
  }

  // ---- arms: resting on the sides of his belly, with small white claws ----
  for (const s of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(s * 0.95, 0.25, 0.25);
    arm.rotation.set(0.45, s * 0.25, s * 0.55);
    body.add(arm);

    const limb = part(arm, new THREE.IcosahedronGeometry(0.42, 1), teal);
    limb.scale.set(0.75, 1.35, 0.8);

    for (const k of [-1, 0, 1]) {
      const claw = part(arm, new THREE.ConeGeometry(0.035, 0.11, 4), clawMat, k * 0.1, -0.55, 0.15 + Math.abs(k) * -0.02);
      claw.rotation.x = Math.PI - 0.3;
    }
  }

  // ---- feet: big round soles facing forward with brown pads & 3 claws each ----
  for (const s of [-1, 1]) {
    const foot = new THREE.Group();
    foot.position.set(s * 0.82, 0.42, 0.85);
    foot.rotation.set(-0.2, s * 0.35, 0);
    root.add(foot);

    const sole = part(foot, new THREE.IcosahedronGeometry(0.46, 1), cream);
    sole.scale.set(1, 1.05, 0.55);

    const pad = part(foot, new THREE.CylinderGeometry(0.22, 0.22, 0.04, 10), padBrown, 0, -0.05, 0.24);
    pad.rotation.x = Math.PI / 2;

    for (const k of [-1, 0, 1]) {
      const claw = part(foot, new THREE.ConeGeometry(0.055, 0.16, 4), clawMat, k * 0.16, 0.44, 0.05);
      claw.rotation.x = 0.2;
      claw.rotation.z = -k * 0.2;
    }
  }

  // ground shadow
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(1.55, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  root.add(shadow);
  return { root, body, head };
}

// ---------------- the spider guardian ----------------
export function makeSpiderBot() {
  const SCALE = 1.2;

  const red = lam(0xd62839);
  const blue = lam(0x23438e);
  const gunmetal = lam(0x4a4d52);
  const darkMetal = lam(0x282a2e);
  const RED_EYE = new THREE.Color(0xff2a2a);
  const AMBER = new THREE.Color(0xffa030);

  const bot = new THREE.Group();
  bot.scale.setScalar(SCALE);
  const BODY_Y = 0.62;
  const body = new THREE.Group();
  body.position.y = BODY_Y;
  bot.add(body);

  // abdomen: segmented red drum with dark metal bands and small dorsal spikes
  const abd = part(body, new THREE.CylinderGeometry(0.32, 0.38, 0.48, 8), red, 0, 0.08, -0.42);
  abd.rotation.x = Math.PI / 2 - 0.25;
  part(body, new THREE.TorusGeometry(0.36, 0.03, 4, 8), darkMetal, 0, 0.12, -0.3).rotation.x = -0.25;
  part(body, new THREE.TorusGeometry(0.32, 0.028, 4, 8), darkMetal, 0, 0.02, -0.56).rotation.x = -0.25;
  for (const s of [-1, 1]) {
    part(body, new THREE.ConeGeometry(0.032, 0.12, 4), gunmetal, s * 0.13, 0.36, -0.34).rotation.x = -0.3;
    part(body, new THREE.ConeGeometry(0.028, 0.1, 4), gunmetal, s * 0.11, 0.32, -0.48).rotation.x = -0.35;
  }

  // head / thorax: angular blue armor with a gunmetal top plate
  part(body, new THREE.CylinderGeometry(0.24, 0.28, 0.34, 6), blue, 0, 0.02, 0.12).rotation.x = Math.PI / 2;
  part(body, new THREE.BoxGeometry(0.2, 0.06, 0.36), gunmetal, 0, 0.18, 0.12);

  // central glowing red eye + two smaller side eyes on each cheek
  const eyeMat = basic(0xff2a2a);
  part(body, new THREE.CylinderGeometry(0.075, 0.075, 0.05, 10), gunmetal, 0, 0.02, 0.34).rotation.x = Math.PI / 2;
  part(body, new THREE.CircleGeometry(0.055, 10), eyeMat, 0, 0.02, 0.37, false);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 2; k++) {
      part(body, new THREE.CylinderGeometry(0.032, 0.032, 0.04, 8), gunmetal, s * (0.14 + k * 0.07), 0.04 + k * 0.02, 0.31 - k * 0.05).rotation.x = Math.PI / 2;
      part(body, new THREE.SphereGeometry(0.022, 6, 4), eyeMat, s * (0.14 + k * 0.07), 0.04 + k * 0.02, 0.33 - k * 0.05, false);
    }
  }

  // sharp gunmetal mandibles with red collars
  const mand = [-1, 1].map((s) => {
    const pv = new THREE.Group();
    pv.position.set(s * 0.1, -0.09, 0.32);
    body.add(pv);
    part(pv, new THREE.CylinderGeometry(0.028, 0.028, 0.05, 6), red, 0, -0.02, 0.03).rotation.x = Math.PI / 2 + 0.5;
    part(pv, new THREE.ConeGeometry(0.026, 0.22, 4), gunmetal, 0, -0.07, 0.1).rotation.x = Math.PI / 2 + 0.6;
    return pv;
  });

  const eyeLight = new THREE.PointLight(0xff2a2a, 2.2, 4, 2);
  eyeLight.position.set(0, 0.03, 0.52);
  body.add(eyeLight);

  // scanning beam
  const beam = new THREE.Group();
  beam.position.set(0, 0.02, 0.38);
  body.add(beam);
  const beamMesh = new THREE.Mesh(
    new THREE.ConeGeometry(0.3, 1.6, 10, 1, true).translate(0, -0.8, 0),
    new THREE.MeshBasicMaterial({ color: 0xff2a2a, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  );
  beam.add(beamMesh);

  // eight angular legs: gunmetal hip, red femur, gear-disc knee, tapering blue tibia
  const BASE = [
    [0.86, 0.74],
    [1.02, 0.28],
    [1.02, -0.22],
    [0.86, -0.68],
  ];
  const legs = [];
  for (let i = 0; i < 4; i++)
    for (const s of [-1, 1]) {
      part(body, new THREE.SphereGeometry(0.055, 6, 4), gunmetal, s * 0.22, -0.02, 0.24 - i * 0.13);
      legs.push({
        i,
        s,
        group: (i + (s > 0 ? 1 : 0)) % 2,
        femur: limb(bot, 0.05, 0.042, red),
        tibia: limb(bot, 0.042, 0.012, blue),
        knee: part(bot, new THREE.CylinderGeometry(0.065, 0.065, 0.06, 10), darkMetal),
      });
    }

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.85, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  bot.add(shadow);
  return { red, RED_EYE, AMBER, bot, BODY_Y, body, eyeMat, mand, eyeLight, beam, beamMesh, BASE, legs };
}

// ---------------- the cats ----------------
// sitting up (default), curled into a loaf (asleep), or standing on all fours (stand)
export function makeCat({ fur, white = null, stripe = null, loaf = false, stand = false, eyes = 0xc8e060, nose = 0xd88a90 }) {
  const g = new THREE.Group();
  const F = lam(fur);
  const W = white ? lam(white) : F;
  const eye = basic(eyes);
  const head = new THREE.Group();
  g.add(head);
  let body;
  if (stand) {
    body = part(g, new THREE.SphereGeometry(1, 9, 7), F, 0, 0.27, -0.02);
    body.scale.set(0.13, 0.12, 0.25);
    part(g, new THREE.SphereGeometry(1, 7, 5), W, 0, 0.3, 0.18).scale.set(0.1, 0.11, 0.1); // chest
    for (const [x, z] of [[-0.065, 0.15], [0.065, 0.15], [-0.07, -0.16], [0.07, -0.16]]) {
      part(g, new THREE.CylinderGeometry(0.03, 0.026, 0.22, 5), F, x, 0.11, z);
      part(g, new THREE.SphereGeometry(0.032, 6, 4), W, x, 0.02, z + 0.015);
    }
    head.position.set(0, 0.42, 0.29);
  } else if (!loaf) {
    body = part(g, new THREE.SphereGeometry(1, 9, 7), F, 0, 0.2, 0);
    body.scale.set(0.15, 0.21, 0.17);
    part(g, new THREE.SphereGeometry(1, 9, 7), F, 0, 0.1, -0.04).scale.set(0.17, 0.12, 0.19);
    part(g, new THREE.SphereGeometry(1, 7, 5), W, 0, 0.25, 0.1).scale.set(0.09, 0.13, 0.08);
    for (const s of [-1, 1]) {
      part(g, new THREE.CylinderGeometry(0.03, 0.03, 0.18, 5), F, s * 0.06, 0.1, 0.11);
      part(g, new THREE.SphereGeometry(0.035, 6, 4), W, s * 0.06, 0.02, 0.13);
    }
    head.position.set(0, 0.47, 0.05);
  } else {
    body = part(g, new THREE.SphereGeometry(1, 9, 7), F, 0, 0.12, 0);
    body.scale.set(0.16, 0.12, 0.25);
    head.position.set(0, 0.17, 0.22);
  }
  part(head, new THREE.SphereGeometry(0.115, 9, 7), F).scale.set(1.05, 0.95, 1);
  part(head, new THREE.SphereGeometry(0.055, 7, 5), W, 0, -0.035, 0.09).scale.set(1.2, 0.8, 0.8);
  part(head, new THREE.BoxGeometry(0.025, 0.018, 0.015), lam(nose), 0, -0.01, 0.13, false);
  for (const s of [-1, 1]) {
    const ear = part(head, new THREE.ConeGeometry(0.045, 0.09, 4), F, s * 0.065, 0.1, -0.01);
    ear.rotation.z = -s * 0.3;
    if (loaf) part(head, new THREE.BoxGeometry(0.035, 0.008, 0.01), basic(0x1a1008), s * 0.042, 0.01, 0.105, false);
    else part(head, new THREE.BoxGeometry(0.03, 0.022, 0.01), eye, s * 0.042, 0.015, 0.105, false);
  }
  if (stripe)
    for (let i = 0; i < 3; i++) {
      const st = part(g, new THREE.BoxGeometry(loaf ? 0.2 : 0.24, 0.015, 0.035), lam(stripe), 0, loaf ? 0.238 : 0.38 - i * 0.07, loaf ? -0.1 + i * 0.09 : -0.08);
      if (!loaf) st.scale.x = 1 - i * 0.12;
    }
  // the tail curls round the body
  const tail = new THREE.Group();
  g.add(tail);
  const n = 7;
  if (stand) {
    // straight out behind, then up and over at the tip
    tail.position.set(0, 0.3, -0.25);
    for (let i = 0; i < 9; i++) {
      const u = i / 8;
      part(tail, new THREE.SphereGeometry(0.034 - i * 0.0015, 6, 4), F, Math.sin(u * 2) * 0.04, Math.sin(u * 1.6) * 0.12 - 0.04 + u * u * 0.1, -u * 0.36);
    }
    return { g, head, body, tail };
  }
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 - 0.2 + (i / (n - 1)) * (loaf ? 2.4 : 2.0);
    const rr = loaf ? 0.22 : 0.2;
    part(tail, new THREE.SphereGeometry(0.036 - i * 0.002, 6, 4), i > n - 3 && white && !loaf ? W : F, Math.cos(a) * rr, 0.04 + (loaf ? 0.04 : i * 0.01), Math.sin(a) * rr);
  }
  return { g, head, body, tail };
}

// ============================================================================================
// Autumn, the dragon and Akhilesh (from Akhilesh's own concept art, December 2026)
// ============================================================================================

// the cracked, bone-white mask Autumn and Akhilesh share: long and narrow, a ridge of a nose,
// small slanted eye holes. eyes = [right, left] materials; cracks = [x, y, rotation, length]
function crackedMask(add, head, M, eyes, cracks) {
  add(head, new THREE.SphereGeometry(0.15, 8, 6), M.void, 0, -0.01, 0); // the dark inside of the hood
  const face = add(head, new THREE.CylinderGeometry(0.122, 0.062, 0.34, 8, 1, false, -Math.PI / 2, Math.PI), M.mask, 0, -0.03, 0.07);
  face.scale.z = 0.95;
  face.rotation.x = -0.05;
  const nose = add(head, new THREE.OctahedronGeometry(0.05, 0), M.maskShade, 0, -0.035, 0.18);
  nose.scale.set(0.45, 2.3, 0.55);
  for (const s of [-1, 1]) {
    const hollow = add(head, new THREE.BoxGeometry(0.05, 0.12, 0.02), M.maskShade, s * 0.058, -0.085, 0.13);
    hollow.rotation.set(-0.15, s * 0.6, s * 0.12); // cheek planes
    const eye = add(head, new THREE.BoxGeometry(0.06, 0.026, 0.02), eyes[s < 0 ? 0 : 1], s * 0.05, 0.035, 0.17);
    eye.rotation.set(0, s * 0.4, s * 0.3);
    eye.castShadow = false;
  }
  for (const [x, y, rz, l] of cracks) {
    const c = add(head, new THREE.BoxGeometry(0.006, l, 0.01), M.void, x, y, 0.185 - Math.abs(x) * 0.5);
    c.rotation.z = rz;
    c.castShadow = false;
  }
}

// ---------------- Autumn: the masked wanderer by the fire ----------------
// A hooded traveller in a cracked bone-white mask: a long, patched, ragged grey coat over a grey
// tunic, a layered tattered capelet and scarf, a leather strap across the chest, a satchel and
// pouches, a small silver pendant, dark trousers and folded leather boots. Bare hands.
// Same skeleton as the Wanderer, so Player and every pose in campLife.js and trials.js fit him.
export function buildAutumn(look = LOOKS.autumn) {
  const L = { ...LOOKS.autumn, ...look };
  const { root, body, torso, head, legs, arms, add } = skeleton();
  const D = { side: THREE.DoubleSide };
  const M = {
    cloth: mat(L.cloth, D),
    clothDark: mat(L.clothDark, D),
    patch: mat(L.patch, D),
    patch2: mat(L.patch2, D),
    tunic: mat(L.tunic, D),
    scarf: mat(L.scarf, D),
    trousers: mat(L.trousers),
    leather: mat(L.leather),
    leatherDark: mat(L.leatherDark),
    boots: mat(L.boots),
    skin: mat(L.skin),
    mask: mat(L.mask),
    maskShade: mat(L.maskShade),
    metal: mat(L.metal),
    void: mat(0x050506),
  };

  // ---- legs: dark trousers with a knee patch, tall boots with folded, ragged cuffs ----
  legs.forEach((pivot, i) => {
    const s = i ? 1 : -1;
    add(pivot, new THREE.BoxGeometry(0.17, 0.38, 0.19), M.trousers, 0, -0.19, 0);
    add(pivot, new THREE.BoxGeometry(0.12, 0.1, 0.02), i ? M.patch : M.patch2, s * 0.01, -0.33, 0.1);
    add(pivot, new THREE.CylinderGeometry(0.1, 0.092, 0.34, 7), M.boots, 0, -0.55, 0.01);
    add(pivot, tatter(new THREE.CylinderGeometry(0.118, 0.115, 0.12, 8, 1, true), 0.05, 4 + i), M.boots, 0, -0.38, 0.01);
    add(pivot, new THREE.CylinderGeometry(0.104, 0.104, 0.03, 7), M.leatherDark, 0, -0.62, 0.01); // strap
    add(pivot, new THREE.BoxGeometry(0.03, 0.04, 0.02), M.metal, s * 0.07, -0.62, 0.07); // its buckle
    add(pivot, new THREE.BoxGeometry(0.19, 0.11, 0.28), M.boots, 0, -0.75, 0.05); // foot
    add(pivot, new THREE.BoxGeometry(0.2, 0.03, 0.29), M.leatherDark, 0, -0.8, 0.05); // sole
  });

  // ---- torso: grey tunic, crossed collar, pendant, belt, strap, pouches ----
  add(torso, new THREE.CylinderGeometry(0.21, 0.24, 0.62, 8), M.tunic, 0, 0.33, 0);
  for (const s of [-1, 1]) {
    const lap = add(torso, new THREE.BoxGeometry(0.035, 0.3, 0.02), M.clothDark, s * 0.06, 0.5, 0.22);
    lap.rotation.z = s * 0.45; // the crossed V of the collar
  }
  add(torso, new THREE.TorusGeometry(0.09, 0.006, 3, 10, Math.PI), M.leatherDark, 0, 0.56, 0.2).rotation.z = Math.PI; // cord
  const pend = add(torso, new THREE.OctahedronGeometry(0.04, 0), M.metal, 0, 0.44, 0.24);
  pend.scale.set(0.9, 1.4, 0.4);
  // tunic skirt below the belt, ragged
  add(torso, tatter(new THREE.CylinderGeometry(0.24, 0.27, 0.34, 10, 1, true), 0.12, 6), M.tunic, 0, -0.12, 0);
  // belt, buckle and the loose end hanging down the front
  add(torso, new THREE.CylinderGeometry(0.255, 0.255, 0.07, 8), M.leather, 0, 0.1, 0);
  add(torso, new THREE.BoxGeometry(0.08, 0.07, 0.03), M.metal, 0.02, 0.1, 0.25);
  add(torso, new THREE.BoxGeometry(0.04, 0.24, 0.02), M.leather, 0.03, -0.06, 0.26);
  const tip = add(torso, new THREE.ConeGeometry(0.025, 0.06, 4), M.metal, 0.03, -0.2, 0.26);
  tip.rotation.z = Math.PI;
  // a second, looser belt slung low
  const low = add(torso, new THREE.CylinderGeometry(0.265, 0.265, 0.05, 8), M.leatherDark, 0, 0.02, 0);
  low.rotation.z = -0.14;
  // the strap across the chest, from the right shoulder to the left hip, with two buckles
  const strap = add(torso, new THREE.BoxGeometry(0.06, 0.62, 0.025), M.leather, 0.02, 0.38, 0.235);
  strap.rotation.z = -0.62;
  add(strap, new THREE.BoxGeometry(0.075, 0.045, 0.02), M.metal, 0, 0.14, 0.012);
  add(strap, new THREE.BoxGeometry(0.075, 0.045, 0.02), M.metal, 0, -0.06, 0.012);
  // a strap down the right side to the satchel
  add(torso, new THREE.BoxGeometry(0.05, 0.5, 0.025), M.leather, -0.2, 0.36, 0.17).rotation.y = -0.6;
  const satchel = add(torso, new THREE.BoxGeometry(0.15, 0.15, 0.08), M.leather, -0.25, 0.03, 0.17);
  satchel.rotation.y = -0.7;
  add(satchel, new THREE.BoxGeometry(0.155, 0.07, 0.085), M.leatherDark, 0, 0.045, 0.003);
  add(satchel, new THREE.BoxGeometry(0.02, 0.03, 0.01), M.metal, 0, 0.02, 0.046);
  const pouch = add(torso, new THREE.BoxGeometry(0.1, 0.12, 0.07), M.leather, 0.23, 0.06, 0.15);
  pouch.rotation.y = 0.7;
  add(pouch, new THREE.BoxGeometry(0.105, 0.04, 0.075), M.leatherDark, 0, 0.045, 0.003);

  // ---- the long coat: open at the front, falling to mid-shin, torn and patched ----
  const C0 = Math.PI * 0.17;
  const coatGeo = tatter(new THREE.CylinderGeometry(0.27, 0.5, 1.15, 16, 3, true, C0, Math.PI * 2 - C0 * 2), 0.26, 9);
  const coat = mesh(coatGeo, M.cloth, 0, 0.1, -0.01);
  torso.add(coat);
  const lining = mesh(new THREE.CylinderGeometry(0.26, 0.48, 1.05, 16, 1, true, C0 + 0.05, Math.PI * 2 - C0 * 2 - 0.1), M.clothDark, 0, 0.04, 0);
  coat.add(lining);
  // patches: [angle round the coat (0 = front), height, w, h]
  for (const [a, y, w, h, k] of [[0.9, -0.2, 0.16, 0.14, 0], [2.4, 0.05, 0.18, 0.16, 1], [-1.2, -0.32, 0.14, 0.18, 0], [-2.6, -0.1, 0.2, 0.14, 1], [3.1, 0.25, 0.14, 0.12, 0], [1.6, 0.3, 0.12, 0.1, 1]]) {
    const r = 0.27 + (0.5 - 0.27) * ((0.575 - y) / 1.15) + 0.006;
    const p = add(coat, new THREE.BoxGeometry(w, h, 0.012), k ? M.patch : M.patch2, Math.sin(a) * r, y, Math.cos(a) * r);
    p.rotation.set(-0.19 * Math.cos(0), a, 0);
    p.rotation.order = 'YXZ';
    p.rotation.x = -0.2;
  }
  // the layered, tattered capelet over the shoulders
  add(torso, tatter(new THREE.CylinderGeometry(0.2, 0.43, 0.36, 12, 1, true), 0.12, 11), M.cloth, 0, 0.52, 0);
  add(torso, tatter(new THREE.CylinderGeometry(0.19, 0.4, 0.3, 12, 1, true, Math.PI * 0.5, Math.PI), 0.1, 12), M.patch2, 0, 0.47, -0.02);
  // the scarf, wound high round the neck
  add(torso, new THREE.CylinderGeometry(0.15, 0.24, 0.2, 10), M.scarf, 0, 0.68, 0.01);
  add(torso, tatter(new THREE.CylinderGeometry(0.2, 0.26, 0.16, 8, 1, true, -Math.PI * 0.4, Math.PI * 0.8), 0.07, 13), M.scarf, 0, 0.6, 0.02);

  // ---- head: a pointed hood round a cracked, bone-white mask ----
  crackedMask(add, head, M, [M.void, M.void], [[0.03, 0.1, 0.4, 0.06], [0.05, 0.0, -0.25, 0.06], [0.04, -0.08, 0.15, 0.09]]);
  const hood = add(head, new THREE.SphereGeometry(0.24, 10, 8, Math.PI * 0.78, Math.PI * 1.44), M.cloth, 0, 0.02, -0.01);
  hood.scale.set(1, 1.2, 1.1);
  add(head, new THREE.SphereGeometry(0.225, 10, 8, Math.PI * 0.78, Math.PI * 1.44), M.clothDark, 0, 0.02, -0.01).scale.set(0.97, 1.17, 1.07);
  const peak = add(head, new THREE.ConeGeometry(0.13, 0.26, 6), M.cloth, 0, 0.25, -0.06);
  peak.rotation.x = -0.35;

  // ---- arms: long ragged sleeves, a patch, bare hands ----
  arms.forEach((pivot, i) => {
    const s = i ? 1 : -1;
    add(pivot, new THREE.SphereGeometry(0.095, 7, 5), M.cloth, 0, -0.03, 0); // shoulder
    add(pivot, new THREE.CylinderGeometry(0.085, 0.075, 0.42, 7), M.cloth, 0, -0.24, 0);
    add(pivot, tatter(new THREE.CylinderGeometry(0.09, 0.098, 0.1, 8, 1, true), 0.05, 20 + i), M.cloth, 0, -0.43, 0);
    add(pivot, new THREE.BoxGeometry(0.1, 0.12, 0.02), M.patch, s * 0.02, -0.18, 0.08).rotation.y = s * 0.3;
    add(pivot, new THREE.BoxGeometry(0.075, 0.12, 0.09), M.skin, 0, -0.54, 0.01); // hand
    add(pivot, new THREE.BoxGeometry(0.025, 0.06, 0.03), M.skin, -s * 0.045, -0.53, 0.04); // thumb
  });

  return { root, body, torso, head, legs, arms, cloak: coat, light: null, core: null };
}

// ---------------- Akhilesh: the developer, at the very end ----------------
// A crowned knight in blackened plate with bronze edging under a deep-red hood, wearing the same
// cracked mask as Autumn: one eye burns orange, the other ice-blue. A rune split between fire and
// ice glows on the breastplate; clawed gauntlets, chain mail at the joints, a torn dark-red tabard.
// Behind him, two spirit dragons (fire and ice) and four spectral swords hang in the air (`aura`,
// animated by aura.update(t)). Same skeleton as the Wanderer, so Player fights with it unchanged.
export function buildAkhilesh(look = LOOKS.akhilesh) {
  const L = { ...LOOKS.akhilesh, ...look };
  const { root, body, torso, head, legs, arms, add } = skeleton();
  const D = { side: THREE.DoubleSide };
  const M = {
    steel: mat(L.steel),
    steelDark: mat(L.steelDark),
    trim: mat(L.trim),
    mail: mat(L.mail),
    cloth: mat(L.cloth, D),
    clothDark: mat(L.clothDark, D),
    leather: mat(L.leather),
    crown: mat(L.crown),
    mask: mat(L.mask),
    maskShade: mat(L.maskShade),
    void: mat(0x050506),
    fire: basic(L.fire),
    ice: basic(L.ice),
  };
  const rivet = (parent, x, y, z) => add(parent, new THREE.SphereGeometry(0.018, 4, 3), M.trim, x, y, z);

  // ---- legs: mail, plated thighs, spiked knee cops, greaves and pointed sabatons ----
  legs.forEach((pivot, i) => {
    const s = i ? 1 : -1;
    add(pivot, new THREE.BoxGeometry(0.18, 0.36, 0.2), M.mail, 0, -0.18, 0);
    add(pivot, new THREE.BoxGeometry(0.2, 0.24, 0.06), M.steel, 0, -0.15, 0.08);
    add(pivot, new THREE.BoxGeometry(0.21, 0.025, 0.07), M.trim, 0, -0.27, 0.08);
    const knee = add(pivot, new THREE.OctahedronGeometry(0.1, 0), M.steel, 0, -0.38, 0.07);
    knee.scale.set(1.1, 1, 0.8);
    rivet(pivot, 0, -0.38, 0.15);
    add(pivot, new THREE.CylinderGeometry(0.105, 0.09, 0.32, 6), M.steelDark, 0, -0.58, 0.01);
    add(pivot, new THREE.BoxGeometry(0.1, 0.26, 0.05), M.steel, 0, -0.57, 0.09); // shin plate
    add(pivot, new THREE.BoxGeometry(0.21, 0.11, 0.26), M.steelDark, 0, -0.75, 0.04);
    const toe = add(pivot, new THREE.ConeGeometry(0.1, 0.16, 4), M.steel, 0, -0.76, 0.22);
    toe.rotation.set(Math.PI / 2, Math.PI / 4, 0);
    toe.scale.set(1, 1, 0.55);
    const fin = add(pivot, new THREE.ConeGeometry(0.035, 0.13, 3), M.steel, s * 0.11, -0.4, 0.02);
    fin.rotation.z = -s * Math.PI / 2;
  });

  // ---- torso: breastplate with the fire-and-ice rune, mail, the belt and its emblem ----
  add(torso, new THREE.CylinderGeometry(0.22, 0.24, 0.6, 8), M.mail, 0, 0.32, 0);
  const chest = add(torso, new THREE.CylinderGeometry(0.31, 0.26, 0.52, 8), M.steel, 0, 0.42, 0.01);
  chest.scale.z = 0.86;
  const keel = add(torso, new THREE.OctahedronGeometry(0.15, 0), M.steelDark, 0, 0.38, 0.2);
  keel.scale.set(1, 1.4, 0.4);
  add(torso, new THREE.CylinderGeometry(0.21, 0.31, 0.035, 8), M.trim, 0, 0.67, 0).scale.z = 0.86;
  add(torso, new THREE.CylinderGeometry(0.265, 0.265, 0.035, 8), M.trim, 0, 0.17, 0).scale.z = 0.88;
  // the rune: a crown-like sigil, orange on his right, ice-blue on his left
  for (const s of [-1, 1]) {
    const m = s < 0 ? M.fire : M.ice;
    const g = (w, h, x, y, rz) => {
      const o = add(torso, new THREE.BoxGeometry(w, h, 0.012), m, s * x, y, 0.272);
      o.rotation.z = s * rz;
      o.castShadow = false;
      return o;
    };
    g(0.016, 0.22, 0.012, 0.42, 0); // the spine of the sigil
    g(0.016, 0.12, 0.06, 0.5, 0.5);
    g(0.016, 0.1, 0.1, 0.42, -0.4);
    g(0.016, 0.09, 0.05, 0.34, -0.6);
    g(0.06, 0.016, 0.07, 0.56, 0.2);
    // cracks of light running out from it
    g(0.01, 0.1, 0.15, 0.5, 1.1);
    g(0.01, 0.08, 0.12, 0.3, -1.0);
  }
  const core = add(torso, new THREE.OctahedronGeometry(0.035, 0), basic(0xfff0d0), 0, 0.42, 0.285);
  core.castShadow = false;
  // belt with a bronze emblem
  add(torso, new THREE.CylinderGeometry(0.28, 0.28, 0.08, 8), M.leather, 0, 0.11, 0).scale.z = 0.9;
  const emb = add(torso, new THREE.OctahedronGeometry(0.08, 0), M.trim, 0, 0.1, 0.25);
  emb.scale.set(1, 1.1, 0.35);
  add(torso, new THREE.BoxGeometry(0.04, 0.04, 0.02), M.steelDark, 0, 0.1, 0.28);
  // tassets
  for (const [x, ry] of [[-0.17, 0.45], [0.17, -0.45]]) {
    const plate = add(torso, new THREE.BoxGeometry(0.15, 0.22, 0.035), M.steel, x, -0.05, 0.2);
    plate.rotation.set(-0.1, ry, 0);
    add(plate, new THREE.BoxGeometry(0.16, 0.025, 0.04), M.trim, 0, -0.1, 0);
    rivet(plate, 0, 0.05, 0.02);
  }
  // torn dark-red tabard down the front, and the long ragged cloak behind
  add(torso, tatter(new THREE.CylinderGeometry(0.17, 0.22, 0.62, 8, 1, true, -Math.PI * 0.2, Math.PI * 0.4), 0.22, 31), M.cloth, 0, -0.22, 0).scale.z = 1.25;
  const C0 = Math.PI * 0.32;
  const cloak = mesh(tatter(new THREE.CylinderGeometry(0.3, 0.62, 1.25, 16, 3, true, C0, Math.PI * 2 - C0 * 2), 0.4, 33), M.cloth, 0, 0.08, -0.03);
  torso.add(cloak);
  cloak.add(mesh(new THREE.CylinderGeometry(0.29, 0.58, 1.1, 16, 1, true, C0 + 0.05, Math.PI * 2 - C0 * 2 - 0.1), M.clothDark, 0, 0.07, 0));
  // gorget
  add(torso, new THREE.CylinderGeometry(0.15, 0.24, 0.16, 8), M.steelDark, 0, 0.72, 0);

  // ---- head: red hood, the cracked mask with burning eyes, a spiked crown ----
  crackedMask(add, head, M, [M.fire, M.ice], [[-0.03, 0.1, -0.4, 0.07], [-0.055, -0.05, 0.3, 0.1], [0.05, -0.09, -0.2, 0.08]]);
  // a wisp of blue flame trailing back from the ice eye
  const wisp = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.16, 4), new THREE.MeshBasicMaterial({ color: L.ice, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  wisp.position.set(0.1, 0.06, 0.14);
  wisp.rotation.z = -1.25;
  head.add(wisp);
  const hood = add(head, new THREE.SphereGeometry(0.245, 10, 8, Math.PI * 0.78, Math.PI * 1.44), M.cloth, 0, 0.01, -0.01);
  hood.scale.set(1, 1.15, 1.1);
  add(head, new THREE.SphereGeometry(0.23, 10, 8, Math.PI * 0.78, Math.PI * 1.44), M.clothDark, 0, 0.01, -0.01).scale.set(0.97, 1.12, 1.07);
  // the crown: a band with five spikes, the middle one tallest
  const crown = new THREE.Group();
  crown.position.set(0, 0.2, 0.02);
  crown.rotation.x = -0.12;
  head.add(crown);
  add(crown, new THREE.CylinderGeometry(0.17, 0.18, 0.06, 10, 1, true), M.crown, 0, 0, 0);
  for (const [a, h] of [[0, 0.3], [0.55, 0.22], [-0.55, 0.22], [1.15, 0.16], [-1.15, 0.16], [2.2, 0.13], [-2.2, 0.13], [Math.PI, 0.13]]) {
    const sp = add(crown, new THREE.ConeGeometry(0.035, h, 4), M.crown, Math.sin(a) * 0.17, h / 2 + 0.02, Math.cos(a) * 0.17);
    sp.rotation.set(Math.cos(a) * 0.12, 0, -Math.sin(a) * 0.12);
  }
  add(crown, new THREE.OctahedronGeometry(0.025, 0), M.trim, 0, 0.0, 0.18);

  // ---- arms: three-plated pauldrons with rivets, mail, vambraces, clawed gauntlets ----
  arms.forEach((pivot, i) => {
    const s = i ? 1 : -1;
    add(pivot, new THREE.CylinderGeometry(0.075, 0.07, 0.42, 6), M.mail, 0, -0.22, 0);
    for (let k = 0; k < 3; k++) {
      const pad = add(pivot, new THREE.SphereGeometry(0.19 - k * 0.025, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.55), k ? M.steelDark : M.steel, s * (0.03 + k * 0.01), 0.02 - k * 0.075, 0);
      pad.rotation.z = -s * (0.3 + k * 0.08);
      add(pad, new THREE.TorusGeometry(0.17 - k * 0.025, 0.012, 3, 14), M.trim, 0, 0.055, 0).rotation.x = Math.PI / 2;
    }
    for (const a of [-0.6, 0, 0.6]) rivet(pivot, s * 0.12 + Math.sin(a) * 0.05, 0.06, Math.cos(a) * 0.1);
    add(pivot, new THREE.OctahedronGeometry(0.08, 0), M.steel, 0, -0.3, -0.02).scale.set(1, 1, 1.2); // elbow
    add(pivot, new THREE.CylinderGeometry(0.085, 0.072, 0.2, 6), M.steel, 0, -0.42, 0);
    for (const y of [-0.33, -0.51]) add(pivot, new THREE.CylinderGeometry(0.088, 0.088, 0.025, 6), M.trim, 0, y, 0);
    add(pivot, new THREE.BoxGeometry(0.12, 0.1, 0.13), M.steelDark, 0, -0.56, 0.01);
    for (let k = 0; k < 4; k++) {
      const claw = add(pivot, new THREE.ConeGeometry(0.016, 0.1, 4), M.steel, (k - 1.5) * 0.028, -0.65, 0.05);
      claw.rotation.x = Math.PI + 0.35;
    }
  });

  // ---- the aura: two spirit dragons and four spectral swords ----
  const aura = new THREE.Group();
  body.add(aura);
  const spirit = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const spirits = [];
  for (const s of [-1, 1]) {
    const col = s < 0 ? L.fire : L.ice;
    const Mx = spirit(col, 0.24);
    const Mb = spirit(col, 0.42);
    const g = new THREE.Group();
    g.position.set(s * 0.55, 1.75, -0.3);
    g.rotation.y = -s * 0.25;
    aura.add(g);
    // a roaring dragon head in profile, facing outward, on a curling neck of smoke: a flat
    // silhouette (it reads from the front and from the game's high camera), an outer glow and a
    // brighter core, plus a white eye
    const hd = new THREE.Group();
    hd.scale.set(s * 1.2, 1.2, 1.2); // drawn facing +x (outward on his left); mirrored for the right
    g.add(hd);
    const P = [
      [-0.05, -0.9], [-0.2, -0.5], [-0.1, -0.2], [-0.15, 0.05], // the back of the neck
      [-0.3, 0.12], [-0.08, 0.2], [-0.26, 0.38], [0.0, 0.34], // mane spikes
      [-0.14, 0.66], [0.1, 0.4], // a horn sweeping back
      [0.25, 0.42], [0.33, 0.47], [0.38, 0.38], // skull and brow
      [0.76, 0.3], [0.82, 0.24], [0.79, 0.19], // snout and nose
      [0.72, 0.19], [0.68, 0.13], [0.62, 0.18], [0.57, 0.12], [0.52, 0.17], // upper teeth
      [0.34, 0.1], // the corner of the mouth
      [0.42, 0.0], [0.46, 0.05], [0.51, -0.02], [0.56, 0.03], [0.61, -0.05], [0.68, -0.09], // lower teeth, jaw open
      [0.52, -0.17], [0.3, -0.14], // under the jaw
      [0.25, -0.3], [0.18, -0.2], [0.14, -0.43], [0.06, -0.35], // spikes down the throat
      [0.1, -0.6], [0.03, -0.9],
    ];
    for (const [sc, mm, z] of [[1, Mx, 0], [0.82, Mb, 0.02]]) {
      const sh = new THREE.Shape();
      P.forEach(([x, y], k) => (k ? sh.lineTo : sh.moveTo).call(sh, x * sc + 0.08 * (1 - sc), y * sc + 0.1 * (1 - sc)));
      const o = new THREE.Mesh(new THREE.ShapeGeometry(sh), mm);
      o.position.z = z;
      hd.add(o);
    }
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.025, 0.01), basic(0xffffff));
    eye.position.set(0.36, 0.33, 0.04);
    eye.rotation.z = -0.3;
    hd.add(eye);
    // two swords below it, blades down and outward
    for (let k = 0; k < 2; k++) {
      const sw = new THREE.Group();
      sw.position.set(s * (0.15 + k * 0.05), -0.75 - k * 0.35, 0.05);
      sw.rotation.z = -s * (1.05 + k * 0.25);
      g.add(sw);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.012), Mb);
      blade.position.y = 0.27;
      sw.add(blade);
      const pt = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 4), Mb);
      pt.position.y = 0.57;
      pt.scale.z = 0.3;
      sw.add(pt);
      sw.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.03), Mb));
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.12, 0.025), Mx);
      grip.position.y = -0.07;
      sw.add(grip);
    }
    const light = new THREE.PointLight(col, 3, 4, 1.6);
    light.position.set(0, -0.2, 0.2);
    g.add(light);
    spirits.push({ g, hd, light, Mx, Mb, base: g.position.clone(), s });
  }
  aura.update = (t) => {
    for (const p of spirits) {
      p.g.position.y = p.base.y + Math.sin(t * 1.3 + p.s) * 0.06;
      p.hd.rotation.z = Math.sin(t * 2.1 + p.s) * 0.06;
      const f = 0.85 + Math.sin(t * 9 + p.s * 2) * 0.08 + Math.sin(t * 23) * 0.05;
      p.Mx.opacity = 0.24 * f;
      p.Mb.opacity = 0.42 * f;
      p.light.intensity = 3 * f;
    }
    wisp.scale.y = 1 + Math.sin(t * 17) * 0.25;
  };

  return { root, body, torso, head, legs, arms, cloak, light: null, core, aura };
}

// ---------------- the Twin Dragon of the Last Watch ----------------
// Two heads on one armoured black body: the black head breathes fire (amber eyes, jaws open), the
// grey one is ice (pale-blue eyes). Spiked plates on the chest and shoulders, a row of bone spikes
// down the back and tail, torn bat wings with finger bones and a hook at each wrist.
// Built in the terrace's units (about 6 tall). Front is +Z. The neck segments and heads are left
// for the trial to place every frame (heads[i].neck, heads[i].g), as the old single head was.
export function makeTwinDragon() {
  const root = new THREE.Group();
  const M = {
    scale: lam(0x2e2d33),
    scaleDark: lam(0x1d1c21),
    plate: lam(0x45434b),
    plateDark: lam(0x34323a),
    bone: lam(0xb2a690),
    grey: lam(0x807f86),
    greyPale: lam(0xaaa9ad),
    wing: lam(0x4a3c3e, { side: THREE.DoubleSide }),
    wingBone: lam(0x242228),
    mouth: lam(0x5c1818),
  };
  const put = (parent, geo, m, x = 0, y = 0, z = 0) => part(parent, geo, m, x, y, z);
  const dodec = (parent, m, x, y, z, sx, sy, sz) => {
    const o = put(parent, new THREE.DodecahedronGeometry(1, 0), m, x, y, z);
    o.scale.set(sx, sy, sz);
    return o;
  };
  const spike = (parent, m, x, y, z, r, h, rx = 0, rz = 0) => {
    const o = put(parent, new THREE.ConeGeometry(r, h, 4), m, x, y, z);
    o.rotation.set(rx, 0, rz);
    return o;
  };

  // ---- body: plated chest, spiked shoulders, spikes down the spine ----
  const torso = dodec(root, M.scale, 0, 2.7, -0.2, 2.4, 1.9, 3.2);
  dodec(root, M.plate, 0, 2.3, 1.9, 1.8, 1.4, 1.2); // breastplate
  const band = put(root, new THREE.BoxGeometry(2.6, 0.4, 0.5), M.plateDark, 0, 2.0, 2.8);
  band.rotation.x = -0.3;
  for (const s of [-1, 1]) {
    const v = put(root, new THREE.BoxGeometry(1.6, 0.35, 0.4), M.plateDark, s * 0.6, 2.6, 2.75);
    v.rotation.set(-0.3, 0, s * -0.5); // the V across the chest
    dodec(root, M.plate, s * 1.9, 3.2, 1.3, 1.0, 0.85, 1.0); // pauldron
    spike(root, M.bone, s * 2.3, 3.9, 1.4, 0.18, 0.8, 0, -s * 0.6);
    spike(root, M.bone, s * 2.7, 3.3, 1.5, 0.15, 0.6, 0, -s * 1.1);
    spike(root, M.bone, s * 1.9, 2.4, 2.4, 0.14, 0.5, 1.2, 0);
  }
  for (let k = 0; k < 7; k++) spike(root, M.bone, 0, 4.5 - Math.abs(k - 2) * 0.12, 1.0 - k * 0.75, 0.22 - k * 0.012, 0.8 - k * 0.04, -0.35, 0);

  // ---- legs: armoured thighs, plated shins with spikes, clawed feet ----
  for (const [x, z, front] of [[-1.9, 1.9, 1], [1.9, 1.9, 1], [-1.8, -2.0, 0], [1.8, -2.0, 0]]) {
    const s = Math.sign(x);
    dodec(root, front ? M.plate : M.scale, x, 2.0, z, 0.9, 1.25, 1.0);
    const shin = put(root, new THREE.CylinderGeometry(0.42, 0.52, 1.8, 6), M.scale, x * 1.04, 0.95, z + 0.25);
    shin.rotation.x = 0.18;
    const guard = put(root, new THREE.BoxGeometry(0.7, 1.2, 0.25), M.plateDark, x * 1.04, 1.05, z + 0.72);
    guard.rotation.x = 0.18;
    spike(root, M.bone, x * 1.04 + s * 0.45, 1.3, z + 0.3, 0.1, 0.45, 0, -s * 1.3);
    spike(root, M.bone, x * 1.04 + s * 0.42, 0.85, z + 0.4, 0.09, 0.38, 0, -s * 1.3);
    put(root, new THREE.BoxGeometry(1.0, 0.36, 1.1), M.scaleDark, x * 1.04, 0.18, z + 0.6);
    for (let k = -1.5; k <= 1.5; k++) spike(root, M.bone, x * 1.04 + k * 0.26, 0.14, z + 1.25, 0.1, 0.5, Math.PI / 2 + 0.25, 0);
  }

  // ---- tail: tapering segments sweeping round to one side, spiked along the top and at the tip ----
  const tail = [];
  for (let k = 0; k < 10; k++) {
    const u = k / 9;
    const g = new THREE.Group();
    g.position.set(Math.sin(u * 2.2) * 2.2, 2.0 - u * 1.4, -3.2 - k * 0.95);
    root.add(g);
    dodec(g, M.scale, 0, 0, 0, 0.85 - u * 0.6, 0.75 - u * 0.5, 0.75 - u * 0.45);
    spike(g, M.bone, 0, 0.7 - u * 0.45, 0, 0.13 - u * 0.07, 0.55 - u * 0.3, -0.4, 0);
    if (k > 5) for (const s of [-1, 1]) spike(g, M.bone, s * (0.4 - u * 0.25), 0, 0, 0.07, 0.35, 0, -s * 1.3);
    tail.push(g);
  }
  spike(tail[9], M.bone, 0, 0, -0.35, 0.16, 0.8, -Math.PI / 2, 0);

  // ---- wings: membrane with ragged scallops and two tears, finger bones, a hook at the wrist ----
  const wings = [-1, 1].map((s) => {
    const pivot = new THREE.Group();
    pivot.position.set(s * 1.6, 4.0, 0.2);
    root.add(pivot);
    const w = new THREE.Group();
    w.scale.set(s * 0.9, 0.9, 0.9);
    w.rotation.set(-0.75, s * 0.3, 0);
    pivot.add(w);
    const WR = [2.6, 3.6]; // wrist
    const tips = [[7.2, 3.2], [6.8, 0.2], [5.2, -1.9], [3.1, -2.7]];
    const sh = new THREE.Shape();
    sh.moveTo(0, -0.4);
    sh.lineTo(1.2, 2.4);
    sh.lineTo(...WR);
    const scallop = [[5.9, 1.9], [5.3, -0.3], [3.9, -1.2], [1.6, -1.1]];
    const jag = [[0.25, -0.3], [-0.2, 0.25], [0.3, 0.2], [-0.25, -0.2]];
    tips.forEach((tp, i) => {
      sh.lineTo(...tp);
      const [sx, sy] = scallop[i];
      const nx = i < 3 ? tips[i + 1] : [0, -0.4];
      // two little tears on the way to the scallop and one after it
      sh.lineTo((tp[0] + sx) / 2 + jag[i][0], (tp[1] + sy) / 2 + jag[i][1]);
      sh.lineTo((tp[0] + sx) / 2 + 0.15, (tp[1] + sy) / 2 - 0.3);
      sh.lineTo(sx, sy);
      sh.lineTo((sx + nx[0]) / 2 - 0.2, (sy + nx[1]) / 2 + 0.25);
    });
    sh.lineTo(0, -0.4);
    for (const [cx, cy, r] of [[4.6, 1.2, 0.3], [3.0, -0.9, 0.22]]) {
      const hole = new THREE.Path();
      hole.moveTo(cx - r, cy);
      hole.lineTo(cx, cy + r * 0.8);
      hole.lineTo(cx + r * 1.2, cy + 0.05);
      hole.lineTo(cx + 0.05, cy - r);
      hole.lineTo(cx - r, cy);
      sh.holes.push(hole);
    }
    const memb = new THREE.Mesh(new THREE.ShapeGeometry(sh), M.wing);
    memb.castShadow = true;
    w.add(memb);
    const bone = (ax, ay, bx, by, r) => {
      const len = Math.hypot(bx - ax, by - ay);
      const o = put(w, new THREE.CylinderGeometry(r * 0.7, r, len, 5), M.wingBone, (ax + bx) / 2, (ay + by) / 2, 0.06);
      o.rotation.z = Math.atan2(by - ay, bx - ax) - Math.PI / 2;
      return o;
    };
    bone(0, 0, 1.2, 2.4, 0.22);
    bone(1.2, 2.4, WR[0], WR[1], 0.18);
    put(w, new THREE.DodecahedronGeometry(0.25, 0), M.wingBone, WR[0], WR[1], 0.06);
    for (const tp of tips) {
      bone(WR[0], WR[1], tp[0], tp[1], 0.09);
      const c = spike(w, M.bone, tp[0], tp[1], 0.06, 0.07, 0.35, 0, 0);
      c.rotation.z = Math.atan2(tp[1] - WR[1], tp[0] - WR[0]) - Math.PI / 2;
    }
    // the hook at the wrist, curling up and back over
    const hook = new THREE.Group();
    hook.position.set(WR[0], WR[1] + 0.15, 0.06);
    w.add(hook);
    spike(hook, M.wingBone, 0, 0.35, 0, 0.15, 0.7, 0, -0.35);
    spike(hook, M.bone, 0.32, 0.78, 0, 0.08, 0.45, 0, -1.3);
    return pivot;
  });

  // ---- the two heads ----
  function makeHead(kind) {
    const fire = kind === 'fire';
    const skin = fire ? M.scale : M.grey;
    const pale = fire ? M.plate : M.greyPale;
    const dark = fire ? M.scaleDark : M.plate;
    const eyeCol = fire ? 0xffa526 : 0x9be6ff;
    const g = new THREE.Group();
    const h = new THREE.Group(); // the head itself, a little bigger than the old one
    h.scale.setScalar(1.3);
    g.add(h);
    dodec(h, skin, 0, 0, 0, 0.62, 0.52, 0.75); // skull
    const snout = put(h, new THREE.CylinderGeometry(0.26, 0.45, 1.3, 6), skin, 0, -0.08, 1.0);
    snout.rotation.x = Math.PI / 2;
    snout.scale.z = 0.75;
    for (const s of [-1, 1]) {
      // brow ridge over each eye, slanted in a scowl
      const br = put(h, new THREE.BoxGeometry(0.42, 0.14, 0.5), dark, s * 0.3, 0.3, 0.45);
      br.rotation.set(0.2, -s * 0.25, s * 0.35);
      const eye = put(h, new THREE.BoxGeometry(0.2, 0.08, 0.06), basic(eyeCol), s * 0.36, 0.17, 0.66, false);
      eye.rotation.set(0, s * 0.45, s * 0.3);
      put(h, new THREE.BoxGeometry(0.08, 0.05, 0.05), M.scaleDark, s * 0.12, 0.08, 1.63, false); // nostril
      // two big horns sweeping back, a smaller pair below, spikes down the cheek
      const horn = new THREE.Group();
      horn.position.set(s * 0.32, 0.38, -0.25);
      horn.rotation.set(-0.85, 0, -s * 0.25);
      h.add(horn);
      put(horn, new THREE.CylinderGeometry(0.1, 0.17, 0.7, 5), M.bone, 0, 0.35, 0);
      const t2 = put(horn, new THREE.ConeGeometry(0.1, 0.65, 5), M.bone, 0, 0.95, 0.12);
      t2.rotation.x = 0.45;
      spike(h, M.bone, s * 0.48, 0.1, -0.3, 0.07, 0.5, -1.3, -s * 0.4);
      for (let k = 0; k < 3; k++) spike(h, dark, s * (0.45 + k * 0.03), -0.2 - k * 0.08, 0.1 - k * 0.25, 0.07, 0.38, -1.4, -s * 0.7);
      // upper teeth along the snout
      for (let k = 0; k < 4; k++) spike(h, M.bone, s * (0.25 - k * 0.025), -0.32, 1.45 - k * 0.27, 0.04, 0.16, Math.PI, 0);
    }
    for (let k = 0; k < 3; k++) spike(h, dark, 0, 0.42 - k * 0.05, 0.1 - k * 0.3, 0.07, 0.3, -0.6, 0); // crest
    // lower jaw, its teeth and a red mouth
    const jaw = new THREE.Group();
    jaw.position.set(0, -0.3, 0.2);
    h.add(jaw);
    const lj = put(jaw, new THREE.CylinderGeometry(0.2, 0.36, 1.35, 6), pale, 0, -0.06, 0.72);
    lj.rotation.x = Math.PI / 2;
    lj.scale.z = 0.45;
    put(jaw, new THREE.BoxGeometry(0.42, 0.06, 1.1), M.mouth, 0, 0.06, 0.7);
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) spike(jaw, M.bone, s * (0.2 - k * 0.025), 0.12, 1.25 - k * 0.27, 0.035, 0.15, 0, 0);
    put(h, new THREE.BoxGeometry(0.44, 0.06, 1.1), M.mouth, 0, -0.3, 0.9);
    const glow = new THREE.PointLight(fire ? 0xff8a3d : 0x8fd8ff, 0, 8, 1.6);
    glow.position.set(0, -0.3, 2.0);
    g.add(glow);
    // the neck: segments with a pale belly plate and a spike, placed by the trial each frame
    const neck = [];
    for (let k = 0; k < 6; k++) {
      const n = new THREE.Group();
      root.add(n);
      dodec(n, skin, 0, 0, 0, 0.66 - k * 0.04, 0.6 - k * 0.04, 0.62 - k * 0.04);
      dodec(n, pale, 0, -0.08, 0.32 - k * 0.02, 0.44 - k * 0.03, 0.4 - k * 0.03, 0.25);
      spike(n, M.bone, 0, 0.6 - k * 0.04, -0.15, 0.1, 0.4, -0.5, 0);
      neck.push(n);
    }
    root.add(g);
    return { g, jaw, glow, neck, kind };
  }
  const heads = [makeHead('fire'), makeHead('ice')];

  const mats = new Set(Object.values(M));
  root.traverse((o) => o.material?.emissive && mats.add(o.material));
  return { root, torso, torsoY: 1.9, wings, tail, heads, mats: [...mats] };
}
