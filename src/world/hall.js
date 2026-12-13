// The Hall of Echoes (PRD 4.5): a medieval office where past jobs linger as small scenes,
// each with a glowing ghost of the developer at work. Talk to a ghost to hear about
// the job in a couple of lines; 'Read full record' opens the details.
// Every current job (a role whose dates run to 'Present') gets a boss cabin along the
// back wall. Every other job gets a cubicle: columns of cubicles with an aisle either side,
// the most recent jobs nearest the cabins and older ones towards the door. A new job only
// adds a row, so the office grows longer instead of more crowded. Two side rooms open off
// the main room: freelance work (`freelance: true`) sits round the conference table on
// the left, under a projector; everything else (`lounge: true`) relaxes in the lounge on
// the right. Only the main room (cabins and cubicles) offers rewards.
// Built in screen-aligned local coordinates (x right, z down the screen) inside a group
// turned 45°, like the dungeons and the forge.
import * as THREE from 'three';
import { Batch, flatMat, rng, PAL, glowTexture } from './geo.js';
import { Fire, Ash, textSprite } from './effects.js';
import { buildAdventurer, LOOKS, bustFor } from './characters.js';
import { experience } from '../content.js';
import { buildCar } from './car.js';

// only jobs in the main room (cabins and cubicles) offer an accessory
export const givesReward = (e) => !e.freelance && !e.lounge && !e.nda;
const AISLE = 2.0; // the walkway either side of a column of cubicles
const CUBE_W = 4.6; // a cubicle, wall to wall
const CELL_D = 4.0; // a cubicle, back to front
const WALK = 1.4; // the gap in front of each row of cubicles
const CROSS = 2.2; // the passage between the cabins and the first row
const CAB_D = 6.5; // a boss cabin, back to front
const CONF_D = 10; // the conference room off the left wall, back to front
const CONF_W = 14; // and wall to wall
const LOUNGE_D = 9; // the lounge off the right wall, back to front
const LOUNGE_W = 12; // and wall to wall
const SIDE_D = 2.2; // cubicle side walls cover the back of the cubicle; the front opens onto the aisles
const PART_H = 1.25; // cubicle partitions
const PLANK = [0x4a3828, 0x52402d, 0x443323];
const CLOTH = [0x5a2a2e, 0x2e4a3a, 0x2c3450, 0x4a3a28];
const TALL = 3.4;
const LOW = 0.55;
const FLOOR = [0x34343a, 0x2f2f35, 0x3a3a40, 0x2b2b31];
const WALL = [0x4a4a52, 0x42424a, 0x54535b];
const WOOD = 0x5a4532;
const WOOD_D = 0x3a2e24;
const DARK = 0x26262b;
const ECHO = 0x9fd4ff;

const inRect = (x, z, r, pad = 0) => x > r[0] + pad && x < r[2] - pad && z > r[1] + pad && z < r[3] - pad;

// years an experience spans, from the dates in its roles
export function yearsOf(exp) {
  const ys = exp.roles.flatMap((r) => (r.meta.match(/\b(19|20)\d\d\b/g) || []).map(Number));
  if (!ys.length) return '';
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  return lo === hi ? `${hi}` : `${lo}–${hi}`;
}

