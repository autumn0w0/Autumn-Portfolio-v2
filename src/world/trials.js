// Road trials: small arenas on the roads between the camp and each location.
// Beat the trial to pass through (and choose a reward); the location stays locked until then.
// Built like the interiors: screen-aligned local coordinates in a group turned 45°.
import * as THREE from 'three';
import { Batch, flatMat, rng, glowTexture } from './geo.js';
import { Fire, Ash, Mist } from './effects.js';
import { Player } from './player.js';
import { buildAkhilesh, buildAutumn, makeTwinDragon, bustFor } from './characters.js';
import { GEAR, SPELLS, GUN, autumnArsenal, hasGun } from '../game/build.js';
import * as sfx from '../game/sfx.js';

const inRect = (x, z, r, pad = 0) => x > r[0] + pad && x < r[2] - pad && z > r[1] + pad && z < r[3] - pad;
const toWorld = (x, z) => ({ x: (x + z) * Math.SQRT1_2, z: (z - x) * Math.SQRT1_2 });
const toLocal = (x, z) => ({ x: (x - z) * Math.SQRT1_2, z: (x + z) * Math.SQRT1_2 });

// ---------------- The Ember Pass (Forge road): fight off waves of ember spawn ----------------
export function buildTrialForge(scene, { quality = 'high' } = {}) {
  const rand = rng(4242);
  const b = new Batch(91);
  const updaters = [];
  const root = new THREE.Group();
  root.rotation.y = Math.PI / 4;
  scene.add(root);
  // a bigger arena than the first cut: oval 12.8 × 9.0, centred at z = CZ
  const ARENA = [-11, -10.9, 11, 6];
  const CZ = -2.3;
  const RX = 12.8;
  const RZ = 9.0;
  const DOOR = [-1.3, ARENA[3] - 1.5, 1.3, ARENA[3] + 3];
  const box = (w, h, d, c, pos, opt = {}) => b.add(new THREE.BoxGeometry(w, h, d), c, { pos, grad: 0.35, ...opt });

  // light: a red, smoky glow from the lava below
  scene.add(new THREE.HemisphereLight(0x8a7080, 0x3a1a0e, 2.2));
  const heat = new THREE.PointLight(0xff7a3a, 24, 30, 1.4);
  heat.position.set(0, 3.5, CZ);
  root.add(heat);
  const sun = new THREE.DirectionalLight(0xffb080, 0.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 70 });
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  // ground: dark volcanic flagstones with glowing cracks between them
  const base = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshBasicMaterial({ color: 0x120806 }));
  base.rotation.x = -Math.PI / 2;
  base.position.y = -0.4;
  scene.add(base);
  // molten rock shows only through the cracks between the arena's flagstones
  const lava = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: 0xc8461a, toneMapped: false }));
  lava.scale.set(RX + 0.4, RZ + 0.4, 1);
  lava.position.z = CZ;
  lava.rotation.x = -Math.PI / 2;
  lava.position.y = -0.22;
  root.add(lava);
  const tile = new THREE.BoxGeometry(0.9, 0.3, 0.9);
  for (let x = ARENA[0] - 3; x <= ARENA[2] + 3; x += 1)
    for (let z = ARENA[1] - 1; z <= ARENA[3] + 3; z += 1) {
      const inside = x > ARENA[0] - 0.5 && x < ARENA[2] + 0.5 && z > ARENA[1] - 0.5 && z < ARENA[3] + 0.5;
      const road = Math.abs(x) < 1.5 && z > ARENA[3];
      if (!inside && !road && rand() < 0.45) continue;
      const c = [0x4a3e36, 0x43382f, 0x52443a, 0x3c322b][Math.floor(rand() * 4)];
      b.add(tile, inside || road ? c : 0x2a2420, { pos: [x + (rand() - 0.5) * 0.08, -0.15 + rand() * 0.04 - (inside || road ? 0 : 0.15), z + (rand() - 0.5) * 0.08], rot: [0, (rand() - 0.5) * 0.2, 0], jitter: 0.08 });
    }
  updaters.push((dt, t) => lava.material.color.setRGB(0.8, 0.26 + Math.sin(t * 1.3) * 0.04, 0.08));

  // jagged rock spires around the edge
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2;
    const x = Math.cos(a) * (RX + 1.0) * (0.95 + rand() * 0.1);
    const z = CZ + Math.sin(a) * (RZ + 1.0) * (0.95 + rand() * 0.1);
    if (Math.abs(x) < 2.4 && (z > 5 || z < ARENA[1] + 0.6)) continue; // ways in and out
    const h = 1.5 + rand() * (z < CZ ? 3.5 : 1.2);
    b.add(new THREE.ConeGeometry(0.7 + rand() * 0.5, h, 5), [0x2a2420, 0x332a24][i % 2], { pos: [x, h / 2 - 0.1, z], rot: [rand() * 0.2, rand() * 3, rand() * 0.2], grad: 0.5 });
  }
  // the way on to the Forge: a portcullis between two pillars, raised when the trial is won
  for (const s of [-1, 1]) box(0.9, 3.4, 0.9, 0x3a3430, [s * 1.9, 1.7, ARENA[1] - 0.4]);
  box(4.7, 0.6, 0.9, 0x3a3430, [0, 3.6, ARENA[1] - 0.4]);
  const gate = new THREE.Group();
  for (let k = 0; k < 7; k++) gate.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 3.0, 0.1), new THREE.MeshLambertMaterial({ color: 0x2a2826 })).translateX(-1.3 + k * 0.43).translateY(1.5));
  for (let k = 0; k < 3; k++) gate.add(new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.1, 0.1), new THREE.MeshLambertMaterial({ color: 0x2a2826 })).translateY(0.6 + k * 1.0));
  gate.position.set(0, 0, ARENA[1] - 0.4);
  root.add(gate);
  // fires burning on top of rock spires beyond the edge (out of reach: the old floor
  // braziers trapped enemies that spawned beside them)
  for (const s of [-1, 1]) {
    const fx = s * 10.4;
    const fz = CZ - 6.6;
    b.add(new THREE.CylinderGeometry(0.55, 0.8, 2.2, 6), 0x2a2420, { pos: [fx, 1.0, fz], grad: 0.5 });
    const f = new Fire(root, fx, fz, { size: 0.55, light: 14, range: 16, embers: 18 });
    f.group.position.y = 2.3;
    updaters.push((dt) => f.update(dt));
  }
  root.add(b.build(flatMat()));
  const embers = new Ash(scene, quality === 'high' ? 260 : 130, 32);
  embers.points.material.color.set(0xff8a3d);
  embers.points.material.opacity = 0.7;

  const colliders = [];
  // walkable: an oval arena plus the road back down to the camp
  const PR = 0.32;
  function walkable(wx, wz) {
    const { x, z } = toLocal(wx, wz);
    const inOval = (x / RX) ** 2 + ((z - CZ) / RZ) ** 2 < 1;
    if (!inOval && !inRect(x, z, DOOR, PR)) return false;
    for (const c of colliders) if (Math.hypot(c.x - x, c.z - z) < c.r + PR) return false;
    return true;
  }

  // waves of enemies, coming in from the rocks
  const spawnPts = [
    [-9.6, -3.5],
    [9.6, -3.5],
    [-6.8, -8.0],
    [6.8, -8.0],
    [0, -9.0],
    [-10.2, 1.8],
    [10.2, 1.8],
  ].map(([x, z]) => toWorld(x, z));
  const NORMAL = [
    ['slime', 'slime', 'slime', 'imp'],
    ['slime', 'slime', 'imp', 'imp', 'imp'],
    ['imp', 'imp', 'slime', 'slime', 'brute'],
  ];
  // a retrial: more of them, and two brutes at the end
  const HARD = [
    ['slime', 'slime', 'slime', 'imp', 'imp'],
    ['slime', 'slime', 'imp', 'imp', 'imp', 'imp'],
    ['imp', 'imp', 'imp', 'slime', 'slime', 'brute', 'brute'],
  ];
  let WAVES = NORMAL;
  let gateUp = 0;
  updaters.push((dt) => {
    if (trial.state === 'won') gateUp = Math.min(1, gateUp + dt * 0.6);
    gate.position.y = gateUp * 3.2;
  });

  const trial = {
    id: 'forge',
    state: 'idle',
    wave: -1,
    waves: WAVES.length,
    t: 0,
    start(combat, emit, { hard = false } = {}) {
      this.combat = combat;
      this.emit = emit;
      this.state = 'intro';
      this.wave = -1;
      WAVES = hard ? HARD : NORMAL;
      this.t = 1.6;
      gateUp = 0; // shut again for a retry
    },
    update(dt) {
      if (this.state === 'intro' || this.state === 'between') {
        this.t -= dt;
        if (this.t <= 0) {
          this.wave++;
          this.state = 'fight';
          this.emit('wave', { n: this.wave + 1, of: WAVES.length });
          const cb = this.combat;
          WAVES[this.wave].forEach((type, i) => {
            const p = spawnPts[(i + this.wave * 2) % spawnPts.length];
            // staggered arrivals; ignored if the trial was restarted in the meantime
            setTimeout(() => this.combat === cb && !cb.dead && cb.spawn(type, p.x + (Math.random() - 0.5), p.z + (Math.random() - 0.5)), i * 350);
          });
          this.pending = WAVES[this.wave].length;
        }
      } else if (this.state === 'fight') {
        if (this.pending <= 0 && this.combat.enemies.length === 0) {
          if (this.wave >= WAVES.length - 1) {
            this.state = 'won';
            this.emit('won');
          } else {
            this.state = 'between';
            this.t = 1.8;
            this.emit('cleared', { n: this.wave + 1 });
          }
        }
      }
    },
    killed() {
      this.pending--;
    },
  };

  const exit = toWorld(0, ARENA[3] + 2.2);
  const spawn = toWorld(0, ARENA[3] - 0.4);
  return {
    name: 'The Ember Pass',
    interactables: [],
    updaters,
    walkable,
    trial,
    exits: [{ to: 'camp', x: exit.x, z: exit.z, r: 0.7 }],
    spawn: { x: spawn.x, z: spawn.z, heading: Math.atan2(-Math.SQRT1_2, -Math.SQRT1_2) },
    ambient: embers,
    clamp: (t) => {
      const l = toLocal(t.x, t.z);
      const w = toWorld(THREE.MathUtils.clamp(l.x, -5, 5), THREE.MathUtils.clamp(l.z, -5, 2));
      t.x = w.x;
      t.z = w.z;
    },
    tick(dt, t, player, target, motion) {
      sun.position.set(target.x + 10, 24, target.z + 12);
      sun.target.position.copy(target);
      if (motion) embers.update(dt, player.x, player.z);
    },
  };
}

