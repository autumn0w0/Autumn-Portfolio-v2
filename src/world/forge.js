// The Forge of Creation (PRD 4.3): a blacksmith's workshop with a great furnace,
// an anvil where the smith works, and a pedestal for every skill with its gear floating above.
// Built in screen-aligned local coordinates (x right, z down the screen) inside a
// group turned 45°, like the dungeons.
import * as THREE from 'three';
import { Batch, flatMat, rng, PAL, glowTexture } from './geo.js';
import * as P from './props.js';
import { Fire } from './effects.js';
import { makeGear } from './gear.js';
import { makeSmith, bustFor } from './characters.js';
import { skills, forgeStations } from '../content.js';

// Pedestals stand 2.65 apart down each side; the room grows at the door end when a side
// holds more than five, so they never crowd together.
const SLOT = 2.65;
const SLOT0 = -5.3;
const PER_SIDE = Math.max(
  5,
  ...['left', 'right'].map((side) => forgeStations.filter((st) => st.side === side).reduce((n, st) => n + st.skills.filter((k) => skills.some((s) => s.key === k)).length, 0)),
);
const LAST = SLOT0 + (PER_SIDE - 1) * SLOT;
const GROW = Math.max(0, Math.ceil(LAST + 1.7) - 7); // how much longer than the original room
const ROOM = [-10, -7, 10, 7 + GROW];
const DOOR = [-1.2, ROOM[3] - 0.8, 1.2, ROOM[3] + 1.6]; // walkable passage out through the bottom wall
const TALL = 3.0;
const LOW = 0.55;
const FLOOR = [0x3d3833, 0x37322d, 0x433d36, 0x332e29];
const WALL = [0x4e4741, 0x453f39, 0x58504a];
const STEEL = 0x8a8f96;
const IRON = 0x3a3836;
const WOOD = 0x5a4532;
const WOOD_D = 0x3a2e24;

const inRect = (x, z, r, pad = 0) => x > r[0] + pad && x < r[2] - pad && z > r[1] + pad && z < r[3] - pad;