export function buildHall(scene, { quality = 'high' } = {}) {
  const rand = rng(515);
  const b = new Batch(61);
  const colliders = [];
  const interactables = [];
  const updaters = [];

  const root = new THREE.Group();
  root.rotation.y = Math.PI / 4;
  scene.add(root);
  const toWorld = (x, z) => ({ x: (x + z) * Math.SQRT1_2, z: (z - x) * Math.SQRT1_2 });
  const toLocal = (x, z) => ({ x: (x - z) * Math.SQRT1_2, z: (x + z) * Math.SQRT1_2 });
  const glow = glowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 64);
  const emissive = (c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
  const box = (w, h, d, c, pos, opt = {}) => b.add(new THREE.BoxGeometry(w, h, d), c, { pos, grad: 0.35, ...opt });
  const halo = (parent, color, size, opacity = 0.5) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.scale.set(size, size, 1);
    parent.add(s);
    return s;
  };
  const light = (x, y, z, c, i, range = 12) => {
    const l = new THREE.PointLight(c, i, range, 1.5);
    l.position.set(x, y, z);
    root.add(l);
    return l;
  };
  // a flat glowing picture (screen, board, page) facing +z, then turned by ry
  const screen = (w, h, tex, x, y, z, ry = 0) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    m.position.set(x, y, z);
    m.rotation.y = ry;
    root.add(m);
    return m;
  };

  // ---------------- light ----------------
  scene.add(new THREE.HemisphereLight(0x6a76a0, 0x2e2822, 2.9));
  const moon = new THREE.DirectionalLight(0xb4c2e4, 1.0);
  moon.castShadow = true;
  moon.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
  Object.assign(moon.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 70 });
  moon.shadow.bias = -0.0008;
  moon.shadow.normalBias = 0.03;
  scene.add(moon, moon.target);

  // ---------------- the office plan ----------------
  const isCurrent = (e) => e.roles.some((r) => /present/i.test(r.meta));
  // jobs under NDA (`nda: true`) are dark ghosts in the shadowy corner beside the cabins
  const secret = experience.map((e, i) => i).filter((i) => experience[i].nda);
  let bosses = experience.map((e, i) => i).filter((i) => !secret.includes(i) && isCurrent(experience[i]));
  if (!bosses.length && experience.length) bosses = [0];
  const freelance = experience.map((e, i) => i).filter((i) => !bosses.includes(i) && !secret.includes(i) && experience[i].freelance);
  const lounge = experience.map((e, i) => i).filter((i) => !bosses.includes(i) && !secret.includes(i) && !experience[i].freelance && experience[i].lounge);
  const desks = experience.map((e, i) => i).filter((i) => !bosses.includes(i) && !secret.includes(i) && !freelance.includes(i) && !lounge.includes(i));
  const COLS = Math.max(3, bosses.length);
  const ROWS = Math.ceil(desks.length / COLS);
  const BLOCK = AISLE * 2 + CUBE_W;
  const HW = (COLS * BLOCK) / 2; // half the width of the office
  const colX = (i) => -HW + BLOCK * (i + 0.5);
  const ROW0 = CAB_D + CROSS;
  const rowTop = (k) => ROW0 + k * (CELL_D + WALK);
  const LOBBY = rowTop(ROWS);
  // the conference room: beside the main room, on the left, just below the cabins
  const HAS_CONF = freelance.length > 0;
  const CONF = [-HW - CONF_W, ROW0, -HW, ROW0 + CONF_D]; // x0, z0, x1, z1
  // doorways are 3 wide and line up with the 1-unit wall blocks, so no half block sticks into them
  const DOOR_W = 1.5; // half the doorway
  const CONF_DOOR_Z = Math.floor(ROW0 + CONF_D / 2) + 0.5;
  const CONF_DOOR = [-HW - 1.4, CONF_DOOR_Z - DOOR_W, -HW + 1.4, CONF_DOOR_Z + DOOR_W];
  // the lounge: the mirror of it, on the right
  const HAS_LOUNGE = lounge.length > 0;
  const LNG = [HW, ROW0, HW + LOUNGE_W, ROW0 + LOUNGE_D];
  const LNG_DOOR_Z = Math.floor(ROW0 + LOUNGE_D / 2) + 0.5;
  const LNG_DOOR = [HW - 1.4, LNG_DOOR_Z - DOOR_W, HW + 1.4, LNG_DOOR_Z + DOOR_W];
  // the showroom: the whole width of the lounge, behind a glass wall with a doorway in it
  const SHOW_D = 6.5;
  const SHOW = [HW, ROW0 - SHOW_D, HW + LOUNGE_W, ROW0 - 0.3];
  const SHOW_DOOR = [HW + 1.8, ROW0 - 0.9, HW + 3.8, ROW0 + 0.9];
  const END = Math.max(LOBBY + 4.5, HAS_CONF ? CONF[3] + 2 : 0, HAS_LOUNGE ? LNG[3] + 2 : 0);
  const DOOR = [-1.2, END - 1.0, 1.2, END + 2.6];
  // cabins share the back wall, but never grow wider than one and a half columns
  const cabW = Math.min((2 * HW) / Math.max(1, bosses.length), BLOCK * 1.5);
  const cabX = (j) => -(bosses.length * cabW) / 2 + cabW * (j + 0.5);

  // a line of small colliders along a wall segment
  const wallCol = (x0, z0, x1, z1, r = 0.22) => {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.4));
    for (let k = 0; k <= n; k++) colliders.push({ x: x0 + ((x1 - x0) * k) / n, z: z0 + ((z1 - z0) * k) / n, r });
  };

  // ---------------- floor and walls ----------------
  const base = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshBasicMaterial({ color: 0x07070a }));
  base.rotation.x = -Math.PI / 2;
  base.position.y = -0.25;
  scene.add(base);
  const tile = new THREE.BoxGeometry(0.97, 0.2, 0.97);
  const x0F = HAS_CONF ? CONF[0] : -HW;
  const x1F = HAS_LOUNGE ? LNG[2] : HW;
  for (let x = x0F + 0.5; x < x1F; x += 1)
    for (let z = 0.5; z < END; z += 1) {
      const inConf = x < -HW;
      const inLounge = x > HW;
      if (inConf && (z < CONF[1] || z > CONF[3])) continue;
      if (inLounge && (z < LNG[1] || z > LNG[3])) continue;
      const wood = z < CAB_D || inConf || inLounge;
      const c = wood ? PLANK[Math.floor(rand() * PLANK.length)] : FLOOR[Math.floor(rand() * 3)];
      b.add(tile, c, { pos: [x, -0.1 + rand() * 0.03, z], rot: [0, (rand() - 0.5) * 0.04, 0], jitter: 0.05 });
    }
  for (let z = END + 0.5; z < DOOR[3]; z += 1) for (let x = -0.5; x <= 0.5; x += 1) b.add(tile, FLOOR[0], { pos: [x, -0.1, z] });

  // stone walls: tall at the back and sides, low at the front so they never hide the player
  function wallRun(axis, fixed, from, to, h, gaps = []) {
    for (let a = from; a < to - 0.01; a += 1) {
      const mid = a + 0.5;
      if (gaps.some(([g0, g1]) => mid > g0 && mid < g1)) continue;
      const hh = h === TALL ? h * (0.94 + rand() * 0.1) : h * (0.7 + rand() * 0.6);
      const c = WALL[Math.floor(rand() * WALL.length)];
      if (axis === 'x') box(1.04, hh, 0.6, c, [mid, hh / 2, fixed], { grad: 0.5 });
      else box(0.6, hh, 1.04, c, [fixed, hh / 2, mid], { grad: 0.5 });
    }
  }
  wallRun('x', -0.3, -HW - 0.6, HW + 0.6, TALL);
  // where a side room meets the main room, the wall is glass (built with the room below), so
  // the room and its doorway can be seen from the office; stone everywhere else
  wallRun('z', -HW - 0.3, 0, END + 0.6, TALL, HAS_CONF ? [[CONF[1], CONF[3]]] : []);
  wallRun('z', HW + 0.3, 0, END + 0.6, TALL, HAS_LOUNGE ? [[LNG[1], LNG[3]]] : []);
  wallRun('x', END + 0.3, -HW - 0.6, HW + 0.6, LOW, [[-1.3, 1.3]]);
  for (const s of [-1, 1]) box(0.45, 0.9, 0.6, WALL[0], [s * 1.45, 0.45, END + 0.3]);
  // pillars down the side walls, each with a sconce glowing on it
  for (let z = ROW0; z < END - 1; z += CELL_D + WALK) {
    for (const s of [-1, 1]) {
      if (s < 0 && HAS_CONF && Math.abs(z - CONF_DOOR_Z) < 2) continue; // keep the side-room doors clear
      if (s > 0 && HAS_LOUNGE && Math.abs(z - LNG_DOOR_Z) < 2) continue;
      const x = s * (HW - 0.05);
      b.add(new THREE.CylinderGeometry(0.3, 0.34, TALL, 8), WALL[2], { pos: [x, TALL / 2, z], grad: 0.4 });
      const sc = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.16, 0.12), emissive(0xffc56b));
      sc.position.set(x - s * 0.36, 2.1, z);
      root.add(sc);
      halo(sc, 0xffb060, 1.4, 0.45);
      colliders.push({ x, z, r: 0.38 });
    }
  }

  // ---------------- the memories ----------------
  const ghosts = [];

  const ghostMat = new THREE.MeshBasicMaterial({ color: ECHO, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide });
  function makeGhost(x, z, facing, pose, { scale = 1, faint = false, dark = false } = {}) {
    const look = dark ? LOOKS.ghostDark : LOOKS.ghost;
    const EYES = look.eyes;
    const fig = buildAdventurer(look);
    const mats = [];
    fig.root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = false;
      o.receiveShadow = false;
      // eyes stay solid; everything else is see-through (a dark ghost is a shadow)
      if (o.material.color && o.material.color.getHex() === EYES) return;
      o.material = ghostMat.clone();
      if (dark) o.material.color.setHex(0x150c1e);
      mats.push(o.material);
    });
    fig.root.position.set(x, 0, z);
    fig.root.rotation.y = facing;
    fig.root.scale.setScalar(scale);
    root.add(fig.root);
    const aura = halo(fig.root, dark ? 0x6a3aa0 : ECHO, 2.6, 0.22);
    aura.position.y = 1.0;
    // a cool light of its own, so the memory around the ghost can be seen
    let lamp = null;
    if (!faint) {
      lamp = new THREE.PointLight(0xbfdcff, quality === 'high' ? 7 : 5, 6, 1.3);
      lamp.position.set(x, 1.9, z);
      root.add(lamp);
    }
    const g = { fig, mats, pose, aura, lamp, faint, dark, glow: 0, ph: rand() * 6, x, z };
    ghosts.push(g);
    return g;
  }

  // Each scene is built around (cx, cz), facing the camera: screens and boards stand at
  // the back (−z) facing +z, and the ghost works in front of them, so the memory reads
  // over its shoulder. s = +1 on the left side of the hall, −1 on the right; secondary
  // props go towards the wall (−s).
  const desk = (cx, cz, w = 1.8, c = WOOD) => {
    box(w, 0.08, 0.8, c, [cx, 0.8, cz]);
    for (const dx of [-w / 2 + 0.1, w / 2 - 0.1]) box(0.08, 0.8, 0.7, WOOD_D, [cx + dx, 0.4, cz]);
    colliders.push({ x: cx - w / 4, z: cz, r: 0.55 }, { x: cx + w / 4, z: cz, r: 0.55 });
  };
  const monitor = (x, z, w, h, tex) => {
    box(w + 0.08, h + 0.08, 0.06, DARK, [x, 0.86 + 0.25 + h / 2, z]);
    box(0.08, 0.3, 0.08, DARK, [x, 0.97, z]);
    screen(w, h, tex, x, 0.86 + 0.25 + h / 2, z + 0.035);
  };
  const scenes = {
    // desk with two monitors and a blinking server rack
    katalyse(cx, cz, s) {
      desk(cx, cz - 0.9, 2.6);
      for (const dx of [-0.55, 0.55]) monitor(cx + dx, cz - 1.15, 0.82, 0.5, codeTex());
      box(0.9, 2.0, 0.8, DARK, [cx - s * 1.7, 1.0, cz - 1.7]);
      const blink = [];
      for (let k = 0; k < 6; k++) {
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.02), emissive(k % 3 ? 0x5ad1ff : 0x8fe3b0));
        led.position.set(cx - s * 1.7 - 0.15 + (k % 2) * 0.3, 0.5 + Math.floor(k / 2) * 0.5, cz - 1.29);
        root.add(led);
        blink.push(led);
      }
      updaters.push((dt, t) => blink.forEach((l, k) => (l.visible = Math.sin(t * (3 + k) + k) > -0.3)));
      colliders.push({ x: cx - s * 1.7, z: cz - 1.7, r: 0.6 });
      return { gx: cx, gz: cz - 0.1, face: Math.PI, pose: 'type' };
    },
    // a board of rising bars, a table stacked with books
    manga(cx, cz, s) {
      box(2.2, 1.7, 0.1, WOOD_D, [cx, 1.5, cz - 1.5]);
      screen(2.0, 1.5, chartTex(), cx, 1.5, cz - 1.44);
      box(1.0, 0.75, 0.8, WOOD, [cx - s * 1.6, 0.38, cz - 0.4]);
      for (let k = 0; k < 4; k++) box(0.34, 0.08, 0.25, [0x812f35, 0x405b45, 0xc6a15b, 0x34343b][k], [cx - s * 1.6, 0.8 + k * 0.08, cz - 0.4], { rot: [0, k * 0.2, 0] });
      colliders.push({ x: cx, z: cz - 1.5, r: 0.6 }, { x: cx - s * 1.6, z: cz - 0.4, r: 0.55 });
      return { gx: cx + s * 0.3, gz: cz - 0.5, face: Math.PI, pose: 'point' };
    },
    // a chalkboard of formulas and a desk of papers
    iit(cx, cz, s) {
      box(2.4, 1.5, 0.1, 0x2a2420, [cx, 1.6, cz - 1.5]);
      screen(2.2, 1.3, formulaTex(), cx, 1.6, cz - 1.44);
      box(1.1, 0.75, 0.7, WOOD, [cx - s * 1.6, 0.38, cz - 0.2]);
      for (let k = 0; k < 3; k++) box(0.3, 0.01, 0.4, PAL.parchment, [cx - s * 1.6 - 0.3 + k * 0.3, 0.77, cz - 0.2], { rot: [0, k * 0.3, 0], jitter: 0 });
      colliders.push({ x: cx, z: cz - 1.5, r: 0.6 }, { x: cx - s * 1.6, z: cz - 0.2, r: 0.5 });
      return { gx: cx - s * 0.3, gz: cz - 0.75, face: Math.PI, pose: 'write' };
    },
    // a podium in front of a projection screen; the ghost faces the visitor
    gdsc(cx, cz, s) {
      box(2.4, 1.5, 0.08, DARK, [cx, 1.8, cz - 1.6]);
      screen(2.2, 1.3, slideTex(), cx, 1.8, cz - 1.55);
      box(0.6, 1.0, 0.5, WOOD, [cx - s * 0.9, 0.5, cz - 0.5]);
      colliders.push({ x: cx, z: cz - 1.6, r: 0.6 }, { x: cx - s * 0.9, z: cz - 0.5, r: 0.4 });
      return { gx: cx + s * 0.2, gz: cz - 0.7, face: 0, pose: 'present' };
    },
    // a laptop on a desk and a camera on a tripod
    rise(cx, cz, s) {
      desk(cx, cz - 1.0, 1.6);
      box(0.5, 0.03, 0.35, DARK, [cx, 0.86, cz - 1.0]);
      const lap = screen(0.5, 0.34, chartTex(), cx, 1.05, cz - 1.17);
      lap.rotation.x = -0.25;
      for (let k = 0; k < 3; k++) b.add(new THREE.CylinderGeometry(0.02, 0.02, 1.3, 4), DARK, { pos: [cx - s * 1.6 + Math.cos(k * 2.1) * 0.22, 0.6, cz - 0.6 + Math.sin(k * 2.1) * 0.22], rot: [Math.sin(k * 2.1) * 0.3, 0, -Math.cos(k * 2.1) * 0.3] });
      box(0.35, 0.25, 0.3, DARK, [cx - s * 1.6, 1.35, cz - 0.6]);
      colliders.push({ x: cx - s * 1.6, z: cz - 0.6, r: 0.35 });
      return { gx: cx, gz: cz - 0.2, face: Math.PI, pose: 'type' };
    },
    // a gaming desk with a wide monitor and a glowing edge, a red chair to one side
    netease(cx, cz, s) {
      desk(cx, cz - 1.0, 2.0, DARK);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.04, 0.02), emissive(0xd76b35));
      strip.position.set(cx, 0.76, cz - 0.6);
      root.add(strip);
      monitor(cx, cz - 1.25, 1.4, 0.62, gameTex());
      box(0.6, 0.12, 0.6, 0x812f35, [cx - s * 1.3, 0.55, cz - 0.2]);
      box(0.6, 0.9, 0.12, 0x812f35, [cx - s * 1.3, 1.0, cz - 0.45]);
      colliders.push({ x: cx - s * 1.3, z: cz - 0.3, r: 0.4 });
      return { gx: cx, gz: cz - 0.2, face: Math.PI, pose: 'controller' };
    },
    // a desk with a line chart on screen and a trophy
    whiteshadows(cx, cz, s) {
      desk(cx, cz - 1.0, 1.8, WOOD_D);
      monitor(cx - 0.2, cz - 1.2, 0.9, 0.52, chartTex(true));
      b.add(new THREE.CylinderGeometry(0.12, 0.06, 0.25, 8), PAL.gold, { pos: [cx + 0.6, 1.0, cz - 1.0] });
      b.add(new THREE.CylinderGeometry(0.08, 0.1, 0.1, 8), PAL.gold, { pos: [cx + 0.6, 0.86, cz - 1.0] });
      return { gx: cx - 0.2, gz: cz - 0.2, face: Math.PI, pose: 'type' };
    },
    // a noticeboard of listings, a few chairs; the ghost faces the visitor
    dypcet(cx, cz, s) {
      box(2.0, 1.2, 0.1, WOOD, [cx, 1.5, cz - 1.5]);
      for (let k = 0; k < 5; k++) box(0.28, 0.34, 0.02, PAL.parchment, [cx - 0.7 + k * 0.35, 1.3 + (k % 2) * 0.4, cz - 1.43], { jitter: 0.03 });
      for (let k = 0; k < 2; k++) {
        box(0.42, 0.06, 0.42, WOOD, [cx - s * 1.5, 0.45, cz - 0.8 + k * 0.8]);
        box(0.42, 0.5, 0.06, WOOD_D, [cx - s * 1.5, 0.7, cz - 1.0 + k * 0.8]);
        colliders.push({ x: cx - s * 1.5, z: cz - 0.8 + k * 0.8, r: 0.3 });
      }
      colliders.push({ x: cx, z: cz - 1.5, r: 0.6 });
      return { gx: cx + s * 0.3, gz: cz - 0.7, face: 0, pose: 'present' };
    },
    // an easel with a page of wireframes
    birch(cx, cz, s) {
      for (const dx of [-0.4, 0.4]) b.add(new THREE.BoxGeometry(0.06, 2.0, 0.06), WOOD, { pos: [cx + dx, 1.0, cz - 1.1], rot: [-0.12, 0, dx * 0.25] });
      box(0.9, 1.0, 0.05, 0xe8e2d4, [cx, 1.4, cz - 1.05], { rot: [-0.12, 0, 0] });
      const page = screen(0.82, 0.92, wireTex(), cx, 1.4, cz - 1.01);
      page.rotation.x = -0.12;
      colliders.push({ x: cx, z: cz - 1.1, r: 0.45 });
      return { gx: cx + s * 0.35, gz: cz - 0.25, face: Math.PI, pose: 'draw' };
    },
    // a rail of printed shirts and a print table
    redwolf(cx, cz, s) {
      box(2.2, 0.06, 0.06, 0x55535a, [cx, 1.8, cz - 1.4]);
      for (const dx of [-1.05, 1.05]) box(0.06, 1.8, 0.06, 0x55535a, [cx + dx, 0.9, cz - 1.4]);
      const cols = [0x812f35, 0x2a2a30, 0xd8c7a0, 0x405b45, 0xc6a15b];
      for (let k = 0; k < 5; k++) {
        box(0.36, 0.6, 0.08, cols[k], [cx - 0.8 + k * 0.4, 1.45, cz - 1.4]);
        box(0.62, 0.14, 0.08, cols[k], [cx - 0.8 + k * 0.4, 1.68, cz - 1.4]);
      }
      box(1.1, 0.8, 0.7, WOOD, [cx - s * 1.7, 0.4, cz - 0.3]);
      colliders.push({ x: cx, z: cz - 1.4, r: 0.6 }, { x: cx - s * 1.7, z: cz - 0.3, r: 0.55 });
      return { gx: cx, gz: cz - 0.6, face: Math.PI, pose: 'hold' };
    },
    // a tilted drawing desk with comic panels and a lamp
    comicsense(cx, cz, s) {
      box(1.3, 0.75, 0.9, WOOD, [cx, 0.38, cz - 1.0]);
      b.add(new THREE.BoxGeometry(1.2, 0.04, 0.9), 0xe8e2d4, { pos: [cx, 0.95, cz - 1.0], rot: [0.4, 0, 0] });
      const page = screen(1.05, 0.8, comicTex(), cx, 0.98, cz - 0.98);
      page.rotation.x = -Math.PI / 2 + 0.4;
      b.add(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 4), DARK, { pos: [cx - s * 0.55, 1.2, cz - 1.35] });
      const lamp = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.18, 6), emissive(0xffd08a));
      lamp.position.set(cx - s * 0.4, 1.55, cz - 1.3);
      root.add(lamp);
      colliders.push({ x: cx, z: cz - 1.0, r: 0.65 });
      return { gx: cx, gz: cz - 0.1, face: Math.PI, pose: 'draw' };
    },
    // a desk with a résumé matched against a job, and a score ring on screen
    rizzume(cx, cz, s) {
      desk(cx, cz - 1.0, 2.2, WOOD_D);
      monitor(cx - 0.4, cz - 1.2, 0.95, 0.55, matchTex());
      box(0.32, 0.02, 0.42, PAL.parchment, [cx + 0.65, 0.85, cz - 0.95], { rot: [0, 0.25, 0], jitter: 0 });
      box(0.32, 0.02, 0.42, 0xe8e2d4, [cx + 0.75, 0.87, cz - 0.9], { rot: [0, -0.1, 0], jitter: 0 });
      // a weekend mug of coffee
      b.add(new THREE.CylinderGeometry(0.06, 0.06, 0.13, 8), 0xd76b35, { pos: [cx + 0.25, 0.9, cz - 0.75] });
      return { gx: cx - 0.3, gz: cz - 0.2, face: Math.PI, pose: 'type' };
    },
    // anything else: a writing desk
    other(cx, cz, s) {
      desk(cx, cz - 1.0, 1.4);
      box(0.4, 0.01, 0.3, PAL.parchment, [cx, 0.85, cz - 1.0], { jitter: 0 });
      return { gx: cx, gz: cz - 0.2, face: Math.PI, pose: 'write' };
    },
  };
  const sceneFor = (org) => {
    const k = org.toLowerCase().replace(/[^a-z]/g, '');
    return Object.keys(scenes).find((s) => s !== 'other' && k.includes(s)) || 'other';
  };

  // a company name, floating low in front of a scene
  const nameplate = (text, x, z) => {
    const label = textSprite(text, { color: '#e3c27f', font: '600 30px Cinzel, serif', h: 0.62 });
    label.material.depthTest = false;
    label.renderOrder = 5;
    label.position.set(x, 0.32, z);
    root.add(label);
    return label;
  };

  // ---------------- boss cabins: one per current job ----------------
  bosses.forEach((idx, j) => {
    const exp = experience[idx];
    const cx = cabX(j);
    const x0 = cx - cabW / 2;
    const x1 = cx + cabW / 2;
    // timber-and-stone walls between cabins, and at the ends when they don't reach the side walls
    const cabWall = (x) => {
      for (let z = 0.5; z < CAB_D; z += 1) box(0.4, 2.5, 1.02, WALL[Math.floor(rand() * 3)], [x, 1.25, z], { grad: 0.5 });
      for (let z = 0; z <= CAB_D; z += 2.16) box(0.5, 2.7, 0.3, WOOD_D, [x, 1.35, z]);
      wallCol(x, 0, x, CAB_D, 0.3);
    };
    if (x0 > -HW + 0.1) cabWall(x0);
    if (j === bosses.length - 1 && x1 < HW - 0.1) cabWall(x1);
    // the front: a low wall with leaded glass above it, and a doorway in the middle
    const glass = new THREE.MeshBasicMaterial({ color: 0x9fc4e8, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
    for (const [a0, a1] of [
      [x0, cx - 1.2],
      [cx + 1.2, x1],
    ]) {
      if (a1 - a0 < 0.2) continue;
      box(a1 - a0, 0.6, 0.35, WALL[0], [(a0 + a1) / 2, 0.3, CAB_D], { grad: 0.4 });
      box(a1 - a0, 0.08, 0.4, WOOD_D, [(a0 + a1) / 2, 0.64, CAB_D]);
      box(a1 - a0, 0.08, 0.12, WOOD_D, [(a0 + a1) / 2, 1.72, CAB_D]);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(a1 - a0, 1.04), glass);
      pane.position.set((a0 + a1) / 2, 1.18, CAB_D);
      root.add(pane);
      for (let x = a0; x <= a1 + 0.01; x += (a1 - a0) / Math.max(1, Math.round((a1 - a0) / 1.1))) box(0.07, 1.1, 0.1, WOOD_D, [x, 1.17, CAB_D]);
      wallCol(a0, CAB_D, a1, CAB_D);
    }
    for (const s of [-1, 1]) box(0.3, 2.1, 0.4, WOOD_D, [cx + s * 1.25, 1.05, CAB_D]);
    // its nameplate on the glass, beside the door
    const plate = screen(1.5, 0.52, signTexture('Current post'), cx + 2.5, 1.18, CAB_D + 0.07);
    plate.renderOrder = 2;
    // a rose window, banners, bookcases and a rug
    const rose = new THREE.Mesh(new THREE.CircleGeometry(1.1, 24), new THREE.MeshBasicMaterial({ map: roseTexture(), toneMapped: false }));
    rose.position.set(cx, 2.85, 0.02);
    root.add(rose);
    halo(rose, 0x7fb6ff, 4.5, 0.22);
    light(cx, 2.8, 2.6, 0xc8b8ff, 11, 11);
    for (const s of [-1, 1]) {
      box(0.9, 1.6, 0.05, PAL.blood, [cx + s * 2.3, 2.15, 0.05], { grad: 0.3 });
      box(1.04, 0.08, 0.1, PAL.gold, [cx + s * 2.3, 2.98, 0.07]);
      const bx = s < 0 ? x0 + 0.95 : x1 - 0.95;
      box(1.3, 2.2, 0.45, WOOD_D, [bx, 1.1, 0.35], { grad: 0.4 });
      for (let k = 0; k < 3; k++)
        for (let m = 0; m < 6; m++) box(0.14, 0.4, 0.3, [0x6e3439, 0x405b45, 0x8a7a5c, 0x34343b][(k + m + j) % 4], [bx - 0.45 + m * 0.18, 0.45 + k * 0.68, 0.45]);
      colliders.push({ x: bx, z: 0.4, r: 0.55 }, { x: bx - 0.4, z: 0.4, r: 0.4 }, { x: bx + 0.4, z: 0.4, r: 0.4 });
    }
    box(3.6, 0.03, 2.2, 0x6e2a2e, [cx, 0.015, 4.6], { jitter: 0 });
    box(3.3, 0.035, 1.9, 0x8a3a35, [cx, 0.02, 4.6], { jitter: 0 });
    // potted plants in the front corners
    for (const px of [x0 + 0.7, x1 - 0.7]) plant(px, CAB_D - 0.6);
    const s = cx <= 0 ? 1 : -1;
    const g = scenes[sceneFor(exp.org)](cx, 3.1, s);
    const ghost = makeGhost(g.gx, g.gz, g.face, g.pose);
    nameplate(exp.org, cx, 4.1);
    interactables.push({ id: `echo:${idx}`, x: cx + s * 0.5, z: 3.65, r: 2.4, y: 2.6, label: `Talk to the echo at ${exp.org}`, bust: bustFor('echo', ghost.fig) });
  });

  // beside the cabins: shelves of old records against the back wall, and a plant
  if (bosses.length) {
    const left = cabX(0) - cabW / 2;
    const right = cabX(bosses.length - 1) + cabW / 2;
    for (const [a0, a1] of [
      [-HW, left],
      [right, HW],
    ]) {
      if (a1 - a0 < 2.5) continue;
      for (let x = a0 + 1.0; x < a1 - 0.9; x += 1.5) {
        box(1.3, 2.2, 0.45, WOOD_D, [x, 1.1, 0.35], { grad: 0.4 });
        for (let k = 0; k < 3; k++)
          for (let m = 0; m < 6; m++) box(0.14, 0.4, 0.3, [0x6e3439, 0x405b45, 0x8a7a5c, 0x34343b][(k + m + Math.round(x)) & 3], [x - 0.45 + m * 0.18, 0.45 + k * 0.68, 0.45]);
        colliders.push({ x, z: 0.4, r: 0.55 }, { x: x - 0.4, z: 0.4, r: 0.4 }, { x: x + 0.4, z: 0.4, r: 0.4 });
      }
      plant((a0 + a1) / 2, CAB_D - 1.2);
    }
  }

  // ---------------- the shadowy corners: jobs under NDA ----------------
  // left of the cabins by default; `side: 'right'` stands in the corner on the right
  const cabLeft = bosses.length ? cabX(0) - cabW / 2 : 0;
  const cabRight = bosses.length ? cabX(bosses.length - 1) + cabW / 2 : 0;
  for (const [group, a0, a1] of [
    [secret.filter((i) => experience[i].side !== 'right'), -HW, Math.max(-HW + 3, cabLeft)],
    [secret.filter((i) => experience[i].side === 'right'), Math.min(HW - 3, cabRight), HW],
  ]) {
    if (!group.length) continue;
    group.forEach((idx, k) => {
      const exp = experience[idx];
      const x = a0 + ((a1 - a0) * (k + 1)) / (group.length + 1) + (a0 < 0 ? -0.4 : 0.4);
      const z = 2.7 + (k % 2) * 0.5;
      const g = makeGhost(x, z, 0, 'still', { faint: true, dark: true });
      g.fig.root.scale.setScalar(1.05);
      const label = nameplate(exp.org, x, z + 0.9);
      label.material.color.setHex(0xb7a6c8);
      interactables.push({ id: `echo:${idx}`, x, z: z + 0.8, r: 1.8, y: 2.6, label: `Approach the shadow: ${exp.org}`, bust: bustFor('echo', g.fig) });
      // wisps of shadow curling up off them
      const wisps = [];
      for (let w = 0; w < 5; w++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0x2a1840, transparent: true, opacity: 0, depthWrite: false }));
        root.add(s);
        wisps.push({ s, ph: w / 5 });
      }
      updaters.push((dt, t) => {
        for (const { s, ph } of wisps) {
          const u = (t * 0.25 + ph + k * 0.37) % 1;
          s.position.set(x + Math.sin(u * 6 + ph * 9) * 0.35, 0.4 + u * 2.4, z + Math.cos(u * 5 + ph * 7) * 0.2);
          s.scale.setScalar(0.5 + u * 0.9);
          s.material.opacity = Math.sin(u * Math.PI) * 0.55;
        }
      });
    });
    // a faint violet gloom over the corner
    light((a0 + a1) / 2, 1.6, 3.2, 0x6a40a0, 3, 7);
  }

  // ---------------- cubicles: every other job ----------------
  desks.forEach((idx, k) => {
    const exp = experience[idx];
    const row = Math.floor(k / COLS);
    const inRow = Math.min(COLS, desks.length - row * COLS); // a short last row is centred
    const cx = colX((k % COLS) + Math.floor((COLS - inRow) / 2));
    const top = rowTop(row);
    const cz = top + 2.3;
    const s = cx < 0 ? 1 : -1; // secondary props go towards the outer wall
    const cloth = CLOTH[k % CLOTH.length];
    const hw = CUBE_W / 2;
    // a woven mat on the floor
    box(CUBE_W - 0.5, 0.025, CELL_D - 0.4, 0x3a3228, [cx, 0.012, top + CELL_D / 2], { jitter: 0 });
    // partitions: wooden frames with cloth panels, on the back and both sides
    box(CUBE_W, PART_H, 0.1, cloth, [cx, PART_H / 2, top + 0.05], { grad: 0.4 });
    box(CUBE_W + 0.1, 0.08, 0.16, WOOD_D, [cx, PART_H + 0.04, top + 0.05]);
    for (const side of [-1, 1]) {
      const x = cx + side * hw;
      box(0.1, PART_H, SIDE_D, cloth, [x, PART_H / 2, top + SIDE_D / 2], { grad: 0.4 });
      box(0.16, 0.08, SIDE_D + 0.1, WOOD_D, [x, PART_H + 0.04, top + SIDE_D / 2]);
      for (const z of [top + 0.05, top + SIDE_D]) box(0.16, PART_H + 0.15, 0.16, WOOD_D, [x, (PART_H + 0.15) / 2, z]);
      wallCol(x, top, x, top + SIDE_D, 0.16);
    }
    wallCol(cx - hw, top, cx + hw, top, 0.16);
    // notes pinned to the back partition
    for (let m = 0; m < 3; m++) box(0.24, 0.3, 0.02, PAL.parchment, [cx - s * (hw - 0.45 - m * 0.32), 0.75 + (m % 2) * 0.2, top + 0.12], { jitter: 0.03 });
    const g = scenes[sceneFor(exp.org)](cx, cz, s);
    const ghost = makeGhost(g.gx, g.gz, g.face, g.pose);
    nameplate(exp.org, cx, cz + 1.05);
    interactables.push({ id: `echo:${idx}`, x: cx + s * 0.5, z: cz + 0.6, r: 2.4, y: 2.6, label: `Talk to the echo at ${exp.org}`, bust: bustFor('echo', ghost.fig) });
  });

  // ---------------- side rooms ----------------
  const glass = new THREE.MeshBasicMaterial({ color: 0x9fc4e8, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide });
  // a glazed wall: low stone, leaded glass above, timber posts; axis 'x' runs along x at z = fixed
  const glazed = (axis, fixed, a0, a1) => {
    if (a1 - a0 < 0.2) return;
    const m = (a0 + a1) / 2;
    const len = a1 - a0;
    const at = (along, y) => (axis === 'x' ? [along, y, fixed] : [fixed, y, along]);
    const dims = (l, h, d) => (axis === 'x' ? [l, h, d] : [d, h, l]);
    box(...dims(len, 0.6, 0.35), WALL[0], at(m, 0.3), { grad: 0.4 });
    box(...dims(len, 0.08, 0.4), WOOD_D, at(m, 0.64));
    box(...dims(len, 0.08, 0.12), WOOD_D, at(m, 1.72));
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.04), glass);
    pane.position.set(...at(m, 1.18));
    if (axis === 'z') pane.rotation.y = Math.PI / 2;
    root.add(pane);
    const n = Math.max(1, Math.round(len / 1.1));
    for (let k = 0; k <= n; k++) box(...dims(0.07, 1.1, 0.1), WOOD_D, at(a0 + (len * k) / n, 1.17));
    if (axis === 'x') wallCol(a0, fixed, a1, fixed);
    else wallCol(fixed, a0, fixed, a1);
  };

  // a side room's doorway, made easy to spot from the main room: a red runner across the
  // threshold with a glowing gold sill and a lit lintel between the posts.
  // `wx` is the wall's x, `out` the direction of the main room (+1 or -1).
  const doorway = (wx, dz, out) => {
    const x0 = wx - out * 2.6;
    const x1 = wx + out * 2.2;
    const cx = (x0 + x1) / 2;
    const len = Math.abs(x1 - x0);
    box(len, 0.04, DOOR_W * 2 - 0.4, 0x7a2a2a, [cx, 0.02, dz], { grad: 0.2 });
    for (const s of [-1, 1]) box(len, 0.05, 0.12, 0xc9a04a, [cx, 0.03, dz + s * (DOOR_W - 0.26)]);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, DOOR_W * 2 - 0.2), emissive(0xffd27a));
    sill.position.set(wx, 0.05, dz);
    root.add(sill);
    halo(sill, 0xffc060, 3.2, 0.35);
    box(0.5, 0.3, DOOR_W * 2 + 0.8, WOOD_D, [wx, 2.95, dz]);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.18), emissive(0xffc56b));
    lamp.position.set(wx + out * 0.45, 2.6, dz);
    root.add(lamp);
    halo(lamp, 0xffb060, 1.8, 0.55);
    light(wx + out * 1.2, 2.2, dz, 0xffc27a, 7, 7);
  };

  // ---------------- the conference room: freelance work ----------------
  if (HAS_CONF) {
    const [x0, z0, x1, z1] = CONF;
    const mid = (x0 + x1) / 2;
    // its own stone walls at the back and far side, a glazed front; the main room's left
    // wall is its right wall, with a doorway through it
    wallRun('x', z0 - 0.3, x0 - 0.6, x1 - 0.3, TALL);
    wallRun('z', x0 - 0.3, z0, z1 + 0.6, TALL);
    glazed('x', z1 + 0.1, x0, x1 - 0.3);
    // the wall onto the main room: glass either side of the doorway
    glazed('z', x1 - 0.3, z0, CONF_DOOR[1] - 0.3);
    glazed('z', x1 - 0.3, CONF_DOOR[3] + 0.3, z1);
    const dz = CONF_DOOR_Z;
    for (const s of [-1, 1]) {
      box(0.5, 2.8, 0.4, WOOD_D, [x1 - 0.3, 1.4, dz + s * (DOOR_W + 0.2)]);
      box(0.7, 0.2, 0.6, WALL[0], [x1 - 0.3, 2.9, dz + s * (DOOR_W + 0.2)]);
    }
    doorway(x1 - 0.3, dz, 1);
    // and a lantern over the door on the inside
    const dl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.16), emissive(0xffc56b));
    dl.position.set(x1 - 0.8, 2.6, dz);
    root.add(dl);
    halo(dl, 0xffb060, 1.3, 0.4);
    plant(x0 + 0.7, z0 + 0.7);

    // the projector screen and the projector shining on it
    const SW = Math.min(4.2, x1 - x0 - 2);
    const scr = screen(SW, SW * 0.5, slideTexF(freelance.map((i) => experience[i].org)), mid, 1.75, z0 + 0.42);
    box(SW + 0.2, 0.12, 0.14, WOOD_D, [mid, 1.75 + SW * 0.25 + 0.06, z0 + 0.45]);
    halo(scr, 0x9fc4ff, SW * 1.1, 0.12);
    light(mid, 2.2, z0 + 2.2, 0xbfd4ff, 9, 9);

    // the table runs towards the screen; the ghosts sit down both sides, facing each other
    const n = freelance.length;
    const SEAT = 2.4; // between chairs along a side
    const perSide = Math.ceil(n / 2);
    const TL = Math.max(4.4, perSide * SEAT + 1.6);
    const tz0 = z0 + 1.9; // the head of the table, nearest the screen
    const tz1 = tz0 + TL; // the foot, where the projector sits
    const tzm = (tz0 + tz1) / 2;
    box(2.2, 0.1, TL, WOOD, [mid, 0.82, tzm]);
    for (const dz of [-TL / 2 + 0.3, TL / 2 - 0.3]) box(1.8, 0.8, 0.2, WOOD_D, [mid, 0.4, tzm + dz]);
    for (let z = tz0 + 0.5; z <= tz1 - 0.5; z += 0.9) for (const dx of [-0.5, 0.5]) colliders.push({ x: mid + dx, z, r: 0.7 });
    // the projector at the foot of the table, its beam rising to the screen
    box(0.34, 0.18, 0.4, DARK, [mid, 0.96, tz1 - 0.4]);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 8).rotateX(Math.PI / 2), emissive(0xdfe9ff));
    lens.position.set(mid, 0.97, tz1 - 0.62);
    root.add(lens);
    const from = new THREE.Vector3(mid, 0.97, tz1 - 0.64);
    const to = new THREE.Vector3(mid, 1.75, z0 + 0.45);
    const beamLen = from.distanceTo(to);
    const beam = new THREE.Mesh(
      new THREE.ConeGeometry(SW * 0.5, beamLen, 4, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xcfe0ff, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    beam.position.copy(from).lerp(to, 0.5);
    beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), to.clone().sub(from).normalize());
    beam.rotateY(Math.PI / 4);
    root.add(beam);
    updaters.push((dt, t) => (beam.material.opacity = 0.04 + Math.sin(t * 2.3) * 0.01));
    // the ghosts: left side first, then right, rows from the head of the table down
    freelance.forEach((idx, k) => {
      const exp = experience[idx];
      const side = k % 2 ? 1 : -1; // −1 left of the table, +1 right
      const z = tz0 + 0.9 + Math.floor(k / 2) * SEAT;
      const x = mid + side * 1.6;
      box(0.55, 0.08, 0.55, WOOD, [x, 0.45, z]);
      box(0.08, 1.1, 0.55, WOOD_D, [x + side * 0.3, 0.95, z]);
      colliders.push({ x, z, r: 0.35 });
      // a mug and a sheet of notes in front of each seat
      box(0.13, 0.18, 0.13, 0x6a4a32, [mid + side * 0.8, 0.96, z - 0.35], { jitter: 0.05 });
      box(0.36, 0.01, 0.28, PAL.parchment, [mid + side * 0.7, 0.88, z + 0.15], { rot: [0, (k - 1) * 0.2, 0], jitter: 0 });
      const g = makeGhost(x, z, -side * (Math.PI / 2), 'sit', { faint: true });
      g.fig.root.scale.setScalar(0.95);
      // the name floats above the head, nudged outwards so names across the table never meet
      const label = nameplate(exp.org, x + side * 0.6, z);
      label.position.y = 2.0;
      label.scale.multiplyScalar(0.85);
      interactables.push({ id: `echo:${idx}`, x: x + side * 1.0, z: z + 0.3, r: 1.8, y: 2.6, label: `Join the echo of ${exp.org}` });
    });
    // a plant in the corner, and a bench of waiting seats outside the glass
    plant(x0 + 0.7, z1 - 0.7);
  }

  // ---------------- the lounge: everything else ----------------
  if (HAS_LOUNGE) {
    const [x0, z0, x1, z1] = LNG;
    const mid = (x0 + x1) / 2;
    // the back wall is all glass, onto the showroom, with a doorway on the left
    const [g0, g1] = [SHOW_DOOR[0], SHOW_DOOR[2]];
    wallRun('z', x1 + 0.3, SHOW[1], z1 + 0.6, TALL);
    glazed('x', z0 - 0.3, x0 + 0.3, g0);
    glazed('x', z0 - 0.3, g1, x1 + 0.3);
    for (const gx of [g0, g1]) box(0.3, 2.3, 0.45, WOOD_D, [gx, 1.15, z0 - 0.3]);
    box(g1 - g0 + 0.3, 0.2, 0.45, WOOD_D, [(g0 + g1) / 2, 2.35, z0 - 0.3]);
    glazed('x', z1 + 0.1, x0 + 0.3, x1);
    // the wall onto the main room: glass either side of the doorway
    glazed('z', x0 + 0.3, z0, LNG_DOOR[1] - 0.3);
    glazed('z', x0 + 0.3, LNG_DOOR[3] + 0.3, z1);
    const dz = LNG_DOOR_Z;
    for (const s of [-1, 1]) {
      box(0.5, 2.8, 0.4, WOOD_D, [x0 + 0.3, 1.4, dz + s * (DOOR_W + 0.2)]);
      box(0.7, 0.2, 0.6, WALL[0], [x0 + 0.3, 2.9, dz + s * (DOOR_W + 0.2)]);
    }
    doorway(x0 + 0.3, dz, -1);
    // a fireplace in the left wall, between the back corner and the doorway
    const FZ = z0 + 1.55;
    box(0.7, 2.2, 2.6, WALL[2], [x0 + 0.6, 1.1, FZ], { grad: 0.4 });
    box(0.9, 0.2, 3.0, WALL[0], [x0 + 0.65, 2.25, FZ]);
    box(0.3, 1.0, 1.5, 0x141214, [x0 + 0.85, 0.55, FZ], { jitter: 0 });
    const fire = new Fire(root, x0 + 0.9, FZ, { size: 0.38, light: 9, range: 10, embers: 10 });
    updaters.push((dt) => fire.update(dt));
    colliders.push({ x: x0 + 0.7, z: FZ - 0.8, r: 0.6 }, { x: x0 + 0.7, z: FZ + 0.8, r: 0.6 });

    // the showroom: a car turning slowly on a plinth, once a minute (for show only)
    const G = SHOW;
    for (let x = G[0] + 0.5; x < G[2]; x += 1)
      for (let z = G[1] + 0.5; z < G[3]; z += 1) b.add(tile, [0x3c3e44, 0x37393f, 0x414349][Math.floor(rand() * 3)], { pos: [x, -0.1, z], jitter: 0.02 });
    wallRun('x', G[1] - 0.3, G[0] + 0.3, G[2] + 0.6, TALL);
    const gmid = (G[0] + G[2]) / 2 + 0.6;
    const gz = G[1] + 2.9; // well back from the glass
    const turntable = new THREE.Group();
    turntable.position.set(gmid, 0, gz);
    root.add(turntable);
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.5, 0.1, 40), new THREE.MeshStandardMaterial({ color: 0x1c1d22, roughness: 0.3, metalness: 0.5, flatShading: true }));
    plinth.position.y = 0.05;
    plinth.receiveShadow = true;
    turntable.add(plinth);
    const ring = new THREE.Mesh(new THREE.RingGeometry(2.34, 2.46, 48), emissive(0xf0c018));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.11;
    turntable.add(ring);
    // marks on the plinth, so its turning shows even past the car
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.22), emissive(0x8a7420));
      tick.position.set(Math.sin(a) * 2.15, 0.11, Math.cos(a) * 2.15);
      tick.rotation.y = a;
      turntable.add(tick);
    }
    const car = buildCar();
    car.position.y = 0.1;
    car.scale.setScalar(0.95);
    turntable.add(car);
    turntable.rotation.y = -0.9;
    updaters.push((dt) => (turntable.rotation.y += (dt * Math.PI * 2) / 60)); // one turn a minute
    colliders.push({ x: gmid, z: gz, r: 2.5 });
    // light bars along the back wall, a spotlight over the car, a cool fill
    for (let dx = -4.4; dx <= 4.41; dx += 2.2) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.06, 0.06), emissive(0xeaf2ff));
      bar.position.set((G[0] + G[2]) / 2 + dx, 2.9, G[1] + 0.05);
      root.add(bar);
      halo(bar, 0xdfe8ff, 1.6, 0.35);
    }
    const spot = new THREE.SpotLight(0xf4f0ff, 45, 13, 0.75, 0.5, 1.4);
    spot.position.set(gmid + 0.8, 4.5, gz + 2.6);
    spot.target = turntable;
    root.add(spot);
    light(gmid - 3, 2.6, gz - 1.5, 0xdfe6ff, 6, 9);
    plant(G[0] + 0.9, G[1] + 0.9);
    plant(G[2] - 0.9, G[1] + 0.9);
    // sofas long enough for everyone, 2.2 apart so names never crowd
    const n = lounge.length;
    const perSide = Math.ceil(n / 2);
    const SL = Math.max(3.2, perSide * 2.2 + 0.4);
    const sz = z0 + 2.7 + SL / 2; // the middle of the sofas, the rug and the table
    // a rug, a low table with a sandwich and a teapot
    box(5.4, 0.03, 4.0, 0x5a2a2e, [mid, 0.015, sz], { jitter: 0 });
    box(5.0, 0.035, 3.6, 0x7a4a2e, [mid, 0.02, sz], { jitter: 0 });
    box(1.4, 0.08, 0.8, WOOD, [mid, 0.48, sz]);
    for (const dx of [-0.6, 0.6]) for (const dzz of [-0.3, 0.3]) box(0.08, 0.45, 0.08, WOOD_D, [mid + dx, 0.22, sz + dzz]);
    colliders.push({ x: mid - 0.35, z: sz, r: 0.5 }, { x: mid + 0.35, z: sz, r: 0.5 });
    b.add(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 12), 0xe8e2d4, { pos: [mid - 0.3, 0.53, sz] });
    box(0.3, 0.05, 0.12, 0xd8a860, [mid - 0.3, 0.56, sz], { jitter: 0 });
    box(0.3, 0.03, 0.12, 0x7aa050, [mid - 0.3, 0.6, sz], { jitter: 0 });
    box(0.3, 0.05, 0.12, 0xd8a860, [mid - 0.3, 0.64, sz], { jitter: 0 });
    b.add(new THREE.SphereGeometry(0.13, 8, 6), 0x9a5a3a, { pos: [mid + 0.35, 0.62, z0 + 4.25] });
    // two sofas facing each other across the rug
    for (const side of [-1, 1]) {
      const x = mid + side * 2.9;
      box(0.9, 0.45, SL, 0x5a2a2e, [x, 0.23, sz], { grad: 0.3 });
      box(0.25, 1.0, SL, 0x4a2226, [x + side * 0.5, 0.5, sz], { grad: 0.3 });
      for (const e of [-1, 1]) box(1.0, 0.65, 0.22, 0x4a2226, [x + side * 0.05, 0.33, sz + e * (SL / 2 + 0.05)]);
      for (let z = sz - SL / 2 + 0.3; z <= sz + SL / 2 - 0.3; z += 0.5) colliders.push({ x: x + side * 0.1, z, r: 0.5 });
    }
    // a dog bed by the fire, with a sleeping pup in it
    const DX = x1 - 1.3;
    const DZ = z0 + 1.1;
    b.add(new THREE.CylinderGeometry(0.55, 0.6, 0.18, 14), 0x6a4a3a, { pos: [DX, 0.09, DZ] });
    b.add(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 14), 0xc8b8a0, { pos: [DX, 0.19, DZ] });
    const pup = new THREE.Group();
    const fur = new THREE.MeshStandardMaterial({ color: 0xb07a45, flatShading: true });
    const dark = new THREE.MeshStandardMaterial({ color: 0x5a3a22, flatShading: true });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.3), fur);
    body.position.y = 0.11;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.2), fur);
    head.position.set(0.3, 0.1, 0.06);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.1), fur);
    snout.position.set(0.42, 0.06, 0.06);
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, 0.12), dark);
    ear.position.set(0.28, 0.2, 0.06);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.06), dark);
    tail.position.set(-0.3, 0.08, -0.08);
    tail.rotation.y = 0.6;
    pup.add(body, head, snout, ear, tail);
    pup.position.set(DX, 0.2, DZ);
    pup.rotation.y = 0.4;
    root.add(pup);
    updaters.push((dt, t) => {
      body.scale.y = 1 + Math.sin(t * 1.6) * 0.06; // breathing
      tail.rotation.y = 0.6 + Math.sin(t * 0.7) * 0.15;
    });
    colliders.push({ x: DX, z: DZ, r: 0.6 });
    // the ghosts, on the sofas, facing each other
    lounge.forEach((idx, k) => {
      const exp = experience[idx];
      const side = k % 2 ? 1 : -1;
      const z = sz - SL / 2 + 0.9 + Math.floor(k / 2) * 2.2;
      const x = mid + side * 2.8;
      const g = makeGhost(x, z, -side * (Math.PI / 2), 'sit', { faint: true });
      g.fig.root.scale.setScalar(0.95);
      const label = nameplate(exp.org, x, z);
      label.position.y = 2.0;
      label.scale.multiplyScalar(0.85);
      interactables.push({ id: `echo:${idx}`, x: x - side * 1.0, z: z + 0.3, r: 1.7, y: 2.6, label: `Sit with the echo of ${exp.org}` });
    });
    // a bookshelf, a plant and a lantern
    box(1.3, 2.0, 0.45, WOOD_D, [x1 - 1.0, 1.0, z1 - 0.5], { grad: 0.4 });
    for (let k = 0; k < 3; k++) for (let m = 0; m < 6; m++) box(0.14, 0.38, 0.3, [0x6e3439, 0x405b45, 0x8a7a5c, 0x34343b][(k + m) & 3], [x1 - 1.45 + m * 0.18, 0.42 + k * 0.62, z1 - 0.62]);
    colliders.push({ x: x1 - 1.0, z: z1 - 0.5, r: 0.6 });
    plant(x0 + 1.0, z0 + 0.8);
    const ll = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.16), emissive(0xffc56b));
    ll.position.set(x0 + 0.8, 2.6, dz);
    root.add(ll);
    halo(ll, 0xffb060, 1.3, 0.4);
    light(mid, 2.4, sz, 0xffb070, 7, 9);
  }

  // lanterns floating over the aisles, one per row
  const aisles = [];
  for (let c = 0; c < COLS; c++) aisles.push(colX(c) - BLOCK / 2 + AISLE / 2, colX(c) + BLOCK / 2 - AISLE / 2);
  for (let r = 0; r < ROWS; r++)
    for (const x of aisles) {
      if (Math.abs(x) < 0.01) continue;
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.16), emissive(0xffc56b));
      l.position.set(x, 2.7, rowTop(r) + CELL_D / 2);
      root.add(l);
      halo(l, 0xffb060, 1.3, 0.4);
    }

  // ---------------- the lobby by the door ----------------
  // the Book of Echoes, on a lectern
  const BX = -3.4;
  const BZ = LOBBY + 2.2;
  box(0.2, 1.1, 0.2, WOOD_D, [BX, 0.55, BZ]);
  box(0.9, 0.08, 0.7, WOOD, [BX, 1.15, BZ], { rot: [-0.35, 0, 0] });
  box(0.75, 0.1, 0.52, 0x3a2a40, [BX, 1.23, BZ - 0.03], { rot: [-0.35, 0, 0] });
  const pages = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.42), emissive(0xe9dcb8));
  pages.position.set(BX, 1.31, BZ - 0.05);
  pages.rotation.x = -Math.PI / 2 - 0.35;
  root.add(pages);
  halo(pages, ECHO, 1.2, 0.3);
  colliders.push({ x: BX, z: BZ, r: 0.4 });
  interactables.push({ id: 'book', x: BX + 0.5, z: BZ + 0.8, r: 1.4, y: 2.2, label: 'Open the Book of Echoes' });

  // the water cooler: a stone basin of echo water, a jug and a stack of cups
  const WX = 3.4;
  const WZ = LOBBY + 2.0;
  b.add(new THREE.CylinderGeometry(0.5, 0.6, 0.85, 12), WALL[2], { pos: [WX, 0.42, WZ], grad: 0.3 });
  const water = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), new THREE.MeshBasicMaterial({ map: poolTexture(), color: 0x7fb6ff, toneMapped: false }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(WX, 0.86, WZ);
  root.add(water);
  halo(water, ECHO, 1.8, 0.3).position.y = 0.2;
  b.add(new THREE.CylinderGeometry(0.1, 0.14, 0.32, 8), 0x9a5a3a, { pos: [WX + 0.75, 0.16, WZ - 0.2] });
  for (let k = 0; k < 4; k++) b.add(new THREE.CylinderGeometry(0.05, 0.04, 0.09, 6), 0xcfc4ae, { pos: [WX - 0.75, 0.05 + k * 0.08, WZ] });
  colliders.push({ x: WX, z: WZ, r: 0.65 });
  updaters.push((dt, t) => (water.rotation.z = t * 0.2));

  // plants in the corners, torches either side of the door
  for (const [px, pz] of [
    [-HW + 0.8, LOBBY + 0.8],
    [HW - 0.8, LOBBY + 0.8],
    [-HW + 0.8, END - 0.8],
    [HW - 0.8, END - 0.8],
  ])
    plant(px, pz);
  for (const s of [-1, 1]) {
    const tz = END - 1.0;
    const f = new Fire(root, s * 2.0, tz, { size: 0.32, light: 7, range: 10, embers: 8 });
    f.group.position.y = 1.4;
    box(0.12, 1.3, 0.12, 0x2a2420, [s * 2.0, 0.65, tz]);
    updaters.push((dt) => f.update(dt));
    colliders.push({ x: s * 2.0, z: tz, r: 0.25 });
  }

  // a clay pot with a leafy plant
  function plant(x, z) {
    b.add(new THREE.CylinderGeometry(0.28, 0.2, 0.45, 8), 0x9a5a3a, { pos: [x, 0.22, z] });
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      b.add(new THREE.ConeGeometry(0.12, 0.7, 4), [0x4a7a45, 0x5a8a50, 0x3e6a3c][k % 3], { pos: [x + Math.cos(a) * 0.12, 0.75, z + Math.sin(a) * 0.12], rot: [Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4] });
    }
    colliders.push({ x, z, r: 0.35 });
  }

  root.add(b.build(flatMat()));

  const motes = new Ash(scene, quality === 'high' ? 160 : 80, 24);
  motes.points.material.color.set(0x9fc4e8);
  motes.points.material.opacity = 0.4;

  // ---------------- ghost animation ----------------
  function animateGhost(g, t, dt) {
    const r = g.fig;
    const p = t + g.ph;
    r.root.position.y = 0.08 + Math.sin(p * 1.4) * 0.06; // drifting just above the floor
    r.legs.forEach((l, i) => (l.rotation.x = Math.sin(p * 0.8 + i) * 0.05));
    switch (g.pose) {
      case 'type':
        r.arms[0].rotation.x = -1.1 + Math.sin(p * 14) * 0.06;
        r.arms[1].rotation.x = -1.1 + Math.cos(p * 13) * 0.06;
        r.head.rotation.x = 0.15;
        break;
      case 'point':
        r.arms[1].rotation.x = -1.5 + Math.sin(p * 0.9) * 0.15;
        r.arms[0].rotation.x = -0.2;
        r.head.rotation.y = Math.sin(p * 0.5) * 0.2;
        break;
      case 'write':
        r.arms[1].rotation.x = -1.7 + Math.sin(p * 3) * 0.12;
        r.arms[1].rotation.z = Math.sin(p * 1.5) * 0.2;
        break;
      case 'present':
        r.arms[1].rotation.x = -0.9 + Math.sin(p * 1.6) * 0.35;
        r.arms[0].rotation.x = -0.6 + Math.cos(p * 1.3) * 0.2;
        r.head.rotation.y = Math.sin(p * 0.7) * 0.35;
        break;
      case 'controller':
        r.arms[0].rotation.x = -1.0 + Math.sin(p * 9) * 0.04;
        r.arms[1].rotation.x = -1.0 + Math.cos(p * 8) * 0.04;
        r.body.rotation.x = 0.12;
        break;
      case 'draw':
        r.arms[1].rotation.x = -1.2 + Math.sin(p * 2.2) * 0.12;
        r.arms[1].rotation.z = Math.cos(p * 2.2) * 0.12;
        r.head.rotation.x = 0.25;
        break;
      case 'hold':
        r.arms[0].rotation.x = -1.0;
        r.arms[1].rotation.x = -1.0;
        r.body.rotation.y = Math.sin(p * 0.6) * 0.15;
        break;
      case 'sit': {
        // seated on a stool, lifting a mug now and then
        r.root.position.y = -0.3;
        r.legs.forEach((l) => (l.rotation.x = -1.45));
        const sip = Math.max(0, Math.sin(p * 0.55)) ** 6;
        r.arms[1].rotation.x = -0.9 - sip * 1.1;
        r.arms[0].rotation.x = -0.7;
        r.head.rotation.x = 0.1 - sip * 0.35;
        r.head.rotation.y = Math.sin(p * 0.3) * 0.3 * (1 - sip);
        break;
      }
    }
    // ghosts brighten as the visitor comes near
    const o = g.dark ? 0.62 + g.glow * 0.2 + Math.sin(p * 2.3) * 0.06 : (g.faint ? 0.22 : 0.3) + g.glow * 0.35 + Math.sin(p * 3.1) * 0.04;
    for (const m of g.mats) m.opacity = o;
    g.aura.material.opacity = (g.faint ? 0.08 : 0.15) + g.glow * 0.35;
    if (g.lamp) g.lamp.intensity = (quality === 'high' ? 6 : 4) + g.glow * 5;
  }

  // ---------------- walk test ----------------
  const PR = 0.32;
  function walkable(wx, wz) {
    const { x, z } = toLocal(wx, wz);
    const inside = inRect(x, z, [-HW, 0, HW, END], PR) || inRect(x, z, DOOR, PR) || (HAS_CONF && (inRect(x, z, [CONF[0], CONF[1], CONF[2] - 0.6, CONF[3]], PR) || inRect(x, z, CONF_DOOR, PR))) || (HAS_LOUNGE && (inRect(x, z, [LNG[0] + 0.6, LNG[1], LNG[2], LNG[3]], PR) || inRect(x, z, LNG_DOOR, PR) || inRect(x, z, [SHOW[0] + 0.6, SHOW[1], SHOW[2], SHOW[3]], PR) || inRect(x, z, SHOW_DOOR, PR)));
    // (each side room stops at its own face of the main wall: the doorway is the only way through)
    if (!inside) return false;
    for (const c of colliders) {
      const dx = c.x - x;
      const dz = c.z - z;
      const rr = c.r + PR;
      if (dx * dx + dz * dz < rr * rr) return false;
    }
    return true;
  }

  for (const it of interactables) Object.assign(it, toWorld(it.x, it.z));
  const exit = toWorld(0, END + 1.4);
  const spawn = toWorld(0, END - 1.4);

  // which part of the hall the player is in, for the name shown on entering a side room
  const roomAt = (wx, wz) => {
    const { x, z } = toLocal(wx, wz);
    if (HAS_CONF && x < -HW - 0.4 && inRect(x, z, CONF)) return 'conference';
    if (HAS_LOUNGE && x > HW + 0.4 && inRect(x, z, LNG)) return 'lounge';
    if (HAS_LOUNGE && x > HW + 0.4 && inRect(x, z, SHOW)) return 'showroom';
    return 'main';
  };
  const roomBanner = { conference: ['The Conference Room', 'Freelance work'], lounge: ['The Lounge', 'Odd jobs and good causes'], showroom: ['The Showroom', 'For display only'] };

  return {
    name: 'The Hall of Echoes',
    roomAt,
    roomBanner,
    interactables,
    updaters,
    walkable,
    exits: [{ to: 'camp', x: exit.x, z: exit.z, r: 0.6 }],
    spawn: { x: spawn.x, z: spawn.z, heading: Math.atan2(-Math.SQRT1_2, -Math.SQRT1_2) },
    ambient: motes,
    clamp: (t) => {
      const l = toLocal(t.x, t.z);
      const w = toWorld(THREE.MathUtils.clamp(l.x, HAS_CONF ? CONF[0] + 5 : -Math.max(0, HW - 5), HAS_LOUNGE ? LNG[2] - 5 : Math.max(0, HW - 5)), THREE.MathUtils.clamp(l.z, 4, Math.max(4, END - 3)));
      t.x = w.x;
      t.z = w.z;
    },
    tick(dt, t, player, target, motion) {
      moon.position.set(target.x + 10, 24, target.z + 12);
      moon.target.position.copy(target);
      if (motion) motes.update(dt, player.x, player.z);
      const p = toLocal(player.x, player.z);
      for (const g of ghosts) {
        const want = Math.hypot(g.x - p.x, g.z - p.z) < (g.faint ? 2.2 : 3.4) ? 1 : 0;
        g.glow += (want - g.glow) * Math.min(1, dt * 4);
        animateGhost(g, t, dt);
      }
    },
  };
}