// ---------------- The Restless Cloister (Hall road): survive the ghosts until the bell tolls ----------------
export function buildTrialHall(scene, { quality = 'high' } = {}) {
  const rand = rng(777);
  const b = new Batch(93);
  const updaters = [];
  const root = new THREE.Group();
  root.rotation.y = Math.PI / 4;
  scene.add(root);
  const ARENA = [-8.5, -7, 8.5, 6];
  const DOOR = [-1.3, ARENA[3] - 1.5, 1.3, ARENA[3] + 3];
  const box = (w, h, d, c, pos, opt = {}) => b.add(new THREE.BoxGeometry(w, h, d), c, { pos, grad: 0.35, ...opt });
  let DURATION = 55; // 70 on a retrial

  // light: cold moonlight, and a pale glow from the font
  scene.add(new THREE.HemisphereLight(0x7a88aa, 0x1a1e2a, 2.0));
  const moon = new THREE.DirectionalLight(0xb8c8ff, 1.3);
  moon.castShadow = true;
  moon.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
  Object.assign(moon.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 70 });
  moon.shadow.bias = -0.0008;
  moon.shadow.normalBias = 0.03;
  scene.add(moon, moon.target);
  const fontLight = new THREE.PointLight(0x7ff0ff, 14, 16, 1.4);
  fontLight.position.set(0, 1.6, -0.5);
  root.add(fontLight);

  // ground: pale, cracked cloister flagstones with moss in the joints
  const base = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshBasicMaterial({ color: 0x0a0c12 }));
  base.rotation.x = -Math.PI / 2;
  base.position.y = -0.4;
  scene.add(base);
  const moss = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshLambertMaterial({ color: 0x2a3a2c }));
  moss.scale.set(10.6, 7.6, 1);
  moss.position.set(0, -0.2, -0.5);
  moss.rotation.x = -Math.PI / 2;
  root.add(moss);
  const tile = new THREE.BoxGeometry(0.92, 0.3, 0.92);
  for (let x = ARENA[0] - 3; x <= ARENA[2] + 3; x += 1)
    for (let z = ARENA[1] - 1; z <= ARENA[3] + 3; z += 1) {
      const inside = x > ARENA[0] - 0.5 && x < ARENA[2] + 0.5 && z > ARENA[1] - 0.5 && z < ARENA[3] + 0.5;
      const road = Math.abs(x) < 1.5 && z > ARENA[3];
      if (!inside && !road && rand() < 0.5) continue;
      if (inside && rand() < 0.06) continue; // a few missing stones
      const c = [0x5a5e66, 0x52565e, 0x62666c, 0x4a4e56][Math.floor(rand() * 4)];
      b.add(tile, inside || road ? c : 0x2c3036, { pos: [x + (rand() - 0.5) * 0.06, -0.15 + rand() * 0.05 - (inside || road ? 0 : 0.15), z + (rand() - 0.5) * 0.06], rot: [0, (rand() - 0.5) * 0.12, 0], jitter: 0.06 });
    }

  // a ring of cloister pillars, some broken, with arches across the back
  const pillarPts = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const x = Math.cos(a) * 11.0;
    const z = -0.5 + Math.sin(a) * 8.0;
    if (Math.abs(x) < 2.6 && (z > 5 || z < -6.5)) continue; // ways in and out
    // pillars between the camera and the arena are only stumps, so they never hide the fight
    const broken = z > 0.5 || rand() < 0.3;
    const h = broken ? (z > 0.5 ? 0.6 + rand() * 0.8 : 1.2 + rand() * 1.4) : 4.2;
    box(0.8, 0.3, 0.8, 0x4a4e56, [x, 0.15, z]);
    b.add(new THREE.CylinderGeometry(0.3, 0.34, h, 8), 0x6a6e76, { pos: [x, 0.3 + h / 2, z], grad: 0.5 });
    if (!broken) box(0.8, 0.3, 0.8, 0x5a5e66, [x, 0.45 + h, z]);
    pillarPts.push({ x, z, broken, h });
  }
  // arches between neighbouring whole pillars at the back of the cloister
  for (let i = 0; i < pillarPts.length - 1; i++) {
    const p = pillarPts[i];
    const q = pillarPts[i + 1];
    if (p.broken || q.broken || p.z > -2 || q.z > -2) continue;
    const mx = (p.x + q.x) / 2;
    const mz = (p.z + q.z) / 2;
    const len = Math.hypot(q.x - p.x, q.z - p.z);
    b.add(new THREE.BoxGeometry(len, 0.5, 0.6), 0x5a5e66, { pos: [mx, 4.8, mz], rot: [0, -Math.atan2(q.z - p.z, q.x - p.x), 0] });
  }
  // the way on to the Hall: tall iron doors that swing open when the bell tolls
  for (const s of [-1, 1]) box(1.0, 4.4, 1.0, 0x4a4e56, [s * 2.0, 2.2, ARENA[1] - 0.5]);
  box(5.0, 0.7, 1.0, 0x4a4e56, [0, 4.6, ARENA[1] - 0.5]);
  const iron = new THREE.MeshLambertMaterial({ color: 0x22252c, flatShading: true });
  const doors = [-1, 1].map((s) => {
    const hinge = new THREE.Group();
    hinge.position.set(s * 1.5, 0, ARENA[1] - 0.5);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.5, 4.0, 0.14), iron);
    leaf.position.set(-s * 0.75, 2.0, 0);
    leaf.castShadow = true;
    hinge.add(leaf);
    for (let k = 0; k < 3; k++) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.18), new THREE.MeshLambertMaterial({ color: 0x3a3e46 }));
      band.position.set(-s * 0.75, 0.8 + k * 1.3, 0);
      hinge.add(band);
    }
    root.add(hinge);
    return { hinge, s };
  });

  // gravestones, some leaning, a few out in the open to hide behind
  const colliders = [];
  const grave = (x, z, rot, lean = 0, big = false) => {
    const w = big ? 0.9 : 0.65;
    const h = big ? 1.3 : 0.95;
    box(w, h, 0.2, [0x6a6e76, 0x5a5e66, 0x72767c][Math.floor(rand() * 3)], [x, h / 2 - 0.05, z], { rot: [lean, rot, lean * 0.5] });
    b.add(new THREE.CylinderGeometry(w / 2, w / 2, 0.2, 10, 1, false, 0, Math.PI), 0x6a6e76, { pos: [x, h - 0.05, z], rot: [Math.PI / 2 + lean, rot, Math.PI / 2] });
    colliders.push({ x, z, r: big ? 0.55 : 0.45 });
  };
  [
    [-4.6, -3.6, 0.2, 0.1, true],
    [4.8, -3.4, -0.3, -0.12, true],
    [-5.4, 2.6, 0.5, 0.15],
    [5.6, 2.2, -0.4, 0],
    [-8.2, -1.2, 1.2, 0.2],
    [8.4, -1.6, -1.1, -0.15],
    [-7.0, -4.8, 0.7, 0],
    [7.2, -4.6, -0.6, 0.2],
  ].forEach((g) => grave(...g));

  // the spectral font at the centre
  b.add(new THREE.CylinderGeometry(1.25, 1.4, 0.55, 12), 0x5a5e66, { pos: [0, 0.27, -0.5], grad: 0.4 });
  b.add(new THREE.CylinderGeometry(1.05, 1.05, 0.1, 12), 0x3a3e46, { pos: [0, 0.52, -0.5] });
  const water = new THREE.Mesh(new THREE.CircleGeometry(0.98, 24), new THREE.MeshBasicMaterial({ color: 0x5fd8e8, toneMapped: false, transparent: true, opacity: 0.85 }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, 0.58, -0.5);
  root.add(water);
  const fglow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(150,240,255,1)', 'rgba(80,200,255,0)', 64), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  fglow.position.set(0, 1.0, -0.5);
  fglow.scale.set(4, 4, 1);
  root.add(fglow);
  colliders.push({ x: 0, z: -0.5, r: 1.35 });
  updaters.push((dt, t) => {
    water.material.opacity = 0.75 + Math.sin(t * 2) * 0.1;
    fglow.material.opacity = 0.45 + Math.sin(t * 1.3) * 0.15;
    fontLight.intensity = 13 + Math.sin(t * 1.7) * 2;
  });

  // two candle stands by the doors: the only warm light here
  for (const s of [-1, 1]) {
    b.add(new THREE.CylinderGeometry(0.06, 0.12, 1.2, 6), 0x2a2420, { pos: [s * 3.4, 0.6, -6.0] });
    const f = new Fire(root, s * 3.4, -6.0, { size: 0.22, light: 6, range: 8, embers: 6 });
    f.group.position.y = 1.25;
    updaters.push((dt) => f.update(dt));
    colliders.push({ x: s * 3.4, z: -6.0, r: 0.3 });
  }
  root.add(b.build(flatMat()));

  // pale motes and ground mist
  const motes = new Ash(scene, quality === 'high' ? 160 : 80, 26);
  motes.points.material.color.set(0xaee8ff);
  motes.points.material.opacity = 0.55;
  const mistSpots = [
    [-5, 1],
    [5, 1],
    [0, -4.5],
    [-3, 4],
    [3.5, 4],
  ].map(([x, z]) => {
    const w = toWorld(x, z);
    return { x: w.x, z: w.z, s: 9, o: 0.16, y: 0.3 };
  });
  const mist = new Mist(scene, mistSpots);
  mist.items.forEach((it) => it.m.material.color.set(0x9ab8d8));
  updaters.push((dt) => mist.update(dt));

  const PR = 0.32;
  function walkable(wx, wz) {
    const { x, z } = toLocal(wx, wz);
    const inOval = (x / 10.0) ** 2 + ((z + 0.5) / 7.1) ** 2 < 1;
    if (!inOval && !inRect(x, z, DOOR, PR)) return false;
    for (const c of colliders) if (Math.hypot(c.x - x, c.z - z) < c.r + PR) return false;
    return true;
  }

  // ghosts rise from the graves and drift in from the edges
  const spawnPts = [
    [-7.5, -2.5],
    [7.5, -2.5],
    [-6.0, -5.6],
    [6.0, -5.6],
    [0, -6.0],
    [-8.4, 1.8],
    [8.4, 1.8],
    [-4.5, 4.4],
    [4.5, 4.4],
  ].map(([x, z]) => toWorld(x, z));
  // [time, ghost] — keeps coming until the bell
  const SCHEDULE = [
    [1, 'wisp'], [1.4, 'wisp'], [1.8, 'wisp'],
    [6, 'wisp'], [6.5, 'wisp'],
    [10, 'wailer'],
    [14, 'wisp'], [14.4, 'wisp'], [14.8, 'wisp'],
    [19, 'wailer'], [19.5, 'wisp'],
    [24, 'wisp'], [24.3, 'wisp'], [24.6, 'wisp'],
    [28, 'revenant'],
    [33, 'wailer'], [33.5, 'wailer'],
    [38, 'wisp'], [38.3, 'wisp'], [38.6, 'wisp'], [38.9, 'wisp'],
    [44, 'wailer'], [44.4, 'wisp'], [44.8, 'wisp'],
    [49, 'wisp'], [49.3, 'wisp'], [49.6, 'wisp'],
  ];
  // a retrial lasts longer, with more wailers and a second revenant
  const HARD_EXTRA = [
    [12, 'wisp'], [16, 'wailer'], [22, 'wisp'], [30, 'wailer'], [36, 'revenant'],
    [42, 'wisp'], [42.4, 'wisp'], [47, 'wailer'],
    [54, 'wisp'], [54.3, 'wisp'], [54.6, 'wisp'], [57, 'wailer'], [57.5, 'wailer'],
    [60, 'revenant'], [63, 'wisp'], [63.3, 'wisp'], [63.6, 'wisp'], [63.9, 'wisp'],
  ];
  let schedule = SCHEDULE;
  let MAX_ALIVE = 10;
  let doorsOpen = 0;
  updaters.push((dt) => {
    if (trial.state === 'won') doorsOpen = Math.min(1, doorsOpen + dt * 0.5);
    for (const d of doors) d.hinge.rotation.y = d.s * doorsOpen * 1.6;
  });

  const trial = {
    id: 'hall',
    state: 'idle',
    t: 0,
    start(combat, emit, { hard = false } = {}) {
      this.combat = combat;
      this.emit = emit;
      DURATION = hard ? 70 : 55;
      MAX_ALIVE = hard ? 12 : 10;
      schedule = hard ? [...SCHEDULE, ...HARD_EXTRA].sort((a, b) => a[0] - b[0]) : SCHEDULE;
      this.state = 'intro';
      this.t = -1.6;
      this.next = 0;
      this.shown = -1;
      doorsOpen = 0; // shut again for a retry
    },
    update(dt) {
      if (this.state === 'won' || this.state === 'idle') return;
      this.t += dt;
      if (this.t < 0) return;
      this.state = 'fight';
      const left = Math.max(0, DURATION - this.t);
      const sec = Math.ceil(left);
      if (sec !== this.shown) {
        this.shown = sec;
        this.emit('timer', { left: sec, of: DURATION });
      }
      // when the cloister is full, the next ghost waits its turn (none are skipped)
      while (this.next < schedule.length && schedule[this.next][0] <= this.t && this.combat.enemies.length < MAX_ALIVE) {
        // spawn away from the wanderer
        const p = this.combat.player.obj.position;
        const pts = spawnPts.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) > 4.5);
        const q = pts[Math.floor(Math.random() * pts.length)] || spawnPts[0];
        this.combat.spawn(schedule[this.next][1], q.x + (Math.random() - 0.5), q.z + (Math.random() - 0.5));
        this.next++;
      }
      if (left <= 0) {
        // the bell tolls: every ghost fades away
        for (const e of this.combat.enemies) {
          if (e.dummy) continue;
          e.dead = true;
          this.combat.bursts.emit(e.x, 1, e.z, e.color, 22, 3);
          this.combat.scene.remove(e.obj);
        }
        this.combat.enemies = [];
        this.combat.shots.forEach((s) => s.owner !== 'player' && (s.life = 0));
        this.state = 'won';
        this.emit('won');
      }
    },
    killed() {},
  };

  const exit = toWorld(0, ARENA[3] + 2.2);
  const spawn = toWorld(0, ARENA[3] - 0.4);
  return {
    name: 'The Restless Cloister',
    interactables: [],
    updaters,
    walkable,
    trial,
    exits: [{ to: 'camp', x: exit.x, z: exit.z, r: 0.7 }],
    spawn: { x: spawn.x, z: spawn.z, heading: Math.atan2(-Math.SQRT1_2, -Math.SQRT1_2) },
    ambient: motes,
    clamp: (t) => {
      const l = toLocal(t.x, t.z);
      const w = toWorld(THREE.MathUtils.clamp(l.x, -3, 3), THREE.MathUtils.clamp(l.z, -2.5, 2));
      t.x = w.x;
      t.z = w.z;
    },
    tick(dt, t, player, target, motion) {
      moon.position.set(target.x - 8, 24, target.z + 12);
      moon.target.position.copy(target);
      if (motion) motes.update(dt, player.x, player.z);
    },
  };
}

