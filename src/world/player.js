// The hooded adventurer: built from simple shaded shapes, animated in code.
import * as THREE from 'three';
import { PAL, glowTexture } from './geo.js';
import { makeGear } from './gear.js';
import { buildAdventurer, buildWanderer } from './characters.js';

export { buildAdventurer }; // still importable from here; the model itself lives in characters.js

// A short dagger, point down (local -Y), grip at y≈0.43: used in the stump and in the wanderer's hand.
export function makeDagger() {
  const g = new THREE.Group();
  const steel = new THREE.MeshLambertMaterial({ color: 0xc9d2dc, flatShading: true, emissive: 0x1a2028 });
  const dark = new THREE.MeshLambertMaterial({ color: 0x2a211a, flatShading: true });
  const brass = new THREE.MeshLambertMaterial({ color: PAL.gold, flatShading: true });
  const add = (geo, m, y) => {
    const o = new THREE.Mesh(geo, m);
    o.position.y = y;
    o.castShadow = true;
    g.add(o);
    return o;
  };
  add(new THREE.BoxGeometry(0.07, 0.34, 0.018), steel, 0.17 - 0.02); // blade
  const tip = add(new THREE.ConeGeometry(0.05, 0.1, 4), steel, -0.05);
  tip.rotation.x = Math.PI;
  tip.scale.z = 0.36;
  add(new THREE.BoxGeometry(0.2, 0.035, 0.05), brass, 0.34); // guard
  add(new THREE.CylinderGeometry(0.022, 0.026, 0.15, 6), dark, 0.43); // grip
  add(new THREE.SphereGeometry(0.035, 6, 4), brass, 0.52); // pommel
  return g;
}

// How each weapon sits in the hand. Models from gear.js stand blade-up around their centre;
// `grip` is the grip's height in the model, `flip` turns the blade to point away from the hand
// (forward when the arm swings up), `tilt` angles it forward at rest.
const HOLD = {
  Longsword: { grip: -0.47, flip: true, scale: 0.72, tilt: -0.7 },
  Greatsword: { grip: -0.51, flip: true, scale: 0.74, tilt: -0.6 },
  'Great Hammer': { grip: -0.6, flip: true, scale: 0.7, tilt: -0.5 },
  Chakram: { grip: -0.29, flip: true, scale: 0.6, tilt: -0.9 },
  Kunai: { grip: -0.2, flip: true, scale: 0.6, tilt: -0.9 },
  'War Fan': { grip: -0.45, flip: true, scale: 0.6, tilt: -0.9 },
  Spear: { grip: -0.3, flip: true, scale: 0.68, tilt: -1.0 },
  Catalyst: { grip: -0.25, scale: 0.8, tilt: 0.1 },
  Bow: { grip: 0, scale: 0.75, tilt: 0, yaw: Math.PI / 2 },
  Tome: { grip: 0, scale: 0.55, tilt: -1.2, z: 0.12 },
  Shuriken: { grip: 0, scale: 0.4, tilt: -1.3, z: 0.08 },
  Gun: { grip: -0.12, scale: 0.75, tilt: -1.4, z: 0.05 },
  default: { grip: 0, scale: 0.6, tilt: 0 },
};

function held(model, { grip = 0, flip = false, scale = 1, tilt = -0.8, yaw = 0, z = 0 }) {
  const holder = new THREE.Group();
  holder.rotation.set(tilt, yaw, 0);
  holder.position.z = z;
  const inner = new THREE.Group();
  inner.add(model);
  inner.scale.setScalar(scale);
  if (flip) inner.rotation.x = Math.PI;
  // bring the grip to the hand
  inner.position.y = (flip ? 1 : -1) * grip * model.scale.y * scale;
  holder.add(inner);
  return holder;
}