// ---------------- canvas textures ----------------
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let seed = 7;
const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function codeTex() {
  return canvasTex(160, 100, (g, w, h) => {
    g.fillStyle = '#0d1520';
    g.fillRect(0, 0, w, h);
    const cols = ['#5ad1ff', '#8fe3b0', '#c6a15b', '#d8c7a0'];
    for (let y = 8; y < h - 4; y += 9) {
      let x = 8 + Math.floor(r() * 3) * 10;
      const n = 1 + Math.floor(r() * 3);
      for (let k = 0; k < n; k++) {
        const len = 10 + r() * 40;
        g.fillStyle = cols[Math.floor(r() * cols.length)];
        g.fillRect(x, y, len, 4);
        x += len + 6;
      }
    }
  });
}

function chartTex(line = false) {
  return canvasTex(200, 140, (g, w, h) => {
    g.fillStyle = line ? '#0f1a14' : '#1a1712';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(216,199,160,0.25)';
    for (let y = 20; y < h; y += 24) {
      g.beginPath();
      g.moveTo(10, y);
      g.lineTo(w - 10, y);
      g.stroke();
    }
    const vals = [0.3, 0.45, 0.4, 0.6, 0.55, 0.75, 0.85];
    if (line) {
      g.strokeStyle = '#8fe3b0';
      g.lineWidth = 4;
      g.beginPath();
      vals.forEach((v, i) => g.lineTo(18 + i * 27, h - 14 - v * (h - 30)));
      g.stroke();
    } else {
      vals.forEach((v, i) => {
        g.fillStyle = i % 2 ? '#c6a15b' : '#d76b35';
        g.fillRect(16 + i * 26, h - 12 - v * (h - 30), 18, v * (h - 30));
      });
    }
  });
}