export function buildForge(scene, { quality = 'high' } = {}) {
  const rand = rng(303);
  const b = new Batch(41);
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
  const halo = (parent, color, size, opacity = 0.55) => {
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

  // ---------------- light ----------------
  scene.add(new THREE.HemisphereLight(0x5a5470, 0x2a1d14, 1.7));
  const sun = new THREE.DirectionalLight(0xffd2a0, 0.5);
  sun.position.set(10, 24, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
  Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 70 });
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  // ---------------- floor and walls ----------------
  const base = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshBasicMaterial({ color: 0x070605 }));
  base.rotation.x = -Math.PI / 2;
  base.position.y = -0.25;
  scene.add(base);
  const tile = new THREE.BoxGeometry(0.97, 0.2, 0.97);
  for (let x = ROOM[0] + 0.5; x < ROOM[2]; x += 1)
    for (let z = ROOM[1] + 0.5; z < ROOM[3]; z += 1)
      b.add(tile, FLOOR[Math.floor(rand() * FLOOR.length)], { pos: [x, -0.1 + rand() * 0.03, z], rot: [0, (rand() - 0.5) * 0.04, 0], jitter: 0.05 });
  for (let z = DOOR[1] + 0.8; z < DOOR[3]; z += 1) for (let x = -0.5; x <= 0.5; x += 1) b.add(tile, FLOOR[0], { pos: [x, -0.1, z] });

  const wallLine = (axis, fixed, from, to, h, gaps = []) => {
    for (let a = from; a < to - 0.01; a += 1) {
      const mid = a + 0.5;
      if (gaps.some(([g0, g1]) => mid > g0 && mid < g1)) continue;
      const hh = h === TALL ? h * (0.92 + rand() * 0.12) : h * (0.7 + rand() * 0.6);
      const c = WALL[Math.floor(rand() * WALL.length)];
      if (axis === 'x') box(1.02, hh, 0.6, c, [mid, hh / 2, fixed], { grad: 0.5 });
      else box(0.6, hh, 1.02, c, [fixed, hh / 2, mid], { grad: 0.5 });
    }
  };
  wallLine('x', ROOM[1] - 0.3, ROOM[0], ROOM[2], TALL);
  wallLine('z', ROOM[0] - 0.3, ROOM[1], ROOM[3], TALL);
  wallLine('z', ROOM[2] + 0.3, ROOM[1], ROOM[3], TALL);
  wallLine('x', ROOM[3] + 0.3, ROOM[0], ROOM[2], LOW, [[-1.3, 1.3]]);
  // timber beams along the top wall
  for (let x = -9; x <= 9; x += 3) box(0.35, TALL + 0.2, 0.4, WOOD_D, [x, (TALL + 0.2) / 2, ROOM[1] + 0.05], { grad: 0.3 });
  box(20.4, 0.35, 0.45, WOOD_D, [0, TALL - 0.1, ROOM[1] + 0.05]);
  // door frame at the bottom
  for (const s of [-1, 1]) box(0.45, 0.9, 0.6, WOOD_D, [s * 1.45, 0.45, ROOM[3] + 0.3]);

  // ---------------- the great furnace ----------------
  const FZ = ROOM[1] + 1.3;
  box(5.2, 3.6, 2.2, 0x4a3f38, [0, 1.8, FZ], { grad: 0.5 });
  box(5.6, 0.4, 2.5, 0x3a322c, [0, 3.7, FZ]);
  box(1.6, 3.0, 1.4, 0x3e3530, [0, 5.3, FZ - 0.3], { grad: 0.4 }); // chimney
  box(2.6, 0.25, 0.5, IRON, [0, 2.35, FZ + 1.1]);
  const mouth = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.6), emissive(0xff7a2e));
  mouth.position.set(0, 1.25, FZ + 1.12);
  root.add(mouth);
  const mouthCore = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.9), emissive(0xffd08a));
  mouthCore.position.set(0, 1.05, FZ + 1.13);
  root.add(mouthCore);
  halo(mouth, 0xff8a3d, 5.5, 0.5);
  const furnaceFire = new Fire(root, 0, FZ + 0.4, { size: 0.9, light: 0, embers: 40 });
  furnaceFire.group.position.y = 0.6;
  const furnaceLight = light(0, 1.6, FZ + 2.2, 0xff7a30, 30, 18);
  // bellows and coal
  box(1.2, 0.5, 0.9, 0x5a3a2a, [-3.4, 0.5, FZ + 0.6], { rot: [0.2, 0, 0] });
  box(0.12, 0.12, 1.4, WOOD_D, [-3.4, 0.8, FZ + 1.4]);
  for (let i = 0; i < 9; i++) P.rock(b, 2.8 + rand() * 1.4, FZ + 0.4 + rand() * 1.2, 0.25 + rand() * 0.2, rand, 0x1c1a19);
  colliders.push({ x: -1.6, z: FZ, r: 1.5 }, { x: 0, z: FZ, r: 1.5 }, { x: 1.6, z: FZ, r: 1.5 }, { x: -3.4, z: FZ + 0.6, r: 0.8 }, { x: 3.4, z: FZ + 0.9, r: 0.9 });
  updaters.push((dt, t) => {
    furnaceFire.update(dt);
    const k = 0.85 + Math.sin(t * 5) * 0.08 + Math.sin(t * 13) * 0.05;
    furnaceLight.intensity = 30 * k;
    mouth.material.color.setRGB(1 * k, 0.48 * k, 0.18 * k);
  });

  // ---------------- anvil and the smith ----------------
  const AX = 0;
  const AZ = -1.4;
  box(1.0, 0.6, 0.8, 0x4a3a2c, [AX, 0.3, AZ]); // stump
  box(0.6, 0.35, 0.5, IRON, [AX, 0.78, AZ]);
  box(1.3, 0.3, 0.6, 0x45434a, [AX, 1.08, AZ]);
  b.add(new THREE.ConeGeometry(0.28, 0.6, 4).rotateZ(-Math.PI / 2), 0x45434a, { pos: [AX + 0.92, 1.12, AZ], scale: [1, 1, 0.8] });
  const glowBar = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.07, 0.09), emissive(0xff9a40));
  glowBar.position.set(AX - 0.1, 1.27, AZ);
  root.add(glowBar);
  colliders.push({ x: AX, z: AZ, r: 0.9 });
  // quench trough
  box(1.8, 0.6, 0.8, WOOD_D, [-2.6, 0.3, AZ + 0.2]);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.6), new THREE.MeshLambertMaterial({ color: 0x24384a }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(-2.6, 0.58, AZ + 0.2);
  root.add(water);
  colliders.push({ x: -2.6, z: AZ + 0.2, r: 0.8 });

  const smith = makeSmith(); // model, apron and hammer: characters.js
  smith.root.position.set(AX + 1.25, 0, AZ);
  smith.root.rotation.y = -Math.PI / 2; // faces the anvil (−x)
  root.add(smith.root);
  colliders.push({ x: AX + 1.25, z: AZ, r: 0.5 });
  const sparks = new Sparks(root, AX - 0.05, 1.3, AZ);
  let lastBeat = 0;
  updaters.push((dt, t) => {
    // hammer rises slowly and falls fast, twice every 1.6 s
    const ph = (t % 0.8) / 0.8;
    const lift = ph < 0.75 ? ph / 0.75 : 1 - (ph - 0.75) / 0.25;
    smith.arms[1].rotation.x = -0.4 - lift * 1.5;
    smith.arms[0].rotation.x = -0.6;
    smith.body.rotation.x = 0.15 + lift * 0.05;
    smith.head.rotation.x = 0.25;
    const beat = Math.floor(t / 0.8);
    if (beat !== lastBeat) {
      lastBeat = beat;
      sparks.burst();
    }
    sparks.update(dt);
    glowBar.material.color.setRGB(1, 0.5 + Math.sin(t * 3) * 0.1, 0.2);
  });
  interactables.push({ id: 'smith', x: AX + 1.25, z: AZ + 0.2, r: 2.2, y: 2.3, label: 'Speak to the smith', bust: bustFor('smith', smith) });

  // ---------------- pedestals with floating gear ----------------
  // One pedestal per skill, in two rows along the sides of the forge, raised on a stone dais.
  const DZ = (SLOT0 + LAST) / 2; // the middle of the dais
  const DL = LAST - SLOT0 + 2.8; // and its length
  for (const side of [-1, 1]) {
    box(3.2, 0.16, DL, 0x4a4540, [side * 7.3, 0.08, DZ], { grad: 0.2 });
    box(3.4, 0.06, DL + 0.2, 0x3a3632, [side * 7.3, 0.03, DZ]);
  }
  const rows = { left: [], right: [] };
  for (const st of forgeStations) for (const key of st.skills) if (skills.some((s) => s.key === key)) rows[st.side].push({ key, st });
  const slotZ = (side, i) => SLOT0 + i * SLOT;
  const beamTex = beamTexture();
  for (const side of ['left', 'right']) {
    rows[side].forEach(({ key, st }, i) => {
      const skill = skills.find((s) => s.key === key);
      if (!skill) return;
      const x = side === 'left' ? -7.2 : 7.2;
      const z = slotZ(side, i);
      const C = st.color;
      // octagonal pedestal
      b.add(new THREE.CylinderGeometry(0.55, 0.65, 0.25, 8), WALL[0], { pos: [x, 0.28, z] });
      b.add(new THREE.CylinderGeometry(0.36, 0.44, 0.8, 8), WALL[2], { pos: [x, 0.8, z], grad: 0.4 });
      b.add(new THREE.CylinderGeometry(0.55, 0.45, 0.16, 8), WALL[0], { pos: [x, 1.28, z] });
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.025, 4, 24), emissive(C));
      rim.rotation.x = Math.PI / 2;
      rim.position.set(x, 1.37, z);
      root.add(rim);
      // soft beam of light rising from the pedestal
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.42, 1.2, 12, 1, true),
        new THREE.MeshBasicMaterial({ map: beamTex, color: C, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
      );
      beam.position.set(x, 1.95, z);
      root.add(beam);
      // the gear itself
      const gear = makeGear(skill.type, C);
      gear.scale.multiplyScalar(1.2);
      gear.position.set(x, 2.2, z);
      root.add(gear);
      halo(gear, C, 1.4, 0.3);
      colliders.push({ x, z, r: 0.6 });
      const ph = i * 0.9 + (side === 'left' ? 0 : 2);
      updaters.push((dt, t) => {
        gear.position.y = 2.2 + Math.sin(t * 1.3 + ph) * 0.1;
        gear.rotation.y = t * 0.7 + ph;
        beam.material.opacity = 0.28 + Math.sin(t * 1.7 + ph) * 0.07;
      });
      interactables.push({ id: `skill:${key}`, x: x + (side === 'left' ? 1.0 : -1.0), z, r: 1.35, y: 3.1, label: `Examine the ${skill.name}` });
    });
  }
  // one coloured light per group, so the pedestals glow without a light each
  for (const st of forgeStations) {
    const list = rows[st.side].filter((r) => r.st === st);
    if (!list.length) continue;
    const idx = rows[st.side].indexOf(list[0]);
    const zc = (slotZ(st.side, idx) + slotZ(st.side, idx + list.length - 1)) / 2;
    light(st.side === 'left' ? -6.6 : 6.6, 2.8, zc, st.color, 6 + list.length * 2, 7 + list.length * 1.5);
  }

  // ---------------- clutter, torches ----------------
  addCol(P.barrel(b, -4.6, -5.3));
  addCol(P.crate(b, 4.6, -5.0, 0.8, 0.2));
  addCol(P.barrel(b, 3.9, 6.2 + GROW));
  addCol(P.crate(b, -3.8, 6.1 + GROW, 0.8, 0.4));
  function addCol(l) {
    colliders.push(...l);
  }
  const torch = (x, z, dx, dz) => {
    box(0.16, 0.5, 0.16, 0x2a2420, [x + dx * 0.15, 1.7, z + dz * 0.15]);
    const f = new Fire(root, x + dx * 0.32, z + dz * 0.32, { size: 0.3, light: 7, range: 10, embers: 8 });
    f.group.position.y = 1.95;
    updaters.push((dt) => f.update(dt));
  };
  torch(ROOM[0] + 0.05, -1, 1, 0);
  torch(ROOM[2] - 0.05, -1, -1, 0);
  torch(ROOM[0] + 0.05, 5.5 + GROW, 1, 0);
  torch(ROOM[2] - 0.05, 5.5 + GROW, -1, 0);
  // hanging chains in front of the top wall
  for (const x of [-4, 4]) for (let k = 0; k < 6; k++) box(0.06, 0.18, 0.06, IRON, [x, TALL - 0.2 - k * 0.2, ROOM[1] + 0.6], { jitter: 0 });

  root.add(b.build(flatMat()));

  const embers = new Sparks(root, 0, 1.4, FZ + 1.4, 70, true);

  // ---------------- walk test ----------------
  const PR = 0.32;
  const rects = [ROOM, [DOOR[0], DOOR[1] - 1, DOOR[2], DOOR[3]]];
  function walkable(wx, wz) {
    const { x, z } = toLocal(wx, wz);
    if (!rects.some((r) => inRect(x, z, r, PR))) return false;
    for (const c of colliders) {
      const dx = c.x - x;
      const dz = c.z - z;
      const rr = c.r + PR;
      if (dx * dx + dz * dz < rr * rr) return false;
    }
    return true;
  }

  for (const it of interactables) Object.assign(it, toWorld(it.x, it.z));
  const exit = toWorld(0, ROOM[3] + 1.0);
  const spawn = toWorld(0, ROOM[3] - 1.6);

  return {
    name: 'The Forge of Creation',
    interactables,
    updaters,
    walkable,
    exits: [{ to: 'camp', x: exit.x, z: exit.z, r: 0.6 }],
    spawn: { x: spawn.x, z: spawn.z, heading: Math.atan2(-Math.SQRT1_2, -Math.SQRT1_2) },
    clamp: (t) => {
      const l = toLocal(t.x, t.z);
      const w = toWorld(THREE.MathUtils.clamp(l.x, -4, 4), THREE.MathUtils.clamp(l.z, -2, 3 + GROW));
      t.x = w.x;
      t.z = w.z;
    },
    tick(dt, t, player, target, motion) {
      sun.position.set(target.x + 10, 24, target.z + 12);
      sun.target.position.copy(target);
      if (motion) embers.update(dt);
    },
    ambient: embers,
  };
}