const ease3 = (t) => t * t * (3 - 2 * t);
const bell = (k) => Math.sin(k * Math.PI);
// Attack animations. `pose` holds arm angles (x: negative raises forward; lz: positive swings
// the weapon arm across the body), torso twist, lean and a little hop. k runs 0 → 1.
export const STYLES = {
  // dagger: a quick forward stab (twin daggers alternate hands)
  stab: {
    dur: 0.24,
    pose(p, k, alt) {
      const v = -1.25 * bell(k);
      if (alt && p.twin) p.r = v;
      else p.l = v;
      p.twist = 0.25 * bell(k);
    },
  },
  twin: {
    dur: 0.2,
    pose(p, k, alt) {
      const v = -1.3 * bell(k);
      if (alt) {
        p.r = v;
        p.twist = -0.3 * bell(k);
      } else {
        p.l = v;
        p.twist = 0.3 * bell(k);
      }
    },
  },
  // longsword: a wide horizontal slash across the body
  slash: {
    dur: 0.3,
    pose(p, k) {
      const up = Math.min(1, k * 4) * (1 - Math.max(0, k - 0.8) / 0.2);
      p.l = -1.35 * up;
      p.lz = THREE.MathUtils.lerp(-1.1, 1.0, ease3(Math.min(1, k * 1.25))) * up;
      p.twist = THREE.MathUtils.lerp(-0.55, 0.6, ease3(k)) * up;
    },
  },
  // greatsword: raised high behind the head, then brought down hard
  cleave: {
    dur: 0.5,
    pose(p, k) {
      const a = k < 0.45 ? THREE.MathUtils.lerp(0, -2.9, ease3(k / 0.45)) : THREE.MathUtils.lerp(-2.9, -0.7, ease3(Math.min(1, (k - 0.45) / 0.2)));
      const back = k > 0.85 ? (k - 0.85) / 0.15 : 0;
      p.l = p.r = a * (1 - back);
      p.lean = k > 0.5 ? 0.3 * (1 - back) : -0.15 * (k / 0.5);
      p.twist = 0;
    },
  },
  // great hammer: both arms overhead, a little jump, and a ground slam
  slam: {
    dur: 0.55,
    pose(p, k) {
      const a = k < 0.5 ? THREE.MathUtils.lerp(0, -3.0, ease3(k / 0.5)) : THREE.MathUtils.lerp(-3.0, -0.9, ease3(Math.min(1, (k - 0.5) / 0.15)));
      const back = k > 0.85 ? (k - 0.85) / 0.15 : 0;
      p.l = p.r = a * (1 - back);
      p.hop = k < 0.5 ? Math.sin((k / 0.5) * Math.PI) * 0.3 : 0;
      p.lean = k > 0.5 ? 0.4 * (1 - back) : -0.2 * (k / 0.5);
    },
  },
  // shuriken, kunai, chakram: arm back, then a snapping throw
  throw: {
    dur: 0.22,
    pose(p, k) {
      const a = k < 0.35 ? THREE.MathUtils.lerp(0, 1.0, k / 0.35) : THREE.MathUtils.lerp(1.0, -1.6, ease3(Math.min(1, (k - 0.35) / 0.3)));
      const back = k > 0.75 ? (k - 0.75) / 0.25 : 0;
      p.l = a * (1 - back);
      p.lz = 0.4 * bell(k);
      p.twist = (k < 0.35 ? -0.45 * (k / 0.35) : THREE.MathUtils.lerp(-0.45, 0.5, Math.min(1, (k - 0.35) / 0.3))) * (1 - back);
    },
  },
  // staff: thrust forward and hold as the bolt leaves it
  cast: {
    dur: 0.32,
    pose(p, k) {
      const up = Math.min(1, k * 4) * (1 - Math.max(0, k - 0.7) / 0.3);
      p.l = -1.45 * up;
      p.r = -0.6 * up;
      p.lean = 0.12 * up;
    },
  },
  // bow: bow arm out, the other arm draws and lets go
  // revolver: arm snaps out straight, kicks up with the shot
  gun: {
    dur: 0.3,
    pose(p, k) {
      const up = Math.min(1, k * 8) * (1 - Math.max(0, k - 0.7) / 0.3);
      p.l = (-1.55 - 0.35 * Math.max(0, 1 - Math.abs(k - 0.25) * 8)) * up;
      p.twist = -0.2 * up;
    },
  },
  shoot: {
    dur: 0.36,
    pose(p, k) {
      const up = Math.min(1, k * 5) * (1 - Math.max(0, k - 0.75) / 0.25);
      p.l = -1.55 * up;
      p.r = (k < 0.5 ? -1.5 : THREE.MathUtils.lerp(-1.5, -0.9, (k - 0.5) / 0.2)) * up;
      p.rz = 0.6 * up;
      p.twist = -0.35 * up;
    },
  },
  // tome: book raised, free hand pushes the orbs out
  read: {
    dur: 0.4,
    pose(p, k) {
      const up = Math.min(1, k * 4) * (1 - Math.max(0, k - 0.7) / 0.3);
      p.l = -1.1 * up;
      p.lz = 0.4 * up;
      p.r = -1.5 * up * (0.7 + 0.3 * bell(k));
    },
  },
};