function formulaTex() {
  return canvasTex(220, 130, (g, w, h) => {
    g.fillStyle = '#1d2a24';
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(240,240,230,0.85)';
    g.font = 'italic 16px Georgia, serif';
    ['μ = Σx / n', 'σ² = Σ(x − μ)² / n', 'p < 0.05', 'F1 = 2PR / (P + R)'].forEach((t, i) => g.fillText(t, 12 + (i % 2) * 16, 26 + i * 27));
  });
}

function slideTex() {
  return canvasTex(220, 130, (g, w, h) => {
    g.fillStyle = '#e9e4d8';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#34343b';
    g.fillRect(14, 16, 120, 12);
    g.fillStyle = '#7a7a82';
    for (let i = 0; i < 4; i++) g.fillRect(22, 44 + i * 18, 70 + ((i * 29) % 50), 6);
    g.fillStyle = '#c6a15b';
    g.beginPath();
    g.arc(170, 78, 26, 0, Math.PI * 2);
    g.fill();
  });
}

function gameTex() {
  return canvasTex(220, 110, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#2b3550');
    sky.addColorStop(1, '#d76b35');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#141418';
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += 20) g.lineTo(x, h * 0.65 - Math.sin(x * 0.05) * 12);
    g.lineTo(w, h);
    g.fill();
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(w / 2, h / 2, 6, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = '#8fe3b0';
    g.fillRect(10, 10, 60, 6);
  });
}