// ---------------- The Trapped Descent (Dungeons road): an S-shaped trap run to the door ----------------
// The path zig-zags up the screen in five stretches, and every stretch mixes traps:
// spikes under swinging blades, vents over spikes, boulders chasing you through fire.
// Built on a 1-unit grid in local (screen-aligned) coordinates: x right, z down the screen.
export function buildTrialDungeons(scene, { quality = 'high' } = {}) {
  const rand = rng(1313);
  const b = new Batch(95);
  const updaters = [];
  const root = new THREE.Group();
  root.rotation.y = Math.PI / 4;
  scene.add(root);
  const lam = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
  const add = (geo, m, x, y, z, parent = root) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.castShadow = true;
    o.receiveShadow = true;
    parent.add(o);
    return o;
  };

  // ---- the path: cell rectangles [x0, z0, x1, z1] (inclusive cell centres) ----
  // each stretch is 6 tiles wide (three 2×2 spike blocks across)
  const RECTS = [
    [-17, 3, -13, 9], // the way in from the camp
    [-17, -3, 14, 2], // 1 → right
    [9, -16, 14, -4], // 2 ↑ up on the right
    [-17, -22, 14, -17], // 3 ← left
    [-17, -35, -12, -23], // 4 ↑ up on the left
    [-17, -41, 14, -36], // 5 → right, to the door
    [0, -24, 2, -23], // alcove off stretch 3
    [-5, -43, -3, -42], // alcoves off stretch 5
    [5, -43, 7, -42],
  ];
  const floor = new Set();
  for (const [x0, z0, x1, z1] of RECTS) for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) floor.add(`${x},${z}`);
  const isFloor = (x, z) => floor.has(`${Math.round(x)},${Math.round(z)}`);
  const DOOR_X = 14.5;
  const DOOR_Z = -38.5;

  // light: a dim crypt, lit by wall torches
  scene.add(new THREE.HemisphereLight(0x8a8098, 0x2a2018, 2.6));
  const key = new THREE.DirectionalLight(0xc8b8a0, 1.0);
  key.castShadow = true;
  key.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
  Object.assign(key.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 70 });
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 0.03;
  scene.add(key, key.target);
  const base = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshBasicMaterial({ color: 0x07070a }));
  base.rotation.x = -Math.PI / 2;
  base.position.y = -0.4;
  scene.add(base);

  // ---- traps: where spikes go (no plain tile there) ----
  const SPIKE_RECTS = [
    [-9, -3, 6, 2], // under the blades of stretch 1
    [9, -14, 14, -7], // under the vents of stretch 2
    [-17, -33, -12, -26], // under the blades of stretch 4
    [-11, -41, -2, -36], // the start of stretch 5
  ];
  const inSpikes = (x, z) => SPIKE_RECTS.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);

  // floor tiles and walls: a wall on every empty cell next to the path. Walls on the camera side
  // of a stretch are kept low so they never hide the wanderer.
  const tile = new THREE.BoxGeometry(0.96, 0.3, 0.96);
  for (let x = -20; x <= 17; x++)
    for (let z = -46; z <= 12; z++) {
      if (floor.has(`${x},${z}`)) {
        if (!inSpikes(x, z)) b.add(tile, [0x4a4440, 0x423c38, 0x524a44, 0x3c3632][Math.floor(rand() * 4)], { pos: [x + (rand() - 0.5) * 0.05, -0.15 + rand() * 0.04, z], rot: [0, (rand() - 0.5) * 0.1, 0], jitter: 0.06 });
        continue;
      }
      let near = false;
      for (let dx = -1; dx <= 1 && !near; dx++) for (let dz = -1; dz <= 1 && !near; dz++) near = floor.has(`${x + dx},${z + dz}`);
      if (!near) continue;
      const low = floor.has(`${x},${z - 1}`) || floor.has(`${x},${z - 2}`) || floor.has(`${x - 1},${z - 1}`) || floor.has(`${x + 1},${z - 1}`);
      const h = low ? 0.55 : 2.2 + rand() * 0.5;
      b.add(new THREE.BoxGeometry(1.02, h, 1.02), [0x3a3430, 0x342e2a, 0x302a26][Math.floor(rand() * 3)], { pos: [x, h / 2 - 0.1, z], grad: 0.35 });
    }

  // the door at the end of stretch 5, glowing in the east wall
  const doorGlow = add(new THREE.PlaneGeometry(2.6, 3), new THREE.MeshBasicMaterial({ color: 0x8fd4ff, toneMapped: false, transparent: true, opacity: 0.7 }), DOOR_X + 0.95, 1.5, DOOR_Z);
  doorGlow.rotation.y = -Math.PI / 2;
  for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(0.7, 3.6, 0.7), 0x4a4440, { pos: [DOOR_X + 0.9, 1.8, DOOR_Z + s * 1.6], grad: 0.35 });
  b.add(new THREE.BoxGeometry(0.8, 0.6, 3.9), 0x4a4440, { pos: [DOOR_X + 0.9, 3.7, DOOR_Z], grad: 0.35 });
  const doorLight = new THREE.PointLight(0x8fd4ff, 10, 9, 1.6);
  doorLight.position.set(DOOR_X, 1.5, DOOR_Z);
  root.add(doorLight);
  updaters.push((dt, t) => (doorGlow.material.opacity = 0.55 + Math.sin(t * 2) * 0.15));

  // torches on the far walls of each stretch
  for (const [x, z] of [
    [-15, -3.9], [-4, -3.9], [6, -3.9], [14.9, -10], [6, -22.9], [-7, -22.9],
    [-17.9, -29], [-10, -41.9], [1, -41.9], [10, -41.9], [-15, 9.5],
  ]) {
    const f = new Fire(root, x, z, { size: 0.26, light: 10, range: 11, embers: 5 });
    f.group.position.y = 1.9;
    updaters.push((dt) => f.update(dt));
  }

  // ---- trap clock; a retrial runs it faster ----
  let hard = false;
  let T = 0;
  const hurt = (dmg, lx, lz) => {
    const w = toWorld(lx, lz);
    trial.combat?.hurt(dmg, w.x, w.z);
  };
  const here = () => toLocal(trial.combat.player.x, trial.combat.player.z);

  // spikes: a checkerboard of 2×2 blocks per field; half glows, spikes, then the other half
  const spikes = [];
  const spikeGeo = new THREE.ConeGeometry(0.09, 0.55, 4);
  const steel = lam(0xb0b4ba);
  SPIKE_RECTS.forEach(([x0, z0, x1, z1], f) => {
    for (let x = x0; x <= x1; x++)
      for (let z = z0; z <= z1; z++) {
        if (!floor.has(`${x},${z}`)) continue;
        const plate = add(new THREE.BoxGeometry(0.94, 0.3, 0.94), lam(0x4e4640, { emissive: 0x000000 }), x, -0.15, z);
        const g = new THREE.Group();
        g.position.set(x, -0.6, z);
        root.add(g);
        for (const [dx, dz] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22], [0, 0]]) add(spikeGeo, steel, dx, 0.27, dz, g);
        // a checkerboard of 2×2 blocks: two tiles on, two off, from each field's corner
        const blk = (Math.floor((x - x0) / 2) + Math.floor((z - z0) / 2)) % 2;
        spikes.push({ x, z, plate, g, off: blk ? 1.2 : 0, fOff: f * 0.55 });
      }
  });

  // blades: a pendulum swinging across its stretch. axis 'z' swings across a stretch running
  // left-right; axis 'x' across one running up the screen.
  const bladeMat = lam(0xc8ccd2, { emissive: 0x1a1a1a });
  // long arms, so each blade sweeps the full 6-tile width
  const ARM = 6.7;
  const blades = [
    { x: -7, z: -0.5, axis: 'z', ph: 0 },
    { x: -2, z: -0.5, axis: 'z', ph: 1.6 },
    { x: 3, z: -0.5, axis: 'z', ph: 3.1 },
    { x: -14.5, z: -27.5, axis: 'x', ph: 0.8 },
    { x: -14.5, z: -31.5, axis: 'x', ph: 2.4 },
    { x: 3, z: -38.5, axis: 'z', ph: 0.4 },
    { x: 9, z: -38.5, axis: 'z', ph: 2.0 },
  ].map((bl) => {
    const pivot = new THREE.Group();
    pivot.position.set(bl.x, ARM + 0.9, bl.z);
    root.add(pivot);
    add(new THREE.BoxGeometry(0.08, ARM - 0.2, 0.08), lam(0x2a2826), 0, -(ARM - 0.2) / 2, 0, pivot);
    // blades swinging towards the camera are seen edge-on, so they're thicker, with a glowing rim
    const thick = bl.axis === 'z' ? 0.28 : 0.06;
    const blade = add(new THREE.CylinderGeometry(0.95, 0.95, thick, 18, 1, false, 0, Math.PI), bladeMat, 0, -ARM, 0, pivot);
    const rim = add(new THREE.TorusGeometry(0.95, 0.05, 4, 18, Math.PI), new THREE.MeshBasicMaterial({ color: 0xffd0a0, toneMapped: false }), 0, -ARM, 0, pivot);
    rim.castShadow = false;
    // the blade's flat side faces along the corridor, so its edge cuts across it
    if (bl.axis === 'z') {
      blade.rotation.set(0, 0, Math.PI / 2);
      rim.rotation.set(0, Math.PI / 2, -Math.PI / 2);
    } else {
      blade.rotation.set(Math.PI / 2, 0, Math.PI);
      rim.rotation.set(0, 0, Math.PI);
    }
    // a dark patch on the floor shows where the blade will pass
    const mark = new THREE.Mesh(new THREE.CircleGeometry(0.65, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false }));
    mark.rotation.x = -Math.PI / 2;
    mark.position.set(bl.x, 0.04, bl.z);
    root.add(mark);
    return { ...bl, pivot, mark };
  });

  // vents: a flame jet from a wall, `len` long, along `dir`
  const vents = [
    { x: 8.6, z: -6, dir: [1, 0], len: 6, ph: 0 },
    { x: 14.4, z: -9, dir: [-1, 0], len: 6, ph: 0.65 },
    { x: 8.6, z: -12, dir: [1, 0], len: 6, ph: 1.3 },
    { x: 14.4, z: -15, dir: [-1, 0], len: 6, ph: 1.95 },
    { x: 5.5, z: -22.4, dir: [0, 1], len: 6, ph: 0 },
    { x: -2, z: -16.6, dir: [0, -1], len: 6, ph: 0.9 },
    { x: -8, z: -22.4, dir: [0, 1], len: 6, ph: 1.8 },
    { x: -13, z: -16.6, dir: [0, -1], len: 6, ph: 0.45 },
  ].map((v) => {
    const [dx, dz] = v.dir;
    const mouth = add(new THREE.BoxGeometry(0.5, 0.4, 0.5), new THREE.MeshBasicMaterial({ color: 0x3a1408, toneMapped: false }), v.x - dx * 0.2, 0.5, v.z - dz * 0.2);
    const flame = new THREE.Group();
    flame.position.set(v.x, 0.6, v.z);
    flame.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, 0, dz));
    root.add(flame);
    for (const [r, c, o] of [
      [0.45, 0xd76b35, 0.6],
      [0.3, 0xffb050, 0.75],
      [0.15, 0xfff0c8, 0.9],
    ]) {
      // wide at the wall, narrowing across the corridor
      const g = new THREE.ConeGeometry(r, v.len, 8, 1, true).translate(0, v.len / 2, 0); // base at the wall
      flame.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })));
    }
    const light = new THREE.PointLight(0xff8a3d, 0, 7, 1.6);
    light.position.set(v.x + (dx * v.len) / 2, 0.8, v.z + (dz * v.len) / 2);
    root.add(light);
    return { ...v, mouth, flame, light };
  });

  // boulders: rolling along a stretch in three lanes, from `from` along `dir` for `len`
  const lanes = [
    { from: [14.4, -19.5], dir: [-1, 0], len: 31.5, across: [0, 1], every: 1.5 }, // stretch 3, from behind you
    { from: [14, -38.5], dir: [-1, 0], len: 31, across: [0, 1], every: 1.7 }, // stretch 5, from the door
  ];
  lanes.forEach((l) => (l.t = 0.6));
  const boulders = [];
  const rockMat = lam(0x5a524a);

  updaters.push((dt, t) => {
    const live = trial.state === 'run';
    T += dt * (hard ? 1.3 : 1);
    const pl = trial.combat && live ? here() : null;

    // spikes: 2.4 s per field, each half glows 0.55 s, then spikes for 0.65 s
    for (const sp of spikes) {
      const ph = (T + sp.off + sp.fOff) % 2.4;
      const glow = ph < 0.55;
      const up = ph >= 0.55 && ph < 1.2;
      sp.plate.material.emissive.setRGB(glow ? 0.35 + Math.sin(t * 30) * 0.1 : 0, glow ? 0.06 : 0, 0);
      sp.g.position.y += ((up ? 0.02 : -0.6) - sp.g.position.y) * Math.min(1, dt * (up ? 30 : 8));
      if (pl && up && Math.abs(pl.x - sp.x) < 0.5 && Math.abs(pl.z - sp.z) < 0.5) hurt(1, sp.x - 0.6, sp.z);
    }
    // blades
    for (const bl of blades) {
      const th = 0.56 * Math.sin(T * 1.9 + bl.ph);
      const off = Math.sin(th) * ARM; // where the edge is, across the stretch
      const low = Math.cos(th); // the patch darkens as the blade swings down past it
      bl.mark.material.opacity = 0.2 + 0.4 * low ** 6;
      if (bl.axis === 'z') bl.mark.position.z = bl.z + off;
      else bl.mark.position.x = bl.x + off;
      if (bl.axis === 'z') {
        bl.pivot.rotation.x = -th;
        if (pl && Math.abs(pl.x - bl.x) < 0.45 && Math.abs(pl.z - (bl.z + off)) < 0.6) hurt(1, bl.x, bl.z + off);
      } else {
        bl.pivot.rotation.z = th;
        if (pl && Math.abs(pl.z - bl.z) < 0.45 && Math.abs(pl.x - (bl.x + off)) < 0.6) hurt(1, bl.x + off, bl.z);
      }
    }
    // vents: 2.6 s, 0.6 s warning, 0.9 s of fire
    for (const v of vents) {
      const ph = (T + v.ph) % 2.6;
      const warn = ph < 0.6;
      const fire = ph >= 0.6 && ph < 1.5;
      v.mouth.material.color.setHex(warn ? (Math.floor(t * 16) % 2 ? 0xff6a2a : 0x7a2a10) : fire ? 0xffb050 : 0x3a1408);
      const k = fire ? Math.min(1, (ph - 0.6) * 8) : 0;
      v.flame.scale.set(1 + Math.sin(t * 33) * 0.08 * k, Math.max(0.001, k), 1 + Math.sin(t * 40) * 0.08 * k);
      v.flame.visible = k > 0.01;
      v.light.intensity = fire ? 14 : 0;
      if (pl && fire) {
        const rx = pl.x - v.x;
        const rz = pl.z - v.z;
        const along = rx * v.dir[0] + rz * v.dir[1];
        const perp = Math.abs(rx * v.dir[1] - rz * v.dir[0]);
        if (along > -0.2 && along < v.len && perp < 0.6) hurt(1, v.x, v.z);
      }
    }
    // boulders
    if (live)
      for (const l of lanes) {
        l.t -= dt;
        if (l.t > 0) continue;
        l.t = l.every / (hard ? 1.4 : 1) + Math.random() * 0.5;
        const o = [-2, 0, 2][Math.floor(Math.random() * 3)];
        const x = l.from[0] + l.across[0] * o;
        const z = l.from[1] + l.across[1] * o;
        const m = add(new THREE.DodecahedronGeometry(0.85, 0), rockMat, x, 0.85, z);
        boulders.push({ m, x, z, l, d: 0, v: hard ? 8 : 6.2 });
      }
    for (const bo of boulders) {
      const step = bo.v * dt;
      bo.d += step;
      bo.x += bo.l.dir[0] * step;
      bo.z += bo.l.dir[1] * step;
      bo.m.position.set(bo.x, 0.85, bo.z);
      bo.m.rotation.z += bo.l.dir[0] * step / 0.85;
      bo.m.rotation.x -= bo.l.dir[1] * step / 0.85;
      if (pl && Math.hypot(pl.x - bo.x, pl.z - bo.z) < 0.85 + 0.35) hurt(1, bo.x - bo.l.dir[0], bo.z - bo.l.dir[1]);
      if (bo.d > bo.l.len) {
        root.remove(bo.m);
        bo.gone = true;
      }
    }
    for (let i = boulders.length - 1; i >= 0; i--) if (boulders[i].gone) boulders.splice(i, 1);
  });

  root.add(b.build(flatMat()));
  const dust = new Ash(scene, quality === 'high' ? 140 : 70, 30);
  dust.points.material.color.set(0xb8a890);
  dust.points.material.opacity = 0.4;

  const PR = 0.3;
  function walkable(wx, wz) {
    const { x, z } = toLocal(wx, wz);
    return isFloor(x - PR, z - PR) && isFloor(x + PR, z - PR) && isFloor(x - PR, z + PR) && isFloor(x + PR, z + PR);
  }

  const trial = {
    id: 'dungeons',
    state: 'idle',
    start(combat, emit, opts = {}) {
      this.combat = combat;
      this.emit = emit;
      hard = !!opts.hard;
      T = 0;
      lanes.forEach((l) => (l.t = 0.6));
      for (const bo of boulders) root.remove(bo.m);
      boulders.length = 0;
      this.state = 'run';
    },
    update() {
      if (this.state !== 'run') return;
      const p = here();
      if (p.x > DOOR_X - 1.6 && p.z < -35.5) {
        this.state = 'won';
        this.emit('won');
      }
    },
    killed() {},
  };

  const exit = toWorld(-15, 9.4);
  const spawn = toWorld(-15, 7.4);
  return {
    name: 'The Trapped Descent',
    interactables: [],
    updaters,
    walkable,
    trial,
    exits: [{ to: 'camp', x: exit.x, z: exit.z, r: 0.6 }],
    spawn: { x: spawn.x, z: spawn.z, heading: Math.atan2(-Math.SQRT1_2, -Math.SQRT1_2) },
    ambient: dust,
    clamp: (t) => {
      const l = toLocal(t.x, t.z);
      const w = toWorld(THREE.MathUtils.clamp(l.x, -8, 5), THREE.MathUtils.clamp(l.z, -32, -5));
      t.x = w.x;
      t.z = w.z;
    },
    tick(dt, t, player, target, motion) {
      key.position.set(target.x + 8, 24, target.z + 10);
      key.target.position.copy(target);
      if (motion) dust.update(dt, player.x, player.z);
    },
  };
}