// Vertical fade for the light beams.
function beamTexture() {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(1, 'rgba(255,255,255,1)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Sparks from the anvil (bursts), or drifting embers from the furnace (continuous).
class Sparks {
  constructor(parent, x, y, z, n = 40, drift = false) {
    this.n = n;
    this.drift = drift;
    this.o = new THREE.Vector3(x, y, z);
    this.pos = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n).fill(drift ? 0 : 99);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.points = new THREE.Points(
      g,
      new THREE.PointsMaterial({
        map: glowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 32),
        color: 0xffa040,
        size: drift ? 0.12 : 0.1,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.points.frustumCulled = false;
    parent.add(this.points);
    if (drift) for (let i = 0; i < n; i++) this.spawn(i, Math.random() * 4);
    else this.pos.fill(-999);
  }
  spawn(i, life = 0) {
    const p = this.pos;
    const v = this.vel;
    if (this.drift) {
      p[i * 3] = this.o.x + (Math.random() - 0.5) * 2.2;
      p[i * 3 + 1] = this.o.y + Math.random() * 0.3;
      p[i * 3 + 2] = this.o.z + Math.random() * 0.6;
      v[i * 3] = (Math.random() - 0.5) * 0.5;
      v[i * 3 + 1] = 0.5 + Math.random() * 0.8;
      v[i * 3 + 2] = 0.3 + Math.random() * 0.6;
    } else {
      p[i * 3] = this.o.x;
      p[i * 3 + 1] = this.o.y;
      p[i * 3 + 2] = this.o.z;
      const a = Math.random() * Math.PI * 2;
      const s = 1.5 + Math.random() * 2.5;
      v[i * 3] = Math.cos(a) * s;
      v[i * 3 + 1] = 1.5 + Math.random() * 2.5;
      v[i * 3 + 2] = Math.sin(a) * s;
    }
    this.life[i] = life;
  }
  burst() {
    for (let i = 0; i < this.n; i++) if (Math.random() < 0.6) this.spawn(i);
  }
  update(dt) {
    const p = this.pos;
    const v = this.vel;
    const max = this.drift ? 4 : 0.6;
    for (let i = 0; i < this.n; i++) {
      this.life[i] += dt;
      if (this.life[i] > max) {
        if (this.drift) this.spawn(i);
        else p[i * 3 + 1] = -999;
        continue;
      }
      if (!this.drift) v[i * 3 + 1] -= 9 * dt;
      p[i * 3] += v[i * 3] * dt;
      p[i * 3 + 1] += v[i * 3 + 1] * dt;
      p[i * 3 + 2] += v[i * 3 + 2] * dt;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}