function wireTex() {
  return canvasTex(140, 160, (g, w, h) => {
    g.fillStyle = '#efe9dc';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#3a3a44';
    g.lineWidth = 2;
    g.strokeRect(10, 10, w - 20, 20);
    g.strokeRect(10, 38, w - 20, 50);
    g.beginPath();
    g.moveTo(10, 38);
    g.lineTo(w - 10, 88);
    g.moveTo(w - 10, 38);
    g.lineTo(10, 88);
    g.stroke();
    for (let i = 0; i < 3; i++) g.strokeRect(10 + i * 42, 98, 36, 50);
  });
}

// A résumé on the left, a job on the right, linked lines between them, and a score ring.
function matchTex() {
  return canvasTex(220, 128, (g, w, h) => {
    g.fillStyle = '#121620';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#e8e2d4';
    g.fillRect(12, 14, 56, 100);
    g.fillRect(100, 14, 56, 100);
    g.fillStyle = '#5a6070';
    for (let i = 0; i < 6; i++) {
      g.fillRect(18, 24 + i * 14, 44 - (i % 3) * 8, 4);
      g.fillRect(106, 24 + i * 14, 40 - ((i + 1) % 3) * 8, 4);
    }
    g.strokeStyle = '#8fe3b0';
    g.lineWidth = 1.5;
    for (const [a, b] of [[0, 1], [2, 2], [3, 5], [5, 0]]) {
      g.beginPath();
      g.moveTo(66, 26 + a * 14);
      g.lineTo(102, 26 + b * 14);
      g.stroke();
    }
    // score ring
    const cx = 190;
    const cy = 64;
    g.lineWidth = 7;
    g.strokeStyle = '#2a3040';
    g.beginPath();
    g.arc(cx, cy, 20, 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = '#8fe3b0';
    g.beginPath();
    g.arc(cx, cy, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * 0.86);
    g.stroke();
    g.fillStyle = '#e8e2d4';
    g.font = '700 15px sans-serif';
    g.textAlign = 'center';
    g.fillText('86', cx, cy + 5);
  });
}

function comicTex() {
  return canvasTex(180, 140, (g, w, h) => {
    g.fillStyle = '#f2ecdf';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#1c1c20';
    g.lineWidth = 3;
    g.strokeRect(8, 8, 76, 58);
    g.strokeRect(92, 8, 80, 58);
    g.strokeRect(8, 74, 164, 58);
    g.fillStyle = '#c6a15b';
    g.beginPath();
    g.arc(46, 40, 14, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#812f35';
    g.fillRect(110, 30, 40, 28);
    g.fillStyle = '#fff';
    g.strokeStyle = '#1c1c20';
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(120, 96, 34, 14, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  });
}

// The projector slide in the conference room: a title and the names round the table.
function slideTexF(names) {
  return canvasTex(400, 200, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#24304a');
    bg.addColorStop(1, '#141a2a');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#e3c27f';
    g.font = '700 38px Cinzel, serif';
    g.textAlign = 'center';
    g.fillText('FREELANCING', w / 2, 52);
    g.fillRect(w / 2 - 90, 64, 180, 3);
    g.fillStyle = '#d8e2f0';
    const shown = names.slice(0, 6);
    const step = shown.length > 4 ? 18 : 22;
    g.font = `400 ${shown.length > 4 ? 16 : 19}px Georgia, serif`;
    shown.forEach((t, k) => g.fillText(t, w / 2, 92 + k * step));
    g.strokeStyle = 'rgba(227,194,127,0.6)';
    g.lineWidth = 3;
    g.strokeRect(6, 6, w - 12, h - 12);
  });
}

function signTexture(text) {
  return canvasTex(256, 90, (g, w, h) => {
    g.fillStyle = '#6a5038';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#2a2018';
    g.lineWidth = 6;
    g.strokeRect(3, 3, w - 6, h - 6);
    g.fillStyle = '#e3c27f';
    g.font = '700 40px Cinzel, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 2);
  });
}

function poolTexture() {
  return canvasTex(256, 256, (g) => {
    const grad = g.createRadialGradient(128, 128, 10, 128, 128, 128);
    grad.addColorStop(0, '#dff1ff');
    grad.addColorStop(0.5, '#4f7fb8');
    grad.addColorStop(1, '#14223a');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(230,245,255,0.45)';
    g.lineWidth = 3;
    for (const r of [30, 58, 86, 112]) {
      g.beginPath();
      g.arc(128, 128, r, 0.3, Math.PI * 1.6);
      g.stroke();
    }
  });
}

function roseTexture() {
  return canvasTex(256, 256, (g) => {
    g.fillStyle = '#0b1626';
    g.fillRect(0, 0, 256, 256);
    g.translate(128, 128);
    const cols = ['#3d6fb0', '#6fa0d8', '#8a3e52', '#c6a15b'];
    for (let i = 0; i < 12; i++) {
      g.save();
      g.rotate((i / 12) * Math.PI * 2);
      g.fillStyle = cols[i % cols.length];
      g.beginPath();
      g.ellipse(0, -72, 20, 46, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    g.fillStyle = '#c6a15b';
    g.beginPath();
    g.arc(0, 0, 26, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#141414';
    g.lineWidth = 6;
    for (let i = 0; i < 12; i++) {
      g.save();
      g.rotate((i / 12) * Math.PI * 2 + Math.PI / 12);
      g.beginPath();
      g.moveTo(0, -26);
      g.lineTo(0, -124);
      g.stroke();
      g.restore();
    }
    g.beginPath();
    g.arc(0, 0, 124, 0, Math.PI * 2);
    g.stroke();
  });
}