// ---------------- The Rune Archive (Academy road): step on the runes in the order they light ----------------
// Six rune plates ring a lectern. Each round the plates flash a sequence (3, then 4, then 5
// runes); step on them in the same order while ink and paper attack. A wrong rune hurts and
// replays the sequence. A retrial: longer sequences, quicker flashes, more enemies.
export function buildTrialAcademy(scene, { quality = 'high' } = {}) {
  const rand = rng(2024);
  const b = new Batch(97);
  const updaters = [];
  const root = new THREE.Group();
  root.rotation.y = Math.PI / 4;
  scene.add(root);
  const CZ = -0.5; // centre of the hall
  const DOOR = [-1.3, 5.5, 1.3, 9];
  const box = (w, h, d, c, pos, opt = {}) => b.add(new THREE.BoxGeometry(w, h, d), c, { pos, grad: 0.35, ...opt });

  // light: warm candlelight in a dark library
  scene.add(new THREE.HemisphereLight(0x8a7a68, 0x1e1812, 2.2));
  const key = new THREE.DirectionalLight(0xffe0b0, 0.8);
  key.castShadow = true;
  key.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
  Object.assign(key.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 70 });
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 0.03;
  scene.add(key, key.target);
  const base = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshBasicMaterial({ color: 0x0a0908 }));
  base.rotation.x = -Math.PI / 2;
  base.position.y = -0.4;
  scene.add(base);

  // floor: dark wood boards inside, a ring of stone round the plates
  for (let x = -11; x <= 11; x++)
    for (let z = -10; z <= 9; z++) {
      const inside = (x / 9.6) ** 2 + ((z - CZ) / 7.6) ** 2 < 1;
      const road = Math.abs(x) <= 1 && z > 5;
      if (!inside && !road) continue;
      const r = Math.hypot(x, z - CZ);
      const c = r > 3.6 && r < 5.8 ? [0x5a5248, 0x524a40][(x + z) & 1] : [0x4a3626, 0x42301f, 0x523c2a][Math.floor(rand() * 3)];
      b.add(new THREE.BoxGeometry(0.98, 0.3, 0.98), c, { pos: [x, -0.15 + rand() * 0.03, z], jitter: 0.04 });
    }
  // bookshelves round the edge: tall at the back, low in front so they never hide the fight
  const spines = [0x6a2a2a, 0x2a4a6a, 0x3a5a3a, 0x6a5a2a, 0x4a2a5a, 0x7a4a2a];
  for (let i = 0; i < 30; i++) {
    const a = (i / 30) * Math.PI * 2;
    const x = Math.cos(a) * 10.4;
    const z = CZ + Math.sin(a) * 8.3;
    if (Math.abs(x) < 2.4 && (z > 5 || z < -7.4)) continue; // the way in, and the sealed door
    const front = z > CZ + 1.5;
    const h = front ? 0.9 : 3.6 + rand() * 0.8;
    const rot = -a + Math.PI / 2;
    box(1.9, h, 0.7, 0x3a2818, [x, h / 2, z], { rot: [0, rot, 0] });
    for (let k = 0; k < (front ? 1 : 4); k++)
      for (let s = -3; s <= 3; s++)
        b.add(new THREE.BoxGeometry(0.2, 0.62, 0.5), spines[Math.floor(rand() * spines.length)], {
          pos: [x + Math.cos(rot) * s * 0.24 + Math.sin(rot) * 0.12, 0.45 + k * 0.85, z - Math.sin(rot) * s * 0.24 + Math.cos(rot) * 0.12],
          rot: [0, rot, (rand() - 0.5) * 0.15],
        });
  }
  // the sealed door at the back, with a rune that breaks when you win
  for (const s of [-1, 1]) box(0.9, 4.6, 0.9, 0x4a3a2a, [s * 1.8, 2.3, -8.1]);
  box(4.5, 0.6, 0.9, 0x4a3a2a, [0, 4.7, -8.1]);
  const seal = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 4.0), new THREE.MeshBasicMaterial({ color: 0xc8b0ff, transparent: true, opacity: 0.6, toneMapped: false, side: THREE.DoubleSide }));
  seal.position.set(0, 2.1, -8.0);
  root.add(seal);

  // floating candles
  for (const [x, z] of [
    [-6.5, -5],
    [6.5, -5],
    [-8, 1],
    [8, 1],
  ]) {
    const f = new Fire(root, x, z, { size: 0.22, light: 8, range: 10, embers: 4 });
    f.group.position.y = 2.6;
    b.add(new THREE.CylinderGeometry(0.08, 0.08, 0.4, 6), 0xece2cc, { pos: [x, 2.4, z] });
    updaters.push((dt, t) => {
      f.group.position.y = 2.6 + Math.sin(t * 1.3 + x) * 0.12;
      f.update(dt);
    });
  }

  // the lectern, and the sigil that floats above it
  b.add(new THREE.CylinderGeometry(0.55, 0.7, 0.3, 8), 0x3a2818, { pos: [0, 0.15, CZ] });
  b.add(new THREE.CylinderGeometry(0.16, 0.2, 1.0, 6), 0x4a3626, { pos: [0, 0.75, CZ] });
  b.add(new THREE.BoxGeometry(0.9, 0.1, 0.65), 0x4a3626, { pos: [0, 1.3, CZ], rot: [-0.35, 0, 0] });

  // six rune glyphs, drawn once
  const GLYPHS = [
    [[[20, 108], [64, 20], [108, 108]], [[40, 72], [88, 72]]],
    [[[64, 18], [64, 110]], [[30, 40], [98, 88]], [[98, 40], [30, 88]]],
    [[[28, 28], [100, 28], [28, 100], [100, 100]]],
    [[[64, 16], [106, 64], [64, 112], [22, 64], [64, 16]], [[64, 46], [64, 82]]],
    [[[30, 20], [30, 108]], [[30, 20], [96, 50], [30, 70]], [[30, 70], [100, 108]]],
    [[[24, 64], [104, 64]], [[64, 24], [64, 104]], [[38, 38], [90, 38], [90, 90], [38, 90], [38, 38]]],
  ];
  const COLORS = [0xff7a5a, 0x7ad4ff, 0x8fe3b0, 0xf0c45a, 0xc8a0ff, 0xff8fd0];
  const glyphTex = GLYPHS.map((paths) => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const g = cv.getContext('2d');
    g.strokeStyle = '#fff';
    g.lineWidth = 11;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const path of paths) {
      g.beginPath();
      path.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
    }
    return new THREE.CanvasTexture(cv);
  });
  const RING = 4.7;
  const plates = GLYPHS.map((_, i) => {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(a) * RING;
    const z = CZ + Math.sin(a) * RING * 0.92;
    const slab = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.0, 0.16, 6), new THREE.MeshLambertMaterial({ color: 0x3a342e, flatShading: true, emissive: 0x000000 }));
    slab.position.set(x, 0.08, z);
    slab.receiveShadow = true;
    root.add(slab);
    const glyph = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25), new THREE.MeshBasicMaterial({ map: glyphTex[i], color: COLORS[i], transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false }));
    glyph.rotation.x = -Math.PI / 2;
    glyph.position.set(x, 0.18, z);
    root.add(glyph);
    const light = new THREE.PointLight(COLORS[i], 0, 5, 1.6);
    light.position.set(x, 1, z);
    root.add(light);
    return { i, x, z, slab, glyph, light, lit: 0, state: 'idle' };
  });
  const sigil = new THREE.Sprite(new THREE.SpriteMaterial({ map: glyphTex[0], color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
  sigil.scale.set(1.3, 1.3, 1);
  sigil.position.set(0, 2.7, CZ);
  root.add(sigil);

  root.add(b.build(flatMat()));
  const motes = new Ash(scene, quality === 'high' ? 120 : 60, 24);
  motes.points.material.color.set(0xffe0a0);
  motes.points.material.opacity = 0.45;

  const PR = 0.32;
  const colliders = [{ x: 0, z: CZ, r: 0.75 }];
  function walkable(wx, wz) {
    const { x, z } = toLocal(wx, wz);
    const inOval = (x / 9.4) ** 2 + ((z - CZ) / 7.3) ** 2 < 1;
    if (!inOval && !inRect(x, z, DOOR, PR)) return false;
    for (const c of colliders) if (Math.hypot(c.x - x, c.z - z) < c.r + PR) return false;
    return true;
  }

  const spawnPts = [
    [-8.5, -2],
    [8.5, -2],
    [-6, -5.8],
    [6, -5.8],
    [0, -6.8],
    [-8, 2.5],
    [8, 2.5],
  ].map(([x, z]) => toWorld(x, z));

  // ---- the puzzle ----
  let opts = { lengths: [3, 4, 5], flash: 0.6, gap: 0.25, spawnEvery: 3.6, maxAlive: 5 };
  const trial = {
    id: 'academy',
    state: 'idle',
    start(combat, emit, o = {}) {
      this.combat = combat;
      this.emit = emit;
      opts = o.hard
        ? { lengths: [4, 5, 6], flash: 0.45, gap: 0.2, spawnEvery: 2.6, maxAlive: 7 }
        : { lengths: [3, 4, 5], flash: 0.6, gap: 0.25, spawnEvery: 3.6, maxAlive: 5 };
      this.run = (this.run || 0) + 1; // so a timer from an earlier attempt never fires into this one
      this.round = -1;
      this.spawnT = 1.5;
      this.onPlate = -1;
      seal.material.opacity = 0.6;
      seal.visible = true;
      plates.forEach((pl) => (pl.state = 'idle'));
      this.state = 'run';
      this.next(1.4);
    },
    // begin the next round after a pause
    next(delay) {
      this.round++;
      const len = opts.lengths[this.round];
      this.seq = [];
      while (this.seq.length < len) {
        const k = Math.floor(Math.random() * 6);
        if (k !== this.seq[this.seq.length - 1]) this.seq.push(k);
      }
      this.show(delay);
    },
    // flash the sequence (again)
    show(delay) {
      this.phase = 'show';
      this.idx = 0;
      this.showT = -delay;
      plates.forEach((pl) => (pl.state = 'idle'));
      this.emit('progress', { label: `Round ${this.round + 1} of ${opts.lengths.length}`, text: 'Watch the runes', frac: 0 });
    },
    update(dt) {
      if (this.state !== 'run') return;
      const c = this.combat;
      // ink and paper keep coming
      this.spawnT -= dt;
      if (this.spawnT <= 0 && c.enemies.length < opts.maxAlive) {
        this.spawnT = opts.spawnEvery;
        const p = c.player.obj.position;
        const pts = spawnPts.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) > 4);
        const q = pts[Math.floor(Math.random() * pts.length)] || spawnPts[0];
        c.spawn(Math.random() < 0.62 ? 'inkling' : 'pageflyer', q.x, q.z);
      }
      const step = opts.flash + opts.gap;
      if (this.phase === 'show') {
        this.showT += dt;
        const k = Math.floor(this.showT / step);
        const inFlash = this.showT >= 0 && this.showT % step < opts.flash;
        plates.forEach((pl) => (pl.state = 'idle'));
        if (this.showT >= 0 && k < this.seq.length && inFlash) {
          plates[this.seq[k]].state = 'flash';
          sigil.material.map = glyphTex[this.seq[k]];
          sigil.material.color.setHex(COLORS[this.seq[k]]);
          sigil.material.opacity = 1;
        } else sigil.material.opacity = 0;
        if (this.showT >= this.seq.length * step) {
          this.phase = 'input';
          this.idx = 0;
          this.onPlate = -1; // standing on the first rune already counts
          this.emit('progress', { label: `Round ${this.round + 1} of ${opts.lengths.length}`, text: `Runes 0 / ${this.seq.length}`, frac: 0 });
        }
      } else if (this.phase === 'input') {
        // stepping onto a plate presses it (once, until you step off)
        const l = toLocal(c.player.x, c.player.z);
        const on = plates.find((pl) => Math.hypot(pl.x - l.x, pl.z - l.z) < 0.85);
        const id = on ? on.i : -1;
        if (id !== this.onPlate && on) {
          if (on.i === this.seq[this.idx]) {
            on.state = 'done';
            this.idx++;
            this.emit('progress', { label: `Round ${this.round + 1} of ${opts.lengths.length}`, text: `Runes ${this.idx} / ${this.seq.length}`, frac: this.idx / this.seq.length });
            if (this.idx >= this.seq.length) {
              plates.forEach((pl) => (pl.state = 'won'));
              c.bursts.emit(c.player.x, 1.2, c.player.z, 0xffe0a0, 30, 3);
              if (this.round >= opts.lengths.length - 1) this.win();
              else {
                this.phase = 'pause';
                const run = this.run;
                setTimeout(() => this.state === 'run' && this.run === run && this.next(0.4), 1300);
              }
            }
          } else if (!plates.some((pl) => pl.state === 'done' && pl.i === on.i && this.seq.slice(0, this.idx).includes(on.i))) {
            // the wrong rune: it bites, and the sequence plays again
            on.state = 'wrong';
            const w = toWorld(on.x, on.z);
            c.hurt(1, w.x, w.z);
            this.phase = 'pause';
            const run = this.run;
            setTimeout(() => this.state === 'run' && this.run === run && this.show(0.3), 900);
          }
        }
        this.onPlate = id;
      }
    },
    win() {
      this.state = 'won';
      const c = this.combat;
      for (const e of c.enemies) {
        if (e.dummy) continue;
        e.dead = true;
        c.bursts.emit(e.x, 1, e.z, e.color, 22, 3);
        c.scene.remove(e.obj);
      }
      c.enemies = [];
      c.shots.forEach((s) => s.owner !== 'player' && (s.life = 0));
      this.emit('progress', null);
      this.emit('won');
    },
    killed() {},
  };

  // plates and the seal animate from their state
  updaters.push((dt, t) => {
    for (const pl of plates) {
      const want = { idle: 0, flash: 1, done: 0.7, wrong: 1, won: 0.9 }[pl.state];
      pl.lit += (want - pl.lit) * Math.min(1, dt * 14);
      const col = new THREE.Color(pl.state === 'wrong' ? 0xff3a2a : pl.state === 'won' ? 0xfff0c8 : COLORS[pl.i]);
      pl.glyph.material.color.copy(col);
      pl.glyph.material.opacity = 0.32 + pl.lit * 0.68;
      pl.slab.material.emissive.copy(col).multiplyScalar(pl.lit * 0.35);
      pl.light.color.copy(col);
      pl.light.intensity = pl.lit * 10;
    }
    if (trial.state === 'won') seal.material.opacity = Math.max(0, seal.material.opacity - dt * 0.4);
    else seal.material.opacity = 0.45 + Math.sin(t * 2) * 0.12;
    sigil.position.y = 2.7 + Math.sin(t * 2) * 0.1;
  });

  const exit = toWorld(0, 8.4);
  const spawn = toWorld(0, 6.2);
  return {
    name: 'The Rune Archive',
    interactables: [],
    updaters,
    walkable,
    trial,
    exits: [{ to: 'camp', x: exit.x, z: exit.z, r: 0.7 }],
    spawn: { x: spawn.x, z: spawn.z, heading: Math.atan2(-Math.SQRT1_2, -Math.SQRT1_2) },
    ambient: motes,
    clamp: (t) => {
      const l = toLocal(t.x, t.z);
      const w = toWorld(THREE.MathUtils.clamp(l.x, -2.5, 2.5), THREE.MathUtils.clamp(l.z, -2.5, 2));
      t.x = w.x;
      t.z = w.z;
    },
    tick(dt, t, player, target, motion) {
      key.position.set(target.x - 8, 24, target.z + 12);
      key.target.position.copy(target);
      if (motion) motes.update(dt, player.x, player.z);
    },
  };
}