const WALK = 4.4;
const RUN = 7.4;

export class Player {
  // No rigOpts: you, the Wanderer (the knight in characters.js). With rigOpts: a hooded adventurer
  // in those colours. With a builder function (buildAutumn, buildAkhilesh): that model.
  constructor(scene, rigOpts = null) {
    this.rig = typeof rigOpts === 'function' ? rigOpts() : rigOpts ? buildAdventurer(rigOpts) : buildWanderer();
    this.obj = this.rig.root;
    scene.add(this.obj);
    // warm pool of lantern light on the ground keeps the player easy to spot
    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 2.6),
      new THREE.MeshBasicMaterial({
        map: glowTexture('rgba(255,190,110,0.55)', 'rgba(255,140,60,0)'),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.03;
    this.obj.add(halo);
    this.vel = new THREE.Vector2();
    this.heading = 0;
    this.phase = 0;
    this.t = 0;
    this.interactT = 0;
    this.hopT = 0;
    this.strikeT = 0;
    this.strikeDur = 0.26;
    this.style = 'stab';
    this.alt = false;
    // what's held: one hand for most weapons, both for twin daggers
    this.hands = [new THREE.Group(), new THREE.Group()];
    this.hands.forEach((h, i) => {
      h.position.set(0, -0.56, 0.04);
      this.rig.arms[i].add(h);
    });
    this.weaponType = undefined;
  }

  // Show the right weapon in hand: nothing, the Ashen Dagger, or a weapon from the Forge.
  setLoadout({ dagger = false, type = null, color = 0xffffff } = {}) {
    const key = type || (dagger ? 'Dagger' : '');
    if (key === this.weaponType) return;
    this.weaponType = key;
    for (const h of this.hands) h.clear();
    if (!key) return;
    if (key === 'Dagger' || key === 'Twin Daggers') {
      for (const i of key === 'Dagger' ? [0] : [0, 1]) this.hands[i].add(held(makeDagger(), { grip: 0.43, scale: 1.5 }));
      return;
    }
    const H = HOLD[key] || HOLD.default;
    this.hands[0].add(held(makeGear(key, color), H));
  }
  // Show the worn accessory: shoulder plates, a talisman, a ring, a buckler or boot cuffs.
  setAccessory(acc) {
    const key = acc ? acc.key : '';
    if (key === this.accKey) return;
    this.accKey = key;
    for (const g of this.accParts || []) g.parent?.remove(g);
    this.accParts = [];
    if (!acc) return;
    const r = this.rig;
    const C = acc.color || 0xffd257;
    const metal = new THREE.MeshLambertMaterial({ color: 0xb4b8c0, flatShading: true }); // silver, to match the wanderer's armour
    const gold = new THREE.MeshLambertMaterial({ color: PAL.gold, flatShading: true });
    const glowM = new THREE.MeshBasicMaterial({ color: C, toneMapped: false });
    const put = (parent, geo, m, x, y, z) => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, z);
      o.castShadow = true;
      parent.add(o);
      this.accParts.push(o);
      return o;
    };
    if (acc.type === 'Armor') {
      // Sir Wade's angled shoulder plates (on the arms, so they move with them), edged with the accessory's glow
      r.arms.forEach((arm, i) => {
        const s = i ? 1 : -1;
        put(arm, new THREE.BoxGeometry(0.26, 0.13, 0.26), metal, s * 0.03, 0.05, 0).rotation.z = s * -0.35;
        put(arm, new THREE.BoxGeometry(0.275, 0.025, 0.275), glowM, s * 0.045, -0.02, 0).rotation.z = s * -0.35;
      });
      put(r.torso, new THREE.BoxGeometry(0.3, 0.32, 0.05), metal, 0, 0.36, 0.25);
      put(r.torso, new THREE.BoxGeometry(0.05, 0.22, 0.02), glowM, 0, 0.38, 0.28);
    } else if (acc.type === 'Talisman') {
      put(r.torso, new THREE.TorusGeometry(0.2, 0.012, 3, 16, Math.PI), gold, 0, 0.62, 0.17).rotation.set(0.5, 0, Math.PI);
      put(r.torso, new THREE.OctahedronGeometry(0.1), glowM, 0, 0.4, 0.36).scale.set(1, 1.4, 0.6);
    } else if (acc.type === 'Ring') {
      put(r.arms[1], new THREE.TorusGeometry(0.065, 0.02, 4, 12), gold, 0, -0.54, 0).rotation.x = Math.PI / 2;
      put(r.arms[1], new THREE.OctahedronGeometry(0.04), glowM, 0, -0.54, 0.07);
      const spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 32), color: C, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      spark.scale.set(0.35, 0.35, 1);
      spark.position.set(0, -0.54, 0.08);
      r.arms[1].add(spark);
      this.accParts.push(spark);
    } else if (acc.type === 'Shield') {
      const buck = put(r.arms[1], new THREE.CylinderGeometry(0.2, 0.2, 0.05, 12), new THREE.MeshLambertMaterial({ color: 0x6a5038, flatShading: true }), 0.1, -0.32, 0);
      buck.rotation.z = Math.PI / 2;
      put(r.arms[1], new THREE.SphereGeometry(0.06, 6, 4), glowM, 0.135, -0.32, 0);
      put(r.arms[1], new THREE.TorusGeometry(0.2, 0.02, 4, 16), metal, 0.11, -0.32, 0).rotation.y = Math.PI / 2;
    } else if (acc.type === 'Boots') {
      for (const leg of r.legs) {
        put(leg, new THREE.BoxGeometry(0.23, 0.06, 0.28), glowM, 0, -0.47, 0.02);
        put(leg, new THREE.BoxGeometry(0.21, 0.14, 0.27), metal, 0, -0.73, 0.06);
      }
    }
  }

  // kept for older callers
  setDagger(on) {
    this.setLoadout({ dagger: on });
  }

  // play the attack animation for a style (see STYLES)
  strike(style = 'stab') {
    const st = STYLES[style] || STYLES.stab;
    this.style = style;
    this.strikeDur = st.dur;
    this.strikeT = st.dur;
    this.alt = !this.alt;
  }

  get x() {
    return this.obj.position.x;
  }
  get z() {
    return this.obj.position.z;
  }

  place(x, z, heading = 0) {
    this.obj.position.set(x, 0, z);
    this.heading = heading;
    this.obj.rotation.y = heading;
  }

  interact() {
    this.interactT = 0.6;
  }
  discover() {
    this.hopT = 0.7;
  }

  // dir: desired world-space direction {x, z} with length ≤ 1. walkable(x, z) → bool.
  update(dt, dir, sprint, walkable) {
    this.t += dt;
    const max = sprint ? RUN : WALK;
    const tx = dir.x * max;
    const tz = dir.z * max;
    const k = 1 - Math.exp(-dt * 14);
    this.vel.x += (tx - this.vel.x) * k;
    this.vel.y += (tz - this.vel.y) * k;
    const speed = Math.hypot(this.vel.x, this.vel.y);

    // move with sliding: try both axes, then each alone
    const p = this.obj.position;
    const nx = p.x + this.vel.x * dt;
    const nz = p.z + this.vel.y * dt;
    if (walkable(nx, nz)) {
      p.x = nx;
      p.z = nz;
    } else if (walkable(nx, p.z)) p.x = nx;
    else if (walkable(p.x, nz)) p.z = nz;

    if (speed > 0.3) {
      const want = Math.atan2(this.vel.x, this.vel.y);
      let d = want - this.heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.heading += d * (1 - Math.exp(-dt * 16));
      this.obj.rotation.y = this.heading;
    }

    this.animate(dt, speed);
    return speed;
  }

  animate(dt, speed) {
    const r = this.rig;
    const run = Math.min(1, speed / RUN);
    const moving = speed > 0.3;
    this.phase += dt * (moving ? 3.2 + speed * 1.3 : 0);
    const sw = moving ? Math.sin(this.phase) * (0.55 + run * 0.45) : 0;
    const ease = 1 - Math.exp(-dt * 12);

    r.legs[0].rotation.x += (sw - r.legs[0].rotation.x) * ease;
    r.legs[1].rotation.x += (-sw - r.legs[1].rotation.x) * ease;
    // idle / walking pose, then the attack pose on top while striking
    const pose = { l: -sw * 0.8, lz: 0, r: sw * 0.35 - 0.15, rz: 0, twist: 0, lean: 0, hop: 0 };
    if (this.interactT > 0) {
      this.interactT -= dt;
      pose.r = -1.3 * Math.sin(Math.min(1, (0.6 - this.interactT) / 0.25) * Math.PI * 0.5);
    }
    let fast = false;
    if (this.strikeT > 0) {
      this.strikeT -= dt;
      const k = THREE.MathUtils.clamp(1 - this.strikeT / this.strikeDur, 0, 1);
      STYLES[this.style].pose(pose, k, this.alt);
      fast = true;
    }
    const e2 = fast ? 1 - Math.exp(-dt * 38) : ease;
    r.arms[0].rotation.x += (pose.l - r.arms[0].rotation.x) * e2;
    r.arms[0].rotation.z += (pose.lz - r.arms[0].rotation.z) * e2;
    r.arms[1].rotation.x += (pose.r - r.arms[1].rotation.x) * e2;
    r.arms[1].rotation.z += (pose.rz - r.arms[1].rotation.z) * e2;
    r.torso.rotation.y += (pose.twist - r.torso.rotation.y) * e2;
    this.leanX = pose.lean;
    this.strikeHop = pose.hop;

    const bob = moving ? Math.abs(Math.sin(this.phase)) * (0.05 + run * 0.05) : Math.sin(this.t * 2) * 0.012;
    let hop = 0;
    if (this.hopT > 0) {
      this.hopT -= dt;
      hop = Math.sin((1 - this.hopT / 0.7) * Math.PI) * 0.35;
    }
    r.body.position.y = bob + hop + (this.strikeHop || 0);
    r.body.rotation.x += ((moving ? 0.08 + run * 0.14 : 0) + (this.leanX || 0) - r.body.rotation.x) * ease;
    r.torso.scale.y = 1 + (moving ? 0 : Math.sin(this.t * 2) * 0.012);
    r.cloak.rotation.x = moving ? -0.1 - run * 0.15 : Math.sin(this.t * 1.3) * 0.03;
    r.head.rotation.y = moving ? 0 : Math.sin(this.t * 0.5) * 0.25;

    if (r.light) r.light.intensity = 9 + Math.sin(this.t * 13) * 0.6 + Math.sin(this.t * 7.1) * 0.4;
  }
}