// ---------------- The Last Watch (Gate road): the dragon, Autumn, then Akhilesh ----------------
// Stage 1: a dragon at the far end of a moonlit terrace. It breathes fire only along rows and
// columns (glowing red first), rains fireballs, summons ember spawn, and now and then lowers
// its head to the ground: strike it then for double damage. Below half health it is enraged.
// Stage 2: Autumn, the masked wanderer from the bonfire. A plain fight: twin daggers, black magic
// and glowing green skulls that home in on you. When he falls he tells you who he really is.
// Stage 3: Akhilesh, who fights with every weapon, spell, relic and accessory you did not choose.
// With nothing but the dagger from the fire, Akhilesh has all of it (the secret ending).
export function buildTrialGate(scene, { quality = 'high' } = {}) {
  const rand = rng(909);
  const b = new Batch(99);
  const updaters = [];
  const root = new THREE.Group();
  root.rotation.y = Math.PI / 4;
  scene.add(root);
  const AX = 12; // the terrace: x -12…12, z -8…8 (local)
  const AZ0 = -8;
  const AZ1 = 8;
  const DOOR = [-1.3, AZ1 - 0.5, 1.3, AZ1 + 3];
  const box = (w, h, d, c, pos, opt = {}) => b.add(new THREE.BoxGeometry(w, h, d), c, { pos, grad: 0.35, ...opt });
  const lam = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, emissive: 0x000000, ...extra });

  // light: a pale, silvery moon over the last terrace (so the grey dragon and Autumn read as grey)
  scene.add(new THREE.HemisphereLight(0x9a98a8, 0x18161a, 2.3));
  const moon = new THREE.DirectionalLight(0xe4e0f0, 1.2);
  moon.castShadow = true;
  moon.shadow.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
  Object.assign(moon.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 80 });
  moon.shadow.bias = -0.0008;
  moon.shadow.normalBias = 0.03;
  scene.add(moon, moon.target);
  const base = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshBasicMaterial({ color: 0x0c0608 }));
  base.rotation.x = -Math.PI / 2;
  base.position.y = -0.4;
  scene.add(base);

  // the terrace: big pale flagstones, with the grid of rows and columns the dragon burns along
  for (let x = -AX; x <= AX; x++)
    for (let z = AZ0 - 5; z <= AZ1 + 3; z++) {
      const inside = z <= AZ1 && z >= AZ0 - 5;
      const road = Math.abs(x) <= 1 && z > AZ1;
      if (!inside && !road) continue;
      const c = z < AZ0 ? 0x2a282c : [0x58545a, 0x504c52, 0x605c62, 0x48444a][((x + 100) % 2) * 2 + ((z + 100) % 2)];
      b.add(new THREE.BoxGeometry(0.97, 0.3, 0.97), c, { pos: [x, -0.15 + rand() * 0.03, z], jitter: 0.04 });
    }
  // low parapets on the sides and in front, so nothing hides the fight
  for (let z = AZ0 - 4; z <= AZ1; z += 2) for (const s of [-1, 1]) box(0.8, 0.9, 1.9, 0x3a2e30, [s * (AX + 0.9), 0.45, z]);
  for (let x = -AX; x <= AX; x += 2) if (Math.abs(x) > 1.5) box(1.9, 0.6, 0.8, 0x3a2e30, [x, 0.3, AZ1 + 0.9]);
  // the Eternal Gate itself, far behind the dragon
  for (const s of [-1, 1]) box(1.6, 9, 1.6, 0x2a2024, [s * 4.2, 4.5, AZ0 - 9]);
  box(10, 1.4, 1.6, 0x2a2024, [0, 9.4, AZ0 - 9]);
  const gateGlow = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 8.4), new THREE.MeshBasicMaterial({ color: 0xffb070, transparent: true, opacity: 0.25, toneMapped: false }));
  gateGlow.position.set(0, 4.3, AZ0 - 8.9);
  root.add(gateGlow);
  // braziers at the corners
  for (const [x, z] of [
    [-AX - 0.2, AZ1 - 0.5],
    [AX + 0.2, AZ1 - 0.5],
    [-AX - 0.2, AZ0 + 0.5],
    [AX + 0.2, AZ0 + 0.5],
  ]) {
    b.add(new THREE.CylinderGeometry(0.35, 0.25, 1.0, 7), 0x2a2420, { pos: [x, 0.5, z] });
    const f = new Fire(root, x, z, { size: 0.45, light: 10, range: 12, embers: 10 });
    f.group.position.y = 1.1;
    updaters.push((dt) => f.update(dt));
  }
  root.add(b.build(flatMat()));
  const ash = new Ash(scene, quality === 'high' ? 200 : 100, 30);
  ash.points.material.color.set(0xff9a6a);
  ash.points.material.opacity = 0.55;

  // ================= the dragon =================
  const dragon = new THREE.Group();
  dragon.position.set(0, 0, AZ0 - 5.2);
  root.add(dragon);
  // the Twin Dragon (characters.js): a black fire head and a grey ice head on one armoured body
  const D = makeTwinDragon();
  dragon.add(D.root);
  const { torso, wings, heads } = D;
  const dmats = D.mats;
  // where each head sits relative to the shared head point (up, and lowered to the ground), and
  // where each neck leaves the shoulders: [fire (on its right), ice (on its left)]
  const OFF_UP = [new THREE.Vector3(-1.7, 0.6, 0.8), new THREE.Vector3(1.4, 1.6, 0.2)];
  const OFF_DOWN = [new THREE.Vector3(-1.1, 0, 0), new THREE.Vector3(1.1, 0.15, -0.3)];
  const NECK_BASES = [new THREE.Vector3(-0.8, 3.4, 1.6), new THREE.Vector3(0.8, 3.6, 1.4)];
  const HEAD_UP = new THREE.Vector3(0, 4.6, 2.6);
  const HEAD_DOWN = new THREE.Vector3(0, 1.1, 5.6);
  let headK = 0; // 0 up, 1 lowered
  const headPos = new THREE.Vector3();

  // ---- strips, circles and cones: telegraphs and fire ----
  const fx = [];
  const tele = (mesh, life, opts = {}) => {
    fx.push({ mesh, life, max: life, ...opts });
    return mesh;
  };
  const flatMesh = (geo, color, opacity, additive = false) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
    m.rotation.x = -Math.PI / 2;
    return m;
  };
  // a row (axis 'x', at local z = at) or a column (axis 'z', at local x = at), two tiles wide
  const strips = [];
  function strip(axis, at, warn, burn) {
    const len = axis === 'x' ? AX * 2 + 1 : AZ1 - AZ0 + 1;
    const geo = axis === 'x' ? new THREE.PlaneGeometry(len, 2) : new THREE.PlaneGeometry(2, len);
    const m = flatMesh(geo, 0xff3a2a, 0.15);
    m.position.set(axis === 'x' ? 0 : at, 0.06, axis === 'x' ? at : (AZ0 + AZ1) / 2);
    root.add(m);
    strips.push({ axis, at, m, t: 0, warn, burn });
  }
  const circles = [];
  function fireball(lx, lz, warn = 1.1) {
    const m = flatMesh(new THREE.CircleGeometry(1.3, 28), 0xff5a2a, 0.15);
    m.position.set(lx, 0.07, lz);
    root.add(m);
    const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 0), new THREE.MeshBasicMaterial({ color: 0xffb050, toneMapped: false }));
    ball.visible = false;
    root.add(ball);
    circles.push({ lx, lz, m, ball, t: 0, warn });
  }
  // fireballs leave burning patches behind for a few seconds
  const embers = [];
  function emberPatch(lx, lz, life) {
    const m = flatMesh(new THREE.CircleGeometry(0.95, 24), 0xff6a20, 0.5, true);
    m.position.set(lx, 0.05, lz);
    root.add(m);
    embers.push({ lx, lz, m, life, max: life });
  }
  // the tail sweep: when the wanderer crowds the front rows, the dragon lashes its tail across them
  let sweep = null;
  let tailWhip = 0;
  let tailDir = 1;
  const SWEEP_ROWS = 5; // the rows nearest the dragon
  // Akhilesh's fight: the terrace's edges break away in rings as his health drops.
  // Each ring takes 2 tiles off the sides and 1 off the front and back.
  let crum = 0;
  const crumble = { next: 0, warn: null, voids: [], debris: [] };
  const bounds = (k) => ({ x0: -AX - 0.5 + 2 * k, x1: AX + 0.5 - 2 * k, z0: AZ0 - 0.5 + k, z1: AZ1 + 0.5 - k });
  function ringMesh(k, color, opacity, additive) {
    const a = bounds(k);
    const n = bounds(k + 1);
    const sh = new THREE.Shape();
    sh.moveTo(a.x0, a.z0).lineTo(a.x1, a.z0).lineTo(a.x1, a.z1).lineTo(a.x0, a.z1).lineTo(a.x0, a.z0);
    const hole = new THREE.Path();
    hole.moveTo(n.x0, n.z0).lineTo(n.x0, n.z1).lineTo(n.x1, n.z1).lineTo(n.x1, n.z0).lineTo(n.x0, n.z0);
    sh.holes.push(hole);
    const m = flatMesh(new THREE.ShapeGeometry(sh), color, opacity, additive);
    m.position.y = 0.04;
    root.add(m);
    return m;
  }
  function clearHazards() {
    for (const e of embers) remove(e.m);
    embers.length = 0;
    if (sweep) {
      remove(sweep.m);
      if (sweep.bar) remove(sweep.bar);
    }
    sweep = null;
    tailWhip = 0;
  }
  function clearCrumble() {
    if (crumble.warn) remove(crumble.warn.m);
    crumble.warn = null;
    for (const m of crumble.voids) remove(m);
    for (const d of crumble.debris) remove(d.m);
    crumble.voids.length = 0;
    crumble.debris.length = 0;
    crumble.next = 0;
    crum = 0;
  }
  const minionPts = [
    [-AX + 1, AZ0 + 1.5],
    [AX - 1, AZ0 + 1.5],
  ];

  // ================= Autumn =================
  let autumn = null; // stage 3: Akhilesh's body (a Player built with buildAkhilesh)
  let A = null; // its fighting state
  let shade = null; // stage 2: Autumn's body (a Player built with buildAutumn)
  let S2 = null; // and his fighting state
  const leaves = [];

  const PR = 0.32;
  function walkable(wx, wz) {
    const { x, z } = toLocal(wx, wz);
    // the way out is sealed while the fight is on
    if (crum && trial.state === 'run') {
      const n = bounds(crum);
      return x > n.x0 + PR && x < n.x1 - PR && z > n.z0 + PR && z < n.z1 - PR;
    }
    if (inRect(x, z, DOOR, PR)) return trial.state !== 'run' || z < AZ1 + 0.4;
    return x > -AX - 0.5 + PR && x < AX + 0.5 - PR && z > AZ0 - 0.5 + PR && z < AZ1 + 0.5 - PR;
  }
  const inArena = (x, z) => {
    const n = bounds(crum);
    return x > n.x0 + 0.8 && x < n.x1 - 0.8 && z > n.z0 + 0.8 && z < n.z1 - 0.8;
  };

  // ---- geometry helpers for hits ----
  const segDist = (px, pz, ax, az, bx, bz) => {
    const vx = bx - ax;
    const vz = bz - az;
    const k = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / (vx * vx + vz * vz || 1)));
    return Math.hypot(px - (ax + vx * k), pz - (az + vz * k));
  };
  // a flat strip on the ground in world space, from a to b
  function worldStrip(ax, az, bx, bz, width, color, opacity) {
    const len = Math.hypot(bx - ax, bz - az) || 0.01;
    const g = new THREE.Group();
    g.position.set((ax + bx) / 2, 0.08, (az + bz) / 2);
    g.rotation.y = Math.atan2(bx - ax, bz - az);
    const m = flatMesh(new THREE.PlaneGeometry(width, len), color, opacity);
    g.add(m);
    scene.add(g);
    g.material = m.material;
    return g;
  }
  function worldCircle(x, z, r, color, opacity) {
    const m = flatMesh(new THREE.CircleGeometry(r, 32), color, opacity);
    m.position.set(x, 0.08, z);
    scene.add(m);
    return m;
  }
  function worldCone(x, z, fx_, fz_, range, arc, color, opacity) {
    const m = flatMesh(new THREE.RingGeometry(0.3, range, 24, 1, 0, THREE.MathUtils.degToRad(arc)), color, opacity);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = Math.atan2(-fz_, fx_) - THREE.MathUtils.degToRad(arc / 2);
    m.position.set(x, 0.08, z);
    scene.add(m);
    return m;
  }
  // the warning for a spear thrust: a long strip from (x, z) along (fx_, fz_)
  function worldLance(x, z, fx_, fz_, range, width, color, opacity) {
    const m = flatMesh(new THREE.PlaneGeometry(width, range).translate(0, range / 2, 0), color, opacity);
    m.rotation.z = Math.atan2(-fx_, -fz_); // the strip's +y lands on (fx_, fz_) once laid flat
    m.position.set(x, 0.08, z);
    scene.add(m);
    return m;
  }
  const remove = (m) => m.parent?.remove(m);

  // ============ the trial ============
  let o = {};
  const trial = {
    id: 'gate',
    dragonObj: dragon,
    state: 'idle',
    start(combat, emit, opts = {}) {
      this.combat = combat;
      this.emit = emit;
      this.hard = !!opts.hard;
      this.run = (this.run || 0) + 1;
      // clean up an earlier attempt
      for (const s of strips) remove(s.m);
      strips.length = 0;
      for (const c of circles) {
        remove(c.m);
        remove(c.ball);
      }
      circles.length = 0;
      for (const f of fx) remove(f.mesh);
      fx.length = 0;
      clearHazards();
      clearCrumble();
      if (this.cheatShot) remove(this.cheatShot);
      this.cheatShot = null;
      if (autumn) scene.remove(autumn.obj);
      autumn = null;
      A = null;
      if (shade) scene.remove(shade.obj);
      shade = null;
      S2 = null;
      this.au = null;
      // a fresh dragon every attempt (dying to Autumn used to leave it sunk and hidden)
      this.drakeDown = false;
      this.fallT = 0;
      this.headT = 0;
      this.sinceHead = 0;
      this.lastMove = null;
      dragon.visible = true;
      dragon.position.y = 0;
      dragon.rotation.z = 0;
      headK = 0;
      o = this.hard ? { dragonHp: 100, gap: 0.8, warn: 0.75, burn: 1.0, minions: 4 } : { dragonHp: 70, gap: 1.1, warn: 0.95, burn: 1.0, minions: 3 };
      this.phase = 'dragon';
      this.arsenal = autumnArsenal();
      this.ending = this.arsenal.unarmed ? 'secret' : 'autumn';
      // the dragon's hit box is its head
      const hw = toWorld(HEAD_UP.x, dragon.position.z + HEAD_UP.z);
      this.drake = combat.addBoss({
        x: hw.x,
        z: hw.z,
        obj: new THREE.Group(),
        mats: dmats,
        color: 0xff7a3a,
        hp: o.dragonHp,
        r: 1.6,
        contact: 0,
        isDragon: true,
        think() {},
      });
      scene.add(this.drake.obj);
      this.plan = [];
      this.planT = 2.0;
      this.state = 'run';
      this.emit('boss', { name: 'The Dragon of the Last Watch', hp: this.drake.hp, max: this.drake.maxHp, sub: '' });
    },

    // ---------------- phase 1 ----------------
    dragonAI(dt) {
      const d = this.drake;
      const enraged = d.hp < d.maxHp / 2;
      this.planT -= dt;
      if (this.planT > 0) return;
      // pick the next attack
      const roll = Math.random();
      const pl = toLocal(this.combat.player.x, this.combat.player.z);
      const snapX = (v) => Math.max(-AX + 1, Math.min(AX - 1, Math.round(v / 2) * 2));
      const snapZ = (v) => Math.max(AZ0 + 1, Math.min(AZ1 - 1, Math.round((v - AZ0 - 1) / 2) * 2 + AZ0 + 1));
      if (this.lastMove !== 'head' && (this.sinceHead || 0) >= (enraged ? 3 : 2)) {
        // lower the head: the opening
        this.lastMove = 'head';
        this.sinceHead = 0;
        this.headT = enraged ? 2.6 : 3.2;
        this.planT = this.headT + 1.0;
        this.emit('say', 'The dragon lowers its head. Strike now!');
        return;
      }
      this.sinceHead = (this.sinceHead || 0) + 1;
      if (pl.z < AZ0 - 0.5 + SWEEP_ROWS && this.lastMove !== 'sweep' && Math.random() < 0.75) {
        // too close: the tail lashes across the front rows (red first), from one side to the other
        const warn = enraged ? 0.65 : 0.85;
        const m = flatMesh(new THREE.PlaneGeometry(AX * 2 + 1, SWEEP_ROWS), 0xff3a2a, 0.12);
        m.position.set(0, 0.06, AZ0 - 0.5 + SWEEP_ROWS / 2);
        root.add(m);
        tailDir = Math.random() < 0.5 ? 1 : -1;
        sweep = { m, t: 0, warn, dir: tailDir, hit: false, run: this.run };
        this.emit('say', 'The dragon’s tail coils. Get back!');
        this.planT = warn + 0.5 + o.gap;
        this.lastMove = 'sweep';
        return;
      }
      if (roll < 0.55) {
        // fire along rows and columns: one always through the wanderer.
        // Enraged, it breathes a row and a column through him at once: a cross
        const n = (enraged ? 3 : 2) + (this.hard ? 1 : 0);
        const used = new Set();
        const first = Math.random() < 0.5 ? ['x', snapZ(pl.z)] : ['z', snapX(pl.x)];
        const list = enraged ? [['x', snapZ(pl.z)], ['z', snapX(pl.x)]] : [first];
        list.forEach(([a, v]) => used.add(a + v));
        while (list.length < n) {
          const axis = Math.random() < 0.5 ? 'x' : 'z';
          const at = axis === 'x' ? AZ0 + 1 + 2 * Math.floor(Math.random() * ((AZ1 - AZ0) / 2)) : -AX + 1 + 2 * Math.floor(Math.random() * AX);
          const k = axis + at;
          if (used.has(k)) continue;
          used.add(k);
          list.push([axis, at]);
        }
        // enraged: the strips come in two quick waves
        list.forEach(([axis, at], i) => {
          const delay = enraged && i >= 2 ? 0.7 : 0;
          setTimeout(() => this.state === 'run' && this.phase === 'dragon' && strip(axis, at, o.warn, o.burn), delay * 1000);
        });
        this.breathT = o.warn + o.burn + 0.2;
        this.planT = o.warn + o.burn + o.gap + (enraged ? 0.7 : 0);
        this.lastMove = 'breath';
      } else if (roll < 0.8) {
        // fireballs: one on the wanderer, the rest scattered
        const n = enraged ? 7 : 5;
        fireball(pl.x, pl.z);
        for (let i = 1; i < n; i++) fireball(-AX + 1 + Math.random() * (AX * 2 - 2), AZ0 + 1 + Math.random() * (AZ1 - AZ0 - 2), 1.1 + i * 0.12);
        this.planT = 2.2 + o.gap;
        this.lastMove = 'rain';
      } else {
        // summon ember spawn from the two portals
        const c = this.combat;
        const alive = c.enemies.filter((e) => !e.isDragon && !e.dead).length;
        const n = Math.min(o.minions + (enraged ? 1 : 0), 7 - alive);
        for (let i = 0; i < n; i++) {
          const [lx, lz] = minionPts[i % 2];
          const w = toWorld(lx + (Math.random() - 0.5), lz + (Math.random() - 0.5));
          c.spawn(Math.random() < 0.55 ? 'imp' : 'slime', w.x, w.z);
        }
        this.emit('say', 'The dragon calls its spawn.');
        this.planT = 1.6 + o.gap;
        this.lastMove = 'summon';
      }
    },

    // ---------------- stage 2: Autumn ----------------
    startAutumn() {
      const c = this.combat;
      this.phase = 'autumn';
      c.heal(99); // a moment's warmth between the fights
      shade = new Player(scene, buildAutumn);
      const w = toWorld(0, AZ0 + 1.5);
      shade.place(w.x, w.z, Math.atan2(Math.SQRT1_2, Math.SQRT1_2));
      shade.setLoadout({ type: 'Twin Daggers', color: 0x9a6aff });
      const mats = [];
      shade.obj.traverse((m) => m.material?.emissive && mats.push(m.material));
      S2 = { atkT: 1.6, magicT: 3.2, skullT: 5.5, novaT: 2.5, blinkT: 4, mode: 'move', strafe: 1 };
      this.au = c.addBoss({
        x: w.x,
        z: w.z,
        obj: shade.obj,
        mats,
        color: 0x9a6aff,
        hp: this.hard ? 42 : 32,
        r: 0.5,
        contact: 0,
        kbMul: 0.4,
        keepBody: true,
        think() {},
      });
      this.emit('banner', { text: 'Autumn', sub: 'The masked one from the fire' });
      // he has a word with you before the fight: nothing moves and he can't be hit until it's over
      this.phase = 'talk';
      this.au.untouchable = true;
      const run = this.run;
      setTimeout(() => {
        if (this.state !== 'run' || this.run !== run || !shade) return;
        this.emit('talk', {
          name: 'Autumn',
          title: 'The masked one from the fire',
          bust: bustFor('autumn', shade.rig),
          lines: [
            'So the old lizard finally fell.',
            'Don’t look so surprised. You’ve sat across the fire from me every night.',
            'The cats are fine, by the way. I left them somewhere the dragon couldn’t reach.',
            'Four roads. Four trials. You picked up gear like it was yours to keep.',
            'But the Gate doesn’t open just because you killed a dragon.',
            'It opens for whoever gets past me.',
            'So come on. Show me what the roads taught you.',
          ],
          options: [{ label: 'Draw your weapon', act: 'dlg-close' }],
          onClose: () => {
            if (this.state !== 'run' || this.run !== run || this.phase !== 'talk' || !this.au) return;
            this.au.untouchable = false;
            this.phase = 'autumn';
            this.emit('say', 'Autumn: “Show me.”');
          },
        });
      }, 1800);
    },

    autumnBasicAI(dt, t) {
      const c = this.combat;
      const e = this.au;
      const p = c.player.obj.position;
      const dx = p.x - e.x;
      const dz = p.z - e.z;
      const d = Math.hypot(dx, dz) || 1;
      const nx = dx / d;
      const nz = dz / d;
      const fast = this.hard ? 0.8 : 1;
      // keep close with the daggers, circling a little
      let mx = 0;
      let mz = 0;
      if (S2.mode === 'move') {
        if (d > 1.7) {
          mx = nx;
          mz = nz;
        } else {
          if (Math.random() < dt * 0.5) S2.strafe *= -1;
          mx = -nz * 0.7 * S2.strafe;
          mz = nx * 0.7 * S2.strafe;
        }
      }
      const dir = new THREE.Vector3(mx, 0, mz);
      if (e.stun > 0) dir.set(0, 0, 0);
      shade.update(dt, dir.multiplyScalar(S2.mode === 'move' ? 0.7 : 0), false, walkable);
      e.x = shade.obj.position.x;
      e.z = shade.obj.position.z;
      if (S2.mode !== 'move' || d < 3) {
        shade.heading = Math.atan2(nx, nz);
        shade.obj.rotation.y = shade.heading;
      }
      // dark wisps trail him
      if (Math.random() < dt * 6) c.bursts.emit(e.x + (Math.random() - 0.5), 1.4, e.z + (Math.random() - 0.5), Math.random() < 0.5 ? 0x5a2a9a : 0x3aff6a, 1, 0.5);
      if (e.stun > 0) return;

      // a shadow step when you run from him
      S2.blinkT -= dt;
      if (S2.blinkT <= 0 && S2.mode === 'move' && d > 6) {
        S2.blinkT = 5 * fast;
        const k = d - 1.8;
        const tx = e.x + nx * k;
        const tz = e.z + nz * k;
        if (walkable(tx, tz)) {
          c.bursts.emit(e.x, 0.8, e.z, 0x5a2a9a, 18, 2);
          shade.obj.position.x = e.x = tx;
          shade.obj.position.z = e.z = tz;
          c.bursts.emit(e.x, 0.8, e.z, 0x5a2a9a, 18, 2);
        }
      }

      // glowing green skulls that hunt you down
      S2.skullT -= dt;
      if (S2.skullT <= 0 && S2.mode === 'move') {
        S2.skullT = 6.5 * fast;
        shade.strike('cast');
        c.bursts.emit(e.x, 1.6, e.z, 0x3aff6a, 20, 2);
        for (const a of [-0.7, 0, 0.7]) {
          const v = new THREE.Vector3(nx, 0, nz).applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
          c.fire({ x: e.x, z: e.z }, v, { shape: 'skull', color: 0x3aff6a, speed: this.hard ? 5 : 4.3, range: 18, dmg: 1, homing: true }, 'enemy');
        }
        this.emit('say', 'Autumn calls up the green skulls.');
        return;
      }

      // black magic: a fan of dark bolts from range, a burst of shadow up close
      S2.magicT -= dt;
      if (S2.magicT <= 0 && S2.mode === 'move' && d > 3.2) {
        S2.magicT = 4.2 * fast;
        shade.strike('cast');
        for (let k = 0; k < 5; k++) {
          const v = new THREE.Vector3(nx, 0, nz).applyAxisAngle(new THREE.Vector3(0, 1, 0), (k - 2) * 0.22);
          c.fire({ x: e.x, z: e.z }, v, { color: 0x8a4aff, speed: 8, range: 13, dmg: 1 }, 'enemy');
        }
        return;
      }
      S2.novaT -= dt;
      if (S2.novaT <= 0 && S2.mode === 'move' && d < 2.6) {
        S2.novaT = 5 * fast;
        shade.strike('cast');
        tele(worldCircle(e.x, e.z, 2.8, 0x5a2a9a, 0.25), 0.75, { kind: 'nova', x: e.x, z: e.z });
        S2.mode = 'cast';
        S2.castT = 0.75;
        return;
      }
      if (S2.mode === 'cast') {
        S2.castT -= dt;
        if (S2.castT <= 0) S2.mode = 'move';
        return;
      }

      // the twin daggers: a quick double stab, with a warning on the ground first
      S2.atkT -= dt;
      if (S2.mode === 'move' && S2.atkT <= 0 && d < 2.3) {
        S2.mode = 'wind';
        S2.windT = 0.45;
        S2.dir = { x: nx, z: nz };
        S2.warn = tele(worldCone(e.x, e.z, nx, nz, 2.0, 100, 0x8a4aff, 0.22), S2.windT);
      }
      if (S2.mode === 'wind') {
        S2.windT -= dt;
        if (S2.windT <= 0) {
          S2.mode = 'move';
          S2.atkT = 1.4 * fast;
          const f = S2.dir;
          const stab = () => {
            if (this.state !== 'run' || !this.au || this.au.dead || this.phase !== 'autumn') return;
            shade.strike('stab');
            const qx = p.x - e.x;
            const qz = p.z - e.z;
            const qd = Math.hypot(qx, qz) || 1;
            const ang = Math.acos(Math.max(-1, Math.min(1, (qx * f.x + qz * f.z) / qd)));
            if (qd < 2.25 && ang < THREE.MathUtils.degToRad(50)) c.hurt(1, e.x, e.z);
          };
          stab();
          setTimeout(stab, 160);
        }
      }
    },

    // Autumn is down: he tells you who he is, then rises as Akhilesh
    autumnFalls() {
      const c = this.combat;
      this.phase = 'talk';
      for (const m of c.enemies) if (!m.dead && m !== this.au) c.hit(m, 999, 0, 0, 0);
      c.shots.forEach((s) => s.owner !== 'player' && (s.life = 0));
      for (const f of fx) remove(f.mesh);
      fx.length = 0;
      this.emit('boss', null);
      shade.rig.legs.forEach((l) => (l.rotation.x = -1.2));
      shade.obj.position.y = -0.3;
      const run = this.run;
      setTimeout(() => {
        if (this.state !== 'run' || this.run !== run) return;
        this.emit('talk', {
          name: 'Autumn',
          title: 'Kneeling in the leaves',
          bust: bustFor('autumn', shade.rig),
          lines: [
            'Not bad, kid.',
            'Everyone in that camp thinks they’re stuck here.',
            'They’re right. I’ve kept them captive in my portfolio.',
            'Autumn’s just my handle. The name’s Akhilesh. I built all of this.',
            'Every road, every trial, every piece of gear you passed on. I kept the leftovers.',
            'Let’s see how you do against them.',
          ],
          options: [{ label: 'Raise your weapon', act: 'dlg-close' }],
          onClose: () => this.state === 'run' && this.run === run && this.phase === 'talk' && this.rise(),
        });
      }, 1600);
    },

    // Autumn's body burns away in fire and ice, and Akhilesh stands where he knelt
    rise() {
      const c = this.combat;
      const x = this.au.x;
      const z = this.au.z;
      c.bursts.emit(x, 1, z, 0xff8a3d, 40, 4);
      c.bursts.emit(x, 1.4, z, 0x8fd8ff, 40, 4);
      c.ringFx({ x, z }, 3, 0xff8a3d);
      c.shake = Math.max(c.shake, 0.5);
      scene.remove(shade.obj);
      shade = null;
      S2 = null;
      this.startAkhilesh(x, z);
    },

    // ---------------- stage 3: Akhilesh ----------------
    startAkhilesh(x0, z0) {
      const c = this.combat;
      const ar = this.arsenal;
      this.phase = 'akhilesh';
      c.heal(99);
      // Akhilesh (the crowned knight, buildAkhilesh), with his fire and ice spirits behind him
      autumn = new Player(scene, buildAkhilesh);
      const w = x0 === undefined ? toWorld(0, AZ0 + 1.5) : { x: x0, z: z0 };
      autumn.place(w.x, w.z, Math.atan2(Math.SQRT1_2, Math.SQRT1_2));
      const mats = [];
      autumn.obj.traverse((m) => m.material?.emissive && mats.push(m.material));
      // what the accessories give Autumn
      const acc = new Set(ar.accessories.map((a) => a.key));
      const keepsakes = ar.accessories.filter((a) => a.key.startsWith('org-')).length;
      // buffed for the last stage: more health and a quicker hand than Autumn ever had
      const hp = Math.round(((this.hard ? 60 : 45) + (acc.has('katalyse') ? 12 : 0) + keepsakes * 5) * (ar.unarmed ? 1.15 : 1) * 1.3);
      A = {
        acc,
        weapons: ar.weapons.length ? ar.weapons : ['Longsword'],
        spells: ar.spells,
        relics: ar.relics.filter((r) => ['rala', 'pulseboard', 'pneumonia'].includes(r)), // the ones he knows how to use
        wIdx: -1,
        swapT: 0,
        atkT: 1.5,
        spellT: 3.5,
        relicT: 6,
        blinkT: 4,
        mode: 'move',
        regenT: 0,
        ward: 0,
        wardMesh: null,
        parryT: 0,
        vials: acc.size >= 0 && ar.relics.includes('pneumonia') ? 2 : 0,
        familiars: [],
        zones: [],
        rate: (acc.has('iitb') ? 1.2 : 1) * 1.15,
        crit: acc.has('whiteshadows') ? 0.2 : 0,
        reach: acc.has('gdsc') ? 1.2 : 1,
      };
      this.au = c.addBoss({
        x: w.x, // start where the body stands (a boss with no position breaks every distance)
        z: w.z,
        obj: autumn.obj,
        mats,
        color: 0xf0b45a,
        hp,
        r: 0.5,
        contact: 0,
        kbMul: 0.25,
        keepBody: true,
        lastStand: acc.has('marvel'),
        onSave: () => this.emit('say', 'Akhilesh: “Not yet.”'),
        think() {},
        onHit: (d) => {
          if (A.parryT > 0) {
            // the Duelist's Mirror: the blow is turned, and answered
            A.parryT = 0;
            this.counter();
            return false;
          }
          if (A.ward > 0) {
            A.ward--;
            c.bursts.emit(this.au.x, 1.2, this.au.z, 0xf0d890, 12, 2);
            return false;
          }
          return acc.has('dypcet') ? d * 0.75 : d;
        },
      });
      this.swapWeapon();
      const lines = ar.unarmed
        ? ['Akhilesh: “Just the dagger?”', 'Akhilesh: “Then you get everything.”']
        : ['Akhilesh: “You picked your pieces.”', `Akhilesh: “I’ll use the rest.”`];
      this.emit('banner', { text: 'Akhilesh', sub: ar.unarmed ? 'Every weapon. Every spell. Everything.' : 'The one who built this kingdom' });
      // you brought his gun: he uses it first
      if (hasGun()) return this.cheatEnding();
      // he speaks first; the fight waits until the talk is over
      this.phase = 'talk';
      this.au.untouchable = true;
      const run = this.run;
      setTimeout(() => {
        if (this.state !== 'run' || this.run !== run || !autumn) return;
        this.emit('talk', {
          name: 'Akhilesh',
          title: 'The one who built this kingdom',
          bust: bustFor('akhilesh', autumn.rig),
          lines: [
            'There. No more mask.',
            ar.unarmed
              ? 'Just the dagger from the fire? You turned down everything I made for you.'
              : 'Everything you passed on along the way, I kept. Every weapon, every spell.',
            ar.unarmed ? 'Fine. Then I get all of it.' : 'Now it’s all mine.',
            'No more trials after this. No more roads. Just you, me and the Gate.',
            'Let’s start the final battle.',
          ],
          options: [{ label: 'Begin the final battle', act: 'dlg-close' }],
          onClose: () => {
            if (this.state !== 'run' || this.run !== run || this.phase !== 'talk' || !this.au) return;
            this.au.untouchable = false;
            this.phase = 'akhilesh';
            lines.forEach((l, i) => setTimeout(() => this.state === 'run' && this.emit('say', l), 600 + i * 2200));
          },
        });
      }, 1600);
    },

    // The gun was Autumn's (Akhilesh's) to begin with. He draws his own and fires once.
    // The bullet can't be dodged, blocked or survived; then he restarts the whole journey.
    cheatEnding() {
      const c = this.combat;
      this.phase = 'cheat';
      this.au.untouchable = true;
      autumn.setLoadout({ type: 'Gun', color: GUN.attack.color });
      const run = this.run;
      this.emit('say', 'Akhilesh: “Nice gun. Where do you think it came from?”');
      setTimeout(() => {
        if (this.state !== 'run' || this.run !== run || this.phase !== 'cheat') return;
        autumn.strike('gun');
        sfx.swing('gun');
        c.shake = Math.max(c.shake, 0.4);
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe08a, toneMapped: false }));
        m.position.set(this.au.x, 1.1, this.au.z);
        scene.add(m);
        this.cheatShot = m;
      }, 2200);
    },

    swapWeapon() {
      A.wIdx = (A.wIdx + 1 + Math.floor(Math.random() * Math.max(1, A.weapons.length - 1))) % A.weapons.length;
      A.weapon = A.weapons[A.wIdx];
      A.gear = GEAR[A.weapon];
      A.swapT = 8;
      autumn.setLoadout({ type: A.weapon, color: A.gear.attack?.color || 0xf0b45a });
      this.combat.bursts.emit(this.au.x, 1.2, this.au.z, A.gear.attack?.color || 0xf0b45a, 16, 2);
    },

    counter() {
      const c = this.combat;
      const p = c.player.obj.position;
      c.bursts.emit(this.au.x, 1, this.au.z, 0x9fd4ff, 30, 4);
      c.shake = Math.max(c.shake, 0.25);
      if (Math.hypot(p.x - this.au.x, p.z - this.au.z) < 3) c.hurt(1, this.au.x, this.au.z);
    },

    autumnAI(dt, t) {
      const c = this.combat;
      const e = this.au;
      const p = c.player.obj.position;
      const dx = p.x - e.x;
      const dz = p.z - e.z;
      const d = Math.hypot(dx, dz) || 1;
      const nx = dx / d;
      const nz = dz / d;
      const atk = A.gear.attack || { kind: 'melee', range: 1.6, arc: 110, cd: 0.4 };
      const melee = atk.kind === 'melee' || atk.kind === 'slam' || atk.kind === 'pierce';
      const want = melee ? (atk.range || 1.8) * 0.8 : 6;

      // passives
      if (A.acc.has('mangarabbit') && e.hp < e.maxHp) {
        A.regenT += dt;
        if (A.regenT > 4) {
          A.regenT = 0;
          e.hp = Math.min(e.maxHp, e.hp + 1);
        }
      }
      A.parryT = Math.max(0, A.parryT - dt);
      if (A.wardMesh) {
        A.wardMesh.visible = A.ward > 0;
        A.wardMesh.material.opacity = 0.18 + Math.sin(t * 6) * 0.06;
      }
      autumn.obj.traverse((m) => m.material?.emissive && A.parryT > 0 && m.material.emissive.setRGB(0.1, 0.3, 0.5));

      // swap weapons now and then
      A.swapT -= dt;
      if (A.swapT <= 0 && A.mode === 'move') {
        this.swapWeapon();
        this.emit('say', `Akhilesh draws the ${A.weapon === 'Twin Daggers' ? 'twin daggers' : A.weapon.toLowerCase()}.`);
      }

      // movement
      let mx = 0;
      let mz = 0;
      if (A.mode === 'move') {
        if (d > want + 0.6) {
          mx = nx;
          mz = nz;
        } else if (d < want - 1.2) {
          mx = -nx;
          mz = -nz;
        } else {
          mx = -nz * 0.6;
          mz = nx * 0.6;
        }
      }
      const dir = new THREE.Vector3(mx, 0, mz);
      if (e.stun > 0) dir.set(0, 0, 0);
      autumn.update(dt, dir.multiplyScalar(A.mode === 'move' ? 0.75 : 0), false, walkable);
      e.x = autumn.obj.position.x;
      e.z = autumn.obj.position.z;
      if (A.mode !== 'move' || d < want + 1) {
        autumn.heading = Math.atan2(nx, nz);
        autumn.obj.rotation.y = autumn.heading;
      }
      if (e.stun > 0) return;

      // a blink (dash) to keep the range it wants
      A.blinkT -= dt;
      if (A.blinkT <= 0 && A.mode === 'move' && (melee ? d > 5 : d < 3)) {
        A.blinkT = A.acc.has('rise') ? 3.2 : 6;
        const k = melee ? Math.min(4, d - 1.6) : -3.5;
        const tx = e.x + nx * k;
        const tz = e.z + nz * k;
        if (walkable(tx, tz)) {
          c.bursts.emit(e.x, 0.6, e.z, 0xf0b45a, 14, 2);
          autumn.obj.position.x = e.x = tx;
          autumn.obj.position.z = e.z = tz;
          c.bursts.emit(e.x, 0.6, e.z, 0xf0b45a, 14, 2);
        }
      }

      // relics
      A.relicT -= dt;
      if (A.relicT <= 0 && A.mode === 'move' && A.relics.length) {
        const options = A.relics.filter((r) => (r === 'pneumonia' ? A.vials > 0 && e.hp < e.maxHp * 0.5 : r === 'pulseboard' ? d < 3.6 : true));
        if (options.length) {
          const r = options[Math.floor(Math.random() * options.length)];
          A.relicT = 9 / A.rate;
          if (r === 'rala') {
            A.parryT = 1.3;
            this.emit('say', 'Akhilesh raises the Duelist’s Mirror.');
          } else if (r === 'pulseboard') {
            const ring = worldCircle(e.x, e.z, 3.6, 0xffc070, 0.15);
            tele(ring, 0.55, { kind: 'pulse', x: e.x, z: e.z });
          } else if (r === 'pneumonia') {
            A.vials--;
            e.hp = Math.min(e.maxHp, e.hp + Math.round(e.maxHp * 0.2));
            c.bursts.emit(e.x, 1.2, e.z, 0x8fe3b0, 30, 2.5);
            this.emit('say', 'Akhilesh drinks from the Healer’s Vial.');
          }
        } else A.relicT = 1;
      }

      // spells
      A.spellT -= dt;
      if (A.spellT <= 0 && A.mode === 'move' && A.spells.length) {
        A.spellT = (this.hard ? 4.5 : 5.5) / A.rate;
        this.castAutumnSpell(A.spells[Math.floor(Math.random() * A.spells.length)], nx, nz, d);
        return;
      }

      // weapon attacks: wind up (with a warning on the ground), then strike
      A.atkT -= dt;
      if (A.mode === 'move' && A.atkT <= 0 && (melee ? d < (atk.range || 1.8) * A.reach + 0.8 : d < 11)) {
        A.mode = 'wind';
        A.windT = atk.kind === 'slam' ? 0.7 : melee ? 0.5 : 0.35;
        A.dir = { x: nx, z: nz };
        const range = (atk.range || 1.8) * A.reach + 0.3;
        if (atk.kind === 'slam') A.warn = tele(worldCircle(e.x, e.z, range, 0xff5a3a, 0.2), A.windT);
        else if (atk.kind === 'pierce') A.warn = tele(worldLance(e.x, e.z, nx, nz, range, atk.width || 0.9, 0xff5a3a, 0.2), A.windT);
        else if (melee) A.warn = tele(worldCone(e.x, e.z, nx, nz, range, atk.arc || 110, 0xff5a3a, 0.2), A.windT);
        else e.flash = 0.08;
      }
      if (A.mode === 'wind') {
        A.windT -= dt;
        if (A.windT <= 0) {
          A.mode = 'move';
          A.atkT = (atk.cd || 0.5) * 2.4 / A.rate + 0.3;
          this.autumnStrike(atk, A.dir);
        }
      }
    },

    autumnStrike(atk, f) {
      const c = this.combat;
      const e = this.au;
      const p = c.player.obj.position;
      autumn.strike(atk.style || 'stab');
      const crit = Math.random() < A.crit ? 1 : 0;
      const dmg = (atk.dmg >= 3 ? 2 : 1) + crit;
      const range = (atk.range || 1.8) * A.reach + 0.3;
      const hits = atk.hits || 1;
      const melee = () => {
        const dx = p.x - e.x;
        const dz = p.z - e.z;
        const d = Math.hypot(dx, dz) || 1;
        const ang = Math.acos(Math.max(-1, Math.min(1, (dx * f.x + dz * f.z) / d)));
        if (d < range + 0.35 && ang < THREE.MathUtils.degToRad((atk.arc || 110) / 2)) c.hurt(dmg, e.x, e.z);
      };
      const shoot = (ang, opts = {}) => {
        const dir = new THREE.Vector3(f.x, 0, f.z).applyAxisAngle(new THREE.Vector3(0, 1, 0), ang);
        c.fire({ x: e.x, z: e.z }, dir, { color: atk.color || 0xf0b45a, speed: (atk.speed || 12) * 0.7, range: (atk.range || 11) * A.reach, dmg: 1, ...opts }, 'enemy');
      };
      if (atk.kind === 'melee') {
        melee();
        for (let k = 1; k < hits; k++) setTimeout(() => this.state === 'run' && this.au && !this.au.dead && melee(), k * 120);
      } else if (atk.kind === 'slam') {
        c.shake = Math.max(c.shake, 0.3);
        c.bursts.emit(e.x, 0.2, e.z, 0xf0b45a, 30, 5);
        if (Math.hypot(p.x - e.x, p.z - e.z) < range + 0.35) c.hurt(2 + crit, e.x, e.z);
      } else if (atk.kind === 'bolt') {
        const n = atk.count || 1;
        const extra = atk.shape === 'crescent' ? { shape: 'crescent', hitR: 0.6, pierce: 99 } : {};
        for (let k = 0; k < n; k++) shoot((k - (n - 1) / 2) * (atk.spread || 0.3), extra);
        for (let k = 1; k < hits; k++) setTimeout(() => this.state === 'run' && this.au && !this.au.dead && shoot(0), k * 130);
      } else if (atk.kind === 'pierce') {
        c.lanceFx({ x: e.x, z: e.z }, f, { range, width: atk.width || 0.9, color: atk.color || 0xff8fc8 });
        const dx = p.x - e.x;
        const dz = p.z - e.z;
        const along = dx * f.x + dz * f.z;
        if (along > -0.3 && along < range + 0.35 && Math.abs(dx * f.z - dz * f.x) < (atk.width || 0.9) / 2 + 0.35) c.hurt(dmg, e.x, e.z);
      } else if (atk.kind === 'chakram') {
        shoot(-0.25);
        shoot(0.25);
      } else if (atk.kind === 'orbs') {
        for (const a of [-0.5, 0, 0.5]) shoot(a, { homing: true, speed: 5.2 });
      }
    },

    castAutumnSpell(key, nx, nz, d) {
      const c = this.combat;
      const e = this.au;
      const p = c.player.obj.position;
      const sp = SPELLS[key];
      autumn.strike('cast');
      this.emit('say', `Akhilesh casts ${sp.name}.`);
      if (key === 'arc' || key === 'stream') {
        // a line towards where you stand, then lightning or a beam along it
        const len = key === 'stream' ? 10 : Math.min(9, d + 1);
        const bx = e.x + nx * len;
        const bz = e.z + nz * len;
        tele(worldStrip(e.x, e.z, bx, bz, key === 'stream' ? 1.0 : 0.8, sp.color, 0.2), key === 'stream' ? 0.75 : 0.6, { kind: key, ax: e.x, az: e.z, bx, bz, w: key === 'stream' ? 0.55 : 0.45 });
      } else if (key === 'cloud') {
        tele(worldCircle(p.x, p.z, 2.2, sp.color, 0.2), 0.9, { kind: 'cloud', x: p.x, z: p.z });
      } else if (key === 'snare') {
        tele(worldCone(e.x, e.z, nx, nz, 5, 70, sp.color, 0.2), 0.55, { kind: 'snare', x: e.x, z: e.z, fx: nx, fz: nz });
      } else if (key === 'ward') {
        A.ward = 3;
        if (!A.wardMesh) {
          A.wardMesh = new THREE.Mesh(new THREE.SphereGeometry(1.0, 18, 12), new THREE.MeshBasicMaterial({ color: sp.color, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
          A.wardMesh.position.y = 1;
          autumn.obj.add(A.wardMesh);
        }
      } else if (key === 'sparks') {
        for (let k = 0; k < 5; k++) {
          const dir = new THREE.Vector3(nx, 0, nz).applyAxisAngle(new THREE.Vector3(0, 1, 0), (k - 2) * 0.4);
          c.fire({ x: e.x, z: e.z }, dir, { color: sp.color, speed: 5.5, range: 12, dmg: 1, homing: true }, 'enemy');
        }
      } else if (key === 'well') {
        // a well opens under you; get out before it collapses
        tele(worldCircle(p.x, p.z, 3.0, sp.color, 0.2), 0.8, { kind: 'well', x: p.x, z: p.z, color: sp.color });
      } else if (key === 'leap') {
        // she marks a spot beside you, then lands on it
        const lx = p.x - nx * 1.4;
        const lz = p.z - nz * 1.4;
        tele(worldCircle(lx, lz, 2.4, sp.color, 0.2), 0.75, { kind: 'leap', x: lx, z: lz, color: sp.color });
      } else if (key === 'serpent') {
        tele(worldStrip(e.x, e.z, e.x + nx * 11, e.z + nz * 11, 1.9, sp.color, 0.15), 0.45, { kind: 'serpent', x: e.x, z: e.z, fx: nx, fz: nz, color: sp.color });
      } else if (key === 'familiar') {
        const fam = c.addBoss({
          obj: new THREE.Group(),
          mats: [],
          color: sp.color,
          hp: 3,
          r: 0.35,
          contact: 0,
          kbMul: 1,
          life: 12,
          shot: 1,
          think(me, cx) {
            me.life -= cx.dt;
            me.shot -= cx.dt;
            const tx = e.x + Math.cos(cx.t * 2) * 1.2;
            const tz = e.z + Math.sin(cx.t * 2) * 1.2;
            me.x += (tx - me.x) * Math.min(1, cx.dt * 4);
            me.z += (tz - me.z) * Math.min(1, cx.dt * 4);
            if (me.shot <= 0) {
              me.shot = 1.4;
              c.fire({ x: me.x, z: me.z }, new THREE.Vector3(cx.player.x - me.x, 0, cx.player.z - me.z).normalize(), { color: sp.color, speed: 7, range: 10, dmg: 1 }, 'enemy');
            }
            if (me.life <= 0) me.hp = 0, c.hit(me, 1, 0, 0, 0);
          },
        });
        const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.25, 1), new THREE.MeshLambertMaterial({ color: 0xffd8a0, emissive: 0x6a3a10 }));
        body.position.y = 1.7;
        fam.obj.add(body);
        fam.mats = [body.material];
        fam.x = e.x;
        fam.z = e.z;
        scene.add(fam.obj);
      }
    },

    update(dt) {
      if (this.state !== 'run') return;
      const c = this.combat;
      const t = (this.clock = (this.clock || 0) + dt);
      const pl = toLocal(c.player.x, c.player.z);
      if (this.phase === 'dragon') {
        const d = this.drake;
        // the head comes down (and is worth double) during the opening
        if (this.headT > 0) this.headT -= dt;
        const wantK = this.headT > 0 ? 1 : 0;
        headK += (wantK - headK) * Math.min(1, dt * (wantK ? 3 : 2));
        d.dmgMul = headK > 0.7 ? 2 : 1;
        const hl = HEAD_UP.clone().lerp(HEAD_DOWN, headK);
        // the hit box sits on the head, in world space
        const wl = { x: hl.x, z: dragon.position.z + hl.z };
        const w = toWorld(wl.x, wl.z);
        d.x = w.x;
        d.z = w.z;
        d.r = headK > 0.7 ? 1.6 : 1.3;
        if (!d.dead) this.dragonAI(dt);
        const enraged = d.hp < d.maxHp / 2;
        this.emit('boss', { name: 'The Dragon of the Last Watch', hp: Math.max(0, d.hp), max: d.maxHp, sub: d.dmgMul > 1 ? 'Its head is down: strike!' : enraged ? 'Enraged' : '', enraged });
        if (d.dead && !this.drakeDown) {
          this.drakeDown = true;
          // the dragon falls; its spawn crumble with it
          for (const s of strips) remove(s.m);
          strips.length = 0;
          for (const ci of circles) {
            remove(ci.m);
            remove(ci.ball);
          }
          circles.length = 0;
          clearHazards();
          for (const m of c.enemies) if (!m.dead) c.hit(m, 999, 0, 0, 0);
          c.shots.forEach((s) => s.owner !== 'player' && (s.life = 0));
          this.emit('boss', null);
          this.emit('banner', { text: 'The dragon falls', sub: 'Someone steps out from behind it' });
          c.shake = 0.6;
          this.fallT = 0;
          const run = this.run;
          setTimeout(() => this.state === 'run' && this.run === run && this.startAutumn(), 4200);
        }
      } else if (this.phase === 'autumn' && this.au) {
        const e = this.au;
        if (!e.dead) this.autumnBasicAI(dt, t);
        this.emit('boss', { name: 'Autumn', hp: Math.max(0, e.hp), max: e.maxHp, sub: 'The masked one from the fire' });
        if (e.dead) this.autumnFalls();
      } else if (this.phase === 'cheat' && this.au) {
        // the bullet only knows one target
        const m = this.cheatShot;
        if (m) {
          const pp = c.player.obj.position;
          const dx = pp.x - m.position.x;
          const dz = pp.z - m.position.z;
          const d = Math.hypot(dx, dz);
          const step = Math.min(d, 16 * dt);
          m.position.x += (dx / (d || 1)) * step;
          m.position.z += (dz / (d || 1)) * step;
          c.bursts.emit(m.position.x, 1.1, m.position.z, 0xffd257, 1, 0.5);
          if (d < 0.4) {
            remove(m);
            this.cheatShot = null;
            // one shot: no ward, no mirror, no charm
            c.hp = 0;
            c.dead = true;
            c.invuln = 0;
            c.on.onHurt?.(0, c.s.maxHp);
            c.bursts.emit(pp.x, 1, pp.z, 0xff5a4a, 40, 4);
            c.shake = 0.6;
            sfx.playerDeath();
            c.player.obj.rotation.z = 1.45; // he falls
            c.player.obj.position.y = 0.25;
            const run = this.run;
            setTimeout(() => {
              if (this.state !== 'run' || this.run !== run) return;
              this.emit('talk', {
                name: 'Akhilesh',
                title: 'The developer',
                bust: bustFor('akhilesh', autumn.rig),
                lines: [
                  'Did you really think I’d hand out a gun that one-shots everything and not keep one for myself?',
                  'I gave it to you. I’m Autumn, remember? It was a test.',
                  'I hate cheaters. I spent months building these trials, and you brought a gun to a sword fight.',
                  'And here’s the thing about fighting the developer: I can do whatever I want.',
                  'So we’re starting over. All of it. Every road, every trial, from the very first step.',
                  'This time, earn it.',
                ],
                options: [{ label: 'Start the journey again', act: 'dlg-close' }],
                onClose: () => this.run === run && this.emit('cheat'),
              });
            }, 1800);
          }
        }
      } else if (this.phase === 'akhilesh' && this.au) {
        const e = this.au;
        if (!e.dead) {
          this.autumnAI(dt, t);
          // the edges give way as he weakens
          const marks = this.hard ? [0.8, 0.62, 0.44, 0.26, 0.12] : [0.8, 0.6, 0.4, 0.2];
          if (!crumble.warn && crumble.next < marks.length && e.hp / e.maxHp <= marks[crumble.next]) {
            crumble.next++;
            crumble.warn = { m: ringMesh(crum, 0xff3a2a, 0.15), t: 0, max: 2.2 };
            this.emit('say', crum ? 'More of the terrace starts to crack!' : 'The edges of the terrace are cracking!');
          }
        }
        this.emit('boss', { name: 'Akhilesh', hp: Math.max(0, e.hp), max: e.maxHp, sub: `wields the ${A.weapon.toLowerCase()}${A.ward > 0 ? ' · warded' : ''}${A.parryT > 0 ? ' · mirror raised' : ''}`, enraged: this.arsenal.unarmed });
        // autumn leaves drift round
        if (Math.random() < dt * 8) c.bursts.emit(e.x + (Math.random() - 0.5) * 2, 2.5, e.z + (Math.random() - 0.5) * 2, [0xd76b35, 0xf0b45a, 0xa8301e][Math.floor(Math.random() * 3)], 1, 0.6);
        if (e.dead && this.state === 'run') {
          this.phase = 'end';
          // Akhilesh kneels
          autumn.rig.legs.forEach((l) => (l.rotation.x = -1.2));
          autumn.obj.position.y = -0.3;
          for (const m of c.enemies) if (!m.dead) c.hit(m, 999, 0, 0, 0);
          c.shots.forEach((s) => s.owner !== 'player' && (s.life = 0));
          this.emit('boss', null);
          // his last words, then the Gate
          const run = this.run;
          const unarmed = this.arsenal.unarmed;
          setTimeout(() => {
            if (this.state !== 'run' || this.run !== run) return;
            this.emit('talk', {
              name: 'Akhilesh',
              title: 'Kneeling at the Last Watch',
              bust: bustFor('akhilesh', autumn.rig),
              lines: [
                unarmed ? 'With nothing but that dagger. Okay. That’s actually impressive.' : 'Heh. Guess I built you a little too well.',
                'Every road, every trial, every piece of gear in this kingdom. I made all of it, and you walked through all of it.',
                'The camp’s free. They can leave whenever they like now. Go tell them.',
                'The Gate’s open. What’s past it isn’t part of the game.',
                'It’s where you can actually find me. Come say hi.',
              ],
              options: [{ label: 'Walk to the Gate', act: 'dlg-close' }],
              onClose: () => {
                if (this.state !== 'run' || this.run !== run) return;
                this.state = 'won';
                this.emit('won');
              },
            });
          }, 1600);
        }
      }

      // ---- the dragon's strips and fireballs ----
      for (const s of strips) {
        s.t += dt;
        const burning = s.t > s.warn;
        if (!burning) s.m.material.opacity = 0.14 + (s.t / s.warn) * 0.3 + Math.sin(t * 30) * 0.05;
        else {
          s.m.material.color.setHex(0xffa040);
          s.m.material.blending = THREE.AdditiveBlending;
          s.m.material.opacity = 0.8 + Math.sin(t * 40) * 0.15;
          // flames along it
          for (let k = 0; k < 3; k++) {
            const lx = s.axis === 'x' ? -AX + Math.random() * AX * 2 : s.at + (Math.random() - 0.5) * 2;
            const lz = s.axis === 'x' ? s.at + (Math.random() - 0.5) * 2 : AZ0 + Math.random() * (AZ1 - AZ0);
            const w = toWorld(lx, lz);
            c.bursts.emit(w.x, 0.3, w.z, Math.random() < 0.5 ? 0xff8a3d : 0xffd070, 2, 1.6);
          }
          const inside = s.axis === 'x' ? Math.abs(pl.z - s.at) < 1.05 : Math.abs(pl.x - s.at) < 1.05;
          if (inside) {
            // knocked out of a column sideways, or deeper into the terrace from a row (never out of the door)
            const w = s.axis === 'x' ? toWorld(pl.x, pl.z + 1) : toWorld(s.at, pl.z);
            c.hurt(1, w.x, w.z);
          }
        }
        if (s.t > s.warn + s.burn) {
          remove(s.m);
          s.done = true;
        }
      }
      for (let i = strips.length - 1; i >= 0; i--) if (strips[i].done) strips.splice(i, 1);
      for (const ci of circles) {
        ci.t += dt;
        ci.m.material.opacity = 0.14 + (ci.t / ci.warn) * 0.35;
        const fall = ci.warn - ci.t;
        if (fall < 0.4 && fall > 0) {
          ci.ball.visible = true;
          ci.ball.position.set(ci.lx, fall * 18, ci.lz);
        }
        if (ci.t >= ci.warn) {
          const w = toWorld(ci.lx, ci.lz);
          c.bursts.emit(w.x, 0.3, w.z, 0xff8a3d, 26, 4);
          c.shake = Math.max(c.shake, 0.18);
          if (Math.hypot(pl.x - ci.lx, pl.z - ci.lz) < 1.35) c.hurt(1, w.x, w.z);
          if (this.phase === 'dragon') emberPatch(ci.lx, ci.lz, this.hard ? 4.5 : 3.5);
          remove(ci.m);
          remove(ci.ball);
          ci.done = true;
        }
      }
      for (let i = circles.length - 1; i >= 0; i--) if (circles[i].done) circles.splice(i, 1);

      // ---- burning patches left by fireballs ----
      for (const em of embers) {
        em.life -= dt;
        em.m.material.opacity = Math.min(1, em.life / 0.6) * (0.4 + Math.sin(t * 20 + em.lx) * 0.1);
        if (Math.random() < dt * 10) {
          const w = toWorld(em.lx + (Math.random() - 0.5) * 1.4, em.lz + (Math.random() - 0.5) * 1.4);
          c.bursts.emit(w.x, 0.2, w.z, Math.random() < 0.5 ? 0xff8a3d : 0xffd070, 1, 1.2);
        }
        if (em.life > 0.3 && Math.hypot(pl.x - em.lx, pl.z - em.lz) < 0.95) {
          const w = toWorld(em.lx, em.lz);
          c.hurt(1, w.x, w.z);
        }
        if (em.life <= 0) {
          remove(em.m);
          em.done = true;
        }
      }
      for (let i = embers.length - 1; i >= 0; i--) if (embers[i].done) embers.splice(i, 1);

      // ---- the tail sweep ----
      if (sweep) {
        sweep.t += dt;
        if (sweep.t < sweep.warn) sweep.m.material.opacity = 0.12 + (sweep.t / sweep.warn) * 0.3 + Math.sin(t * 30) * 0.05;
        else {
          const k = Math.min(1, (sweep.t - sweep.warn) / 0.45);
          const bx = sweep.dir * (-AX + k * 2 * AX);
          if (!sweep.bar) {
            sweep.bar = flatMesh(new THREE.PlaneGeometry(2.4, SWEEP_ROWS), 0xffa040, 0.75, true);
            sweep.bar.position.set(bx, 0.07, AZ0 - 0.5 + SWEEP_ROWS / 2);
            root.add(sweep.bar);
            sweep.m.material.opacity = 0.08;
            tailWhip = 1;
            c.shake = Math.max(c.shake, 0.3);
          }
          sweep.bar.position.x = bx;
          for (let q = 0; q < 3; q++) {
            const w = toWorld(bx + (Math.random() - 0.5) * 2, AZ0 - 0.5 + Math.random() * SWEEP_ROWS);
            c.bursts.emit(w.x, 0.3, w.z, 0xc8b8a8, 1, 2.2);
          }
          if (!sweep.hit && pl.z < AZ0 - 0.5 + SWEEP_ROWS + 0.2 && Math.abs(pl.x - bx) < 1.4) {
            sweep.hit = true;
            const w = toWorld(bx - sweep.dir * 2, pl.z);
            c.hurt(this.hard ? 2 : 1, w.x, w.z);
          }
          if (k >= 1) {
            remove(sweep.m);
            remove(sweep.bar);
            sweep = null;
          }
        }
      }

      // ---- the terrace breaking up (Akhilesh) ----
      if (crumble.warn) {
        const cw = crumble.warn;
        cw.t += dt;
        cw.m.material.opacity = 0.12 + (cw.t / cw.max) * 0.35 + Math.sin(t * (12 + cw.t * 14)) * 0.08;
        if (Math.random() < dt * 14) {
          // cracks spit dust before it goes
          const a = bounds(crum);
          const side = Math.floor(Math.random() * 4);
          const lx = side < 2 ? a.x0 + Math.random() * (a.x1 - a.x0) : side === 2 ? a.x0 + Math.random() * 2 : a.x1 - Math.random() * 2;
          const lz = side === 0 ? a.z0 + Math.random() : side === 1 ? a.z1 - Math.random() : a.z0 + Math.random() * (a.z1 - a.z0);
          const w = toWorld(lx, lz);
          c.bursts.emit(w.x, 0.2, w.z, 0x8a8088, 1, 1.4);
        }
        if (cw.t >= cw.max) {
          remove(cw.m);
          crumble.warn = null;
          const a = bounds(crum);
          crumble.voids.push(ringMesh(crum, 0x0c0608, 1));
          // chunks of the edge tumble away
          for (let q = 0; q < 40; q++) {
            const side = q % 4;
            const lx = side < 2 ? a.x0 + Math.random() * (a.x1 - a.x0) : side === 2 ? a.x0 + Math.random() * 2 : a.x1 - Math.random() * 2;
            const lz = side === 0 ? a.z0 + Math.random() : side === 1 ? a.z1 - Math.random() : a.z0 + Math.random() * (a.z1 - a.z0);
            const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.25, 0.5), new THREE.MeshLambertMaterial({ color: 0x504c52, flatShading: true }));
            m.position.set(lx, -0.1, lz);
            root.add(m);
            crumble.debris.push({ m, vy: -Math.random() * 1.5, spin: (Math.random() - 0.5) * 6, life: 1.6 });
          }
          crum++;
          c.shake = Math.max(c.shake, 0.5);
          // anyone left on the broken edge is hurt and thrown back onto solid stone
          const n = bounds(crum);
          const keep = (lx, lz) => ({ x: Math.max(n.x0 + 0.9, Math.min(n.x1 - 0.9, lx)), z: Math.max(n.z0 + 0.9, Math.min(n.z1 - 0.9, lz)) });
          if (!walkable(c.player.x, c.player.z)) {
            const q = keep(pl.x, pl.z);
            const w = toWorld(q.x, q.z);
            c.hurt(1, c.player.x, c.player.z);
            c.player.place(w.x, w.z, c.player.heading);
          }
          if (this.au && autumn) {
            const al = toLocal(this.au.x, this.au.z);
            const q = keep(al.x, al.z);
            const w = toWorld(q.x, q.z);
            autumn.obj.position.x = this.au.x = w.x;
            autumn.obj.position.z = this.au.z = w.z;
          }
        }
      }
      for (const d of crumble.debris) {
        d.life -= dt;
        d.vy -= 14 * dt;
        d.m.position.y += d.vy * dt;
        d.m.rotation.x += d.spin * dt;
        d.m.rotation.z += d.spin * 0.7 * dt;
        if (d.life <= 0) {
          remove(d.m);
          d.done = true;
        }
      }
      for (let i = crumble.debris.length - 1; i >= 0; i--) if (crumble.debris[i].done) crumble.debris.splice(i, 1);

      // ---- Autumn's telegraphs ----
      const p = c.player.obj.position;
      for (const f of fx) {
        f.life -= dt;
        if (f.mesh.material) f.mesh.material.opacity = 0.15 + (1 - f.life / f.max) * 0.4;
        if (f.life > 0) continue;
        remove(f.mesh);
        f.done = true;
        if (!this.au || this.au.dead) continue;
        if (f.kind === 'arc' || f.kind === 'stream') {
          c.bolt({ x: f.ax, z: f.az }, { x: f.bx, z: f.bz }, f.kind === 'arc' ? 0x9fd4ff : 0x8fe3b0);
          if (segDist(p.x, p.z, f.ax, f.az, f.bx, f.bz) < f.w + 0.3) c.hurt(f.kind === 'stream' ? 2 : 1, f.ax, f.az);
        } else if (f.kind === 'cloud') {
          A.zones.push({ x: f.x, z: f.z, life: 2, tick: 0, mesh: worldCircle(f.x, f.z, 2.2, 0x8fb8ff, 0.3) });
        } else if (f.kind === 'snare') {
          const dx = p.x - f.x;
          const dz = p.z - f.z;
          const d = Math.hypot(dx, dz) || 1;
          const ang = Math.acos(Math.max(-1, Math.min(1, (dx * f.fx + dz * f.fz) / d)));
          if (d < 5.3 && ang < THREE.MathUtils.degToRad(35)) {
            c.hurt(1, f.x, f.z);
            c.rootT = 1.2;
            this.emit('say', 'You are rooted by the Query Snare!');
          }
        } else if (f.kind === 'well') {
          c.well(f.x, f.z, f.color, 'enemy');
        } else if (f.kind === 'leap') {
          const au = this.au;
          if (walkable(f.x, f.z)) {
            c.bursts.emit(au.x, 0.6, au.z, f.color, 14, 2);
            autumn.obj.position.x = au.x = f.x;
            autumn.obj.position.z = au.z = f.z;
          }
          c.ringFx({ x: f.x, z: f.z }, 2.4, f.color);
          c.bursts.emit(f.x, 0.3, f.z, f.color, 26, 3.5);
          c.shake = Math.max(c.shake, 0.25);
          const d = Math.hypot(p.x - f.x, p.z - f.z);
          if (d < 2.4) {
            c.hurt(1, f.x, f.z);
            c.push(p, ((p.x - f.x) / (d || 1)) * 1.5, ((p.z - f.z) / (d || 1)) * 1.5);
          }
        } else if (f.kind === 'serpent') {
          c.serpent({ x: f.x, z: f.z }, new THREE.Vector3(f.fx, 0, f.fz), f.color, 'enemy');
        } else if (f.kind === 'nova') {
          // Autumn's burst of shadow
          c.ringFx({ x: f.x, z: f.z }, 2.8, 0x8a4aff);
          c.bursts.emit(f.x, 0.6, f.z, 0x5a2a9a, 34, 4.5);
          c.shake = Math.max(c.shake, 0.22);
          const dd = Math.hypot(p.x - f.x, p.z - f.z);
          if (dd < 2.9) {
            c.hurt(1, f.x, f.z);
            c.push(p, ((p.x - f.x) / (dd || 1)) * 2, ((p.z - f.z) / (dd || 1)) * 2);
          }
        } else if (f.kind === 'pulse') {
          c.bursts.emit(f.x, 0.6, f.z, 0xffc070, 30, 5);
          c.shake = Math.max(c.shake, 0.2);
          if (Math.hypot(p.x - f.x, p.z - f.z) < 3.8) {
            c.hurt(1, f.x, f.z);
            c.push(p, ((p.x - f.x) / 3.8) * 2.5, ((p.z - f.z) / 3.8) * 2.5);
          }
        }
      }
      for (let i = fx.length - 1; i >= 0; i--) if (fx[i].done) fx.splice(i, 1);
      if (A) {
        for (const z of A.zones) {
          z.life -= dt;
          z.tick -= dt;
          if (z.tick <= 0) {
            z.tick = 0.6;
            c.bursts.emit(z.x + (Math.random() - 0.5) * 2, 2.4, z.z + (Math.random() - 0.5) * 2, 0x8fb8ff, 8, 1);
            if (Math.hypot(p.x - z.x, p.z - z.z) < 2.2) c.hurt(1, z.x, z.z);
          }
          if (z.life <= 0) {
            remove(z.mesh);
            z.done = true;
          }
        }
        A.zones = A.zones.filter((z) => !z.done);
      }
    },
    killed() {},
  };

  // the dragon breathes, flaps and looks about; it sinks when it falls
  updaters.push((dt, t) => {
    const hl = HEAD_UP.clone().lerp(HEAD_DOWN, headK);
    headPos.copy(hl);
    const pl = trial.combat ? toLocal(trial.combat.player.x, trial.combat.player.z) : { x: 0, z: 0 };
    const breathing = strips.length > 0;
    autumn?.rig.aura?.update(t); // Akhilesh's spirits flicker
    heads.forEach((H, i) => {
      const hp = hl.clone().add(OFF_UP[i].clone().lerp(OFF_DOWN[i], headK));
      H.g.position.copy(hp);
      H.g.rotation.y = THREE.MathUtils.clamp(Math.atan2(pl.x - hp.x, pl.z - dragon.position.z - hp.z) * 0.6, -0.8, 0.8) + (i ? -0.15 : 0.15);
      H.g.rotation.x = headK * 0.5 + Math.sin(t * 1.3 + i * 1.7) * 0.05;
      H.g.rotation.z = (i ? -1 : 1) * 0.08;
      H.neck.forEach((n, k) => {
        const u = (k + 1) / (H.neck.length + 1);
        n.position.lerpVectors(NECK_BASES[i], hp, u);
        n.position.y += Math.sin(u * Math.PI) * 0.8 * (1 - headK);
      });
      // the fire head always snarls; both open wide when the fire comes
      H.jaw.rotation.x = breathing ? 0.55 : i === 0 ? 0.28 + Math.sin(t * 2.2) * 0.06 : headK * 0.3 + 0.05;
      H.glow.intensity = breathing ? 12 : i === 0 ? 2.5 : 1.5;
    });
    wings.forEach((w, i) => (w.rotation.z = (i ? -1 : 1) * (0.25 + Math.sin(t * (breathing ? 4 : 1.6)) * 0.25)));
    torso.scale.y = D.torsoY + Math.sin(t * 1.8) * 0.05;
    tailWhip = Math.max(0, tailWhip - dt * 1.6);
    D.tail.forEach((g, k) => (g.position.x = Math.sin((k / 9) * 2.2) * 2.2 + Math.sin(t * 1.1 - k * 0.4) * 0.12 * k + tailWhip * tailDir * Math.sin(tailWhip * Math.PI) * 0.45 * k));
    if (trial.drakeDown && dragon.visible) {
      trial.fallT = (trial.fallT || 0) + dt;
      dragon.position.y = -trial.fallT * 1.6;
      dragon.rotation.z = trial.fallT * 0.15;
      if (trial.fallT > 3.5) dragon.visible = false;
    }
    if (trial.state === 'won') gateGlow.material.opacity = Math.min(0.9, gateGlow.material.opacity + dt * 0.3);
  });

  const exit = toWorld(0, AZ1 + 2.4);
  const spawn = toWorld(0, AZ1 - 1.6);
  return {
    name: 'The Last Watch',
    camZoom: 0.76, // pulled back: the whole terrace and the dragon in view
    interactables: [],
    updaters,
    walkable,
    trial,
    inArena,
    exits: [{ to: 'camp', x: exit.x, z: exit.z, r: 0.7 }],
    spawn: { x: spawn.x, z: spawn.z, heading: Math.atan2(-Math.SQRT1_2, -Math.SQRT1_2) },
    ambient: ash,
    // the camera holds back so the whole terrace and the dragon stay in view
    clamp: (t) => {
      const l = toLocal(t.x, t.z);
      const w = toWorld(THREE.MathUtils.clamp(l.x, -3, 3), THREE.MathUtils.clamp(l.z, -5.5, -3.5));
      t.x = w.x;
      t.z = w.z;
    },
    tick(dt, t, player, target, motion) {
      moon.position.set(target.x - 10, 26, target.z + 8);
      moon.target.position.copy(target);
      if (motion) ash.update(dt, player.x, player.z);
    },
  };
}
