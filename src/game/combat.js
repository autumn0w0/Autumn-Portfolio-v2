// Top-down combat for the road trials: the wanderer's attacks (from the current build),
// a dash with brief invulnerability, enemies and their attacks, hits, knockback and deaths.
// Everything here works in world coordinates on the current area's scene.
import * as THREE from 'three';
import { glowTexture } from '../world/geo.js';
import { makeEnemy } from '../world/enemies.js';
import { stats, currentRelic, currentSpell } from './build.js';
import { textSprite } from '../world/effects.js';
import * as sfx from './sfx.js';

const PR = 0.35; // player radius
// every spawned enemy is tougher and a little quicker than its base stats
const ENEMY_BUFF = { hp: 1.5, speed: 1.15 };
const WHITE = new THREE.Color(0xe6f4ff);
let _dot;
const dot = () => (_dot ||= glowTexture('rgba(255,255,255,1)', 'rgba(255,255,255,0)', 32));

export class Combat {
  constructor(area, player, { onDeath, onKill, onHurt, hard = false } = {}) {
    this.hard = hard; // a retrial: enemies have 50% more health and move 20% faster (on top of ENEMY_BUFF)
    this.area = area;
    this.scene = area.scene;
    this.player = player;
    this.on = { onDeath, onKill, onHurt };
    this.s = stats();
    this.hp = this.s.maxHp;
    this.enemies = [];
    this.shots = [];
    this.fx = [];
    this.cd = 0;
    this.dashCd = 0;
    this.dashT = 0;
    this.dashDir = new THREE.Vector3();
    this.invuln = 0;
    this.shake = 0;
    this.dead = false;
    this.later = []; // follow-up strikes (second dagger, kunai bursts)
    this.numbers = []; // floating damage numbers over practice targets
    this.regenT = 0;
    this.standUsed = false;
    this.relic = currentRelic();
    this.relicCd = 0;
    this.spell = currentSpell();
    this.spellCd = 0;
    this.zones = []; // lingering spell areas (Cloudburst)
    this.wells = []; // Gradient Well: pulls things in, then collapses
    this.serpents = []; // Coiling Python: a winding, biting light
    this.familiar = null;
    this.ward = null; // Scholar's Ward: { hits, t, mesh }
    this.parryT = 0;
    this.bursts = new Bursts(this.scene);
  }

  get dashing() {
    return this.dashT > 0;
  }

  dispose() {
    for (const e of this.enemies) if (!e.keep) this.scene.remove(e.obj);
    for (const n of this.numbers) this.scene.remove(n.s);
    this.numbers = [];
    for (const z of this.zones) this.scene.remove(z.mesh);
    this.zones = [];
    for (const w of this.wells) this.scene.remove(w.g);
    this.wells = [];
    for (const s of this.serpents) s.segs.forEach((m) => this.scene.remove(m));
    this.serpents = [];
    if (this.familiar) this.scene.remove(this.familiar.obj);
    this.familiar = null;
    if (this.ward) this.player.obj.remove(this.ward.mesh); // the ward never follows you out
    this.ward = null;
    for (const s of this.shots) this.scene.remove(s.mesh);
    for (const f of this.fx) this.scene.remove(f.mesh);
    this.bursts.dispose();
    this.enemies = [];
    this.shots = [];
    this.fx = [];
    this.player.obj.visible = true;
  }

  facing() {
    const h = this.player.heading;
    return new THREE.Vector3(Math.sin(h), 0, Math.cos(h));
  }

  // ---------------- the wanderer ----------------
  attack() {
    if (this.dead || this.cd > 0 || this.dashing) return;
    const a = this.s.attack;
    this.cd = a.cd / (this.frenzyT > 0 ? 1.6 : 1); // Ember Spice: 60% faster
    this.player.strike(a.style);
    sfx.swing(a.style);
    // heavy weapons land at the bottom of the swing; the rest hit at once
    if (a.windup) this.later.push({ t: a.windup, a, quiet: true });
    else this.strike(a, true);
    // some weapons strike more than once per press
    for (let k = 1; k < (a.hits || 1); k++) this.later.push({ t: (a.windup || 0) + k * (a.gap || 0.1), a });
  }

  strike(a, quiet = false) {
    if (!quiet) {
      this.player.strike(a.style);
      sfx.swing(a.style);
    }
    const p = this.player.obj.position;
    const f = this.facing();
    if (a.kind === 'melee') {
      this.arcFx(p, f, a);
      for (const e of this.enemies) {
        const dx = e.x - p.x;
        const dz = e.z - p.z;
        const d = Math.hypot(dx, dz);
        if (d > a.range + e.r) continue;
        const ang = Math.acos(Math.max(-1, Math.min(1, (dx * f.x + dz * f.z) / Math.max(1e-4, d))));
        if (d < e.r + 0.3 || ang < THREE.MathUtils.degToRad(a.arc / 2)) this.hit(e, a.dmg, dx / d || f.x, dz / d || f.z);
      }
    } else if (a.kind === 'slam') {
      this.ringFx(p, a.range, a.color);
      sfx.slam();
      this.shake = Math.max(this.shake, 0.25);
      for (const e of this.enemies) {
        const dx = e.x - p.x;
        const dz = e.z - p.z;
        const d = Math.hypot(dx, dz);
        if (d < a.range + e.r) this.hit(e, a.dmg, dx / (d || 1), dz / (d || 1), 1.2);
      }
    } else if (a.kind === 'bolt') {
      // `count` fans several out at once (shurikens)
      const n = a.count || 1;
      for (let k = 0; k < n; k++) {
        const ang = (k - (n - 1) / 2) * (a.spread || 0.3);
        this.fire(p, f.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), ang), a, 'player');
      }
    } else if (a.kind === 'pierce') {
      // the spear: a long, narrow lance straight ahead that hits everything along it
      this.lanceFx(p, f, a);
      for (const e of this.enemies) {
        const dx = e.x - p.x;
        const dz = e.z - p.z;
        const along = dx * f.x + dz * f.z;
        const across = Math.abs(dx * f.z - dz * f.x);
        if (along > -0.3 && along < a.range + e.r && across < a.width / 2 + e.r) this.hit(e, a.dmg, f.x, f.z, 0.6);
      }
    } else if (a.kind === 'chakram') {
      this.fire(p, f, { ...a, boomerang: true, pierce: 99 }, 'player');
    } else if (a.kind === 'orbs') {
      for (let k = 0; k < (a.count || 1); k++) {
        const ang = (k - ((a.count || 1) - 1) / 2) * 0.5;
        const d = f.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), ang);
        this.fire(p, d, { ...a, homing: true }, 'player');
      }
    }
  }

  // ---------------- relics (Q) ----------------
  useRelic() {
    const r = this.relic;
    if (!r || this.dead || this.relicCd > 0) return false;
    const p = this.player.obj.position;
    this.relicCd = r.cd;
    this.player.strike('cast');
    if (r.key === 'rala') {
      // a mirror parry: the next blow within the window is turned aside
      this.parryT = 0.7;
      this.ringFx(p, 1.0, r.color);
      this.bursts.emit(p.x, 1, p.z, r.color, 14, 2);
    } else if (r.key === 'pulseboard') {
      this.pulse(p, 4.2, 1, 1.6, r.color);
    } else if (r.key === 'pneumonia') {
      this.heal(2);
      this.bursts.emit(p.x, 1.2, p.z, r.color, 30, 2.5);
      this.ringFx(p, 1.4, r.color);
    } else if (r.key === 'botsmith') {
      // a little stone golem: hovers by your shoulder and hurls rocks (the familiar's code)
      if (this.familiar) this.scene.remove(this.familiar.obj);
      const obj = new THREE.Group();
      const rock = new THREE.MeshLambertMaterial({ color: 0x8a7a68, flatShading: true });
      const body = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), rock);
      obj.add(body);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.18), rock);
      head.position.y = 0.26;
      obj.add(head);
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.02), new THREE.MeshBasicMaterial({ color: r.color, toneMapped: false }));
        eye.position.set(sx * 0.05, 0.28, 0.095);
        obj.add(eye);
        const fist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.09, 0), rock);
        fist.position.set(sx * 0.3, -0.05, 0.05);
        obj.add(fist);
      }
      obj.position.set(p.x, 1.6, p.z);
      this.scene.add(obj);
      this.familiar = { obj, life: 8, shot: 0.25, color: r.color, dmg: 1.5 };
      this.bursts.emit(p.x, 1.4, p.z, r.color, 22, 2);
    } else if (r.key === 'warden') {
      // sealed in gold: no harm gets through for a moment
      this.invuln = Math.max(this.invuln, 2.5);
      this.sealT = 2.5;
      this.ringFx(p, 1.3, r.color);
      this.bursts.emit(p.x, 1.1, p.z, r.color, 26, 2.2);
    } else if (r.key === 'deepfake') {
      // a true note: shatters every enemy shot nearby and stuns whoever is close, without hurting them
      const R = 6;
      this.ringFx(p, R, r.color);
      this.shake = Math.max(this.shake, 0.15);
      for (const s of this.shots) {
        if (s.owner === 'player' || Math.hypot(s.mesh.position.x - p.x, s.mesh.position.z - p.z) > R) continue;
        s.life = 0;
        this.bursts.emit(s.mesh.position.x, s.mesh.position.y, s.mesh.position.z, r.color, 6, 1.5);
      }
      for (const e of this.enemies) {
        if (e.dead || e.untouchable || e.dummy) continue;
        if (Math.hypot(e.x - p.x, e.z - p.z) < 4 + e.r) e.stun = Math.max(e.stun || 0, 2);
      }
    } else if (r.key === 'kravings') {
      // a craving: quicker hands for a while
      this.frenzyT = 6;
      this.bursts.emit(p.x, 1.0, p.z, r.color, 24, 2.4);
      this.ringFx(p, 1.1, r.color);
    }
    return true;
  }

  // ---------------- spells (F) ----------------
  castSpell() {
    const sp = this.spell;
    if (!sp || this.dead || this.spellCd > 0) return false;
    const p = this.player.obj.position;
    const f = this.facing();
    this.spellCd = sp.cd;
    this.player.strike('cast');
    sfx.spell();
    const live = () => this.enemies.filter((e) => !e.dead && !e.untouchable);
    if (sp.key === 'arc') {
      // chain lightning: nearest enemy ahead, then the nearest to that, up to four
      let from = { x: p.x + f.x * 0.6, z: p.z + f.z * 0.6 };
      const hit = new Set();
      for (let k = 0; k < 4; k++) {
        let best = null;
        let bd = k ? 4.5 : 8;
        for (const e of live()) {
          if (hit.has(e)) continue;
          const d = Math.hypot(e.x - from.x, e.z - from.z);
          if (d < bd && (k || (e.x - p.x) * f.x + (e.z - p.z) * f.z > -0.5)) {
            bd = d;
            best = e;
          }
        }
        if (!best) {
          if (!k) this.bolt(from, { x: p.x + f.x * 6, z: p.z + f.z * 6 }, sp.color);
          break;
        }
        this.bolt(from, best, sp.color);
        hit.add(best);
        this.hit(best, 2, best.x - from.x, best.z - from.z, 0.4);
        from = { x: best.x, z: best.z };
      }
    } else if (sp.key === 'cloud') {
      const cx = p.x + f.x * 4;
      const cz = p.z + f.z * 4;
      const mesh = new THREE.Mesh(new THREE.CircleGeometry(2.4, 32), new THREE.MeshBasicMaterial({ color: sp.color, transparent: true, opacity: 0.3, depthWrite: false }));
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(cx, 0.07, cz);
      this.scene.add(mesh);
      this.zones.push({ mesh, x: cx, z: cz, r: 2.4, life: 2.2, tick: 0, color: sp.color });
    } else if (sp.key === 'stream') {
      // a beam nine units long that pierces everything along it
      const len = 9;
      const geo = new THREE.BoxGeometry(0.35, 0.35, len);
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: sp.color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      mesh.position.set(p.x + (f.x * len) / 2, 1, p.z + (f.z * len) / 2);
      mesh.rotation.y = Math.atan2(f.x, f.z);
      this.scene.add(mesh);
      this.fx.push({ mesh, life: 0.25, max: 0.25 });
      for (const e of live()) {
        const rx = e.x - p.x;
        const rz = e.z - p.z;
        const along = rx * f.x + rz * f.z;
        const perp = Math.abs(rx * f.z - rz * f.x);
        if (along > 0 && along < len && perp < e.r + 0.4) this.hit(e, 3, f.x, f.z, 0.8);
      }
    } else if (sp.key === 'snare') {
      this.arcFx(p, f, { range: 5, arc: 70, color: sp.color });
      for (const e of live()) {
        const dx = e.x - p.x;
        const dz = e.z - p.z;
        const d = Math.hypot(dx, dz) || 1;
        const ang = Math.acos(Math.max(-1, Math.min(1, (dx * f.x + dz * f.z) / d)));
        if (d < 5 + e.r && ang < THREE.MathUtils.degToRad(35)) {
          this.hit(e, 1, dx / d, dz / d, 0);
          e.stun = Math.max(e.stun || 0, 2.5);
          this.bursts.emit(e.x, 0.4, e.z, sp.color, 10, 1.5);
        }
      }
    } else if (sp.key === 'ward') {
      if (this.ward) this.player.obj.remove(this.ward.mesh);
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(1.0, 20, 14), new THREE.MeshBasicMaterial({ color: sp.color, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      mesh.position.y = 1;
      this.player.obj.add(mesh);
      this.ward = { hits: 2, t: 5, mesh };
      this.bursts.emit(p.x, 1, p.z, sp.color, 18, 2);
    } else if (sp.key === 'sparks') {
      // five small homing sparks, fanned out in front
      for (let k = 0; k < 5; k++) {
        const d = f.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), (k - 2) * 0.35);
        this.fire(p, d, { kind: 'orbs', dmg: 1, speed: 10, range: 10, color: sp.color, homing: true }, 'player');
      }
    } else if (sp.key === 'well') {
      this.well(p.x + f.x * 4, p.z + f.z * 4, sp.color, 'player');
    } else if (sp.key === 'leap') {
      // blink to the farthest open spot up to five paces ahead (it hops over rocks and
      // props), then crack the ground on landing
      const from = { x: p.x, z: p.z };
      this.bursts.emit(p.x, 0.8, p.z, sp.color, 14, 2);
      const w = this.area.walkable;
      for (let k = 20; k > 0; k--) {
        const nx = from.x + f.x * k * 0.25;
        const nz = from.z + f.z * k * 0.25;
        if (w(nx, nz)) {
          p.x = nx;
          p.z = nz;
          break;
        }
      }
      this.bolt(from, { x: p.x, z: p.z }, sp.color);
      this.invuln = Math.max(this.invuln, 0.35);
      this.pulse(p, 2.4, 2, 1.2, sp.color);
      this.bursts.emit(p.x, 0.3, p.z, sp.color, 26, 3.5);
    } else if (sp.key === 'serpent') {
      this.serpent(p, f, sp.color, 'player');
    } else if (sp.key === 'familiar') {
      if (this.familiar) this.scene.remove(this.familiar.obj);
      const obj = new THREE.Group();
      const body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 1), new THREE.MeshBasicMaterial({ color: 0xece2ff, toneMapped: false }));
      obj.add(body);
      for (const s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.02), new THREE.MeshBasicMaterial({ color: 0x3a2a6a }));
        eye.position.set(s * 0.07, 0.03, 0.2);
        obj.add(eye);
      }
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot(), color: sp.color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      halo.scale.set(1.2, 1.2, 1);
      obj.add(halo);
      obj.position.set(p.x, 1.8, p.z);
      this.scene.add(obj);
      this.familiar = { obj, life: 10, shot: 0.3 };
      this.bursts.emit(p.x, 1.6, p.z, sp.color, 20, 2);
    }
    return true;
  }

  // Gradient Well at (x, z): drags enemies (or, if Autumn cast it, the wanderer) towards
  // its centre for two seconds, then collapses on whatever is still inside.
  well(x, z, color, owner) {
    const R = 3.0;
    const g = new THREE.Group();
    g.position.set(x, 0.08, z);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(R, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.2, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2;
    g.add(disc);
    // three spiral arms, spinning inwards
    for (let k = 0; k < 3; k++) {
      const arm = new THREE.Mesh(
        new THREE.RingGeometry(R * (0.3 + k * 0.22), R * (0.36 + k * 0.22), 24, 1, k * 2.1, 2.4),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
      );
      arm.rotation.x = -Math.PI / 2;
      arm.position.y = 0.01;
      g.add(arm);
    }
    this.scene.add(g);
    this.wells.push({ g, disc, x, z, r: R, life: 2, owner, color });
    this.bursts.emit(x, 0.5, z, color, 16, 2);
  }

  // Coiling Python from p along f: a serpent of light that winds forward and bites
  // each enemy (or the wanderer, if Autumn cast it) once.
  serpent(p, f, color, owner) {
    const segs = [];
    for (let k = 0; k < 12; k++) {
      const r = k === 0 ? 0.26 : 0.22 * (1 - k * 0.05);
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color: k === 0 ? 0xe8ffd0 : color, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }));
      m.visible = false;
      this.scene.add(m);
      segs.push(m);
    }
    this.serpents.push({ ox: p.x, oz: p.z, fx: f.x, fz: f.z, dist: 0.4, len: 11, speed: 8.5, trail: [], segs, hit: new Set(), owner, color, fade: 0, bit: false });
  }

  // a jagged bolt of lightning between two points
  bolt(a, b, color) {
    const pts = [];
    const n = 7;
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      const j = i && i < n ? 0.35 : 0;
      pts.push(new THREE.Vector3(a.x + (b.x - a.x) * k + (Math.random() - 0.5) * j, 1 + (Math.random() - 0.5) * j, a.z + (b.z - a.z) * k + (Math.random() - 0.5) * j));
    }
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, transparent: true, toneMapped: false }));
    this.scene.add(line);
    this.fx.push({ mesh: line, life: 0.22, max: 0.22 });
    this.bursts.emit(b.x, 1, b.z, color, 8, 2);
  }

  // knock back, hurt and stun everything within r
  pulse(p, r, dmg, stun, color) {
    this.ringFx(p, r, color);
    this.shake = Math.max(this.shake, 0.2);
    for (const e of this.enemies) {
      const dx = e.x - p.x;
      const dz = e.z - p.z;
      const d = Math.hypot(dx, dz) || 1;
      if (d > r + e.r || e.untouchable) continue;
      this.hit(e, dmg, dx / d, dz / d, 2.2);
      e.stun = Math.max(e.stun || 0, stun);
    }
    // enemy shots in range are snuffed out too
    for (const s of this.shots) if (s.owner !== 'player' && Math.hypot(s.mesh.position.x - p.x, s.mesh.position.z - p.z) < r) s.life = 0;
  }

  dash(dir) {
    if (this.dead || this.dashCd > 0) return;
    const d = dir.lengthSq() > 0.01 ? dir.clone().normalize() : this.facing();
    this.dashDir.copy(d);
    this.dashT = 0.17;
    this.dashCd = this.s.dashCd;
    this.invuln = Math.max(this.invuln, 0.28);
    this.player.heading = Math.atan2(d.x, d.z);
    this.player.obj.rotation.y = this.player.heading;
    this.bursts.emit(this.player.x, 0.4, this.player.z, 0xc8d8ff, 10, 2);
    sfx.dash();
  }

  hurt(dmg, fromX, fromZ) {
    if (this.dead || this.invuln > 0) return;
    if (this.ward && this.ward.hits > 0) {
      // Scholar's Ward soaks the blow
      this.ward.hits--;
      this.invuln = 0.5;
      sfx.ward();
      this.bursts.emit(this.player.obj.position.x, 1, this.player.obj.position.z, 0xf0d890, 16, 3);
      if (this.ward.hits <= 0) this.ward.t = 0;
      return;
    }
    if (this.parryT > 0) {
      // the Duelist's Mirror turns the blow aside
      this.parryT = 0;
      this.invuln = 0.5;
      sfx.parry();
      this.pulse(this.player.obj.position, 2.8, 1, 2, 0x9fd4ff);
      return;
    }
    const d = Math.max(0.5, dmg * this.s.dmgTaken);
    this.hp = Math.max(0, this.hp - d);
    this.invuln = 0.9;
    this.shake = 0.35;
    // knock the wanderer back
    const p = this.player.obj.position;
    const dx = p.x - fromX;
    const dz = p.z - fromZ;
    const l = Math.hypot(dx, dz) || 1;
    this.push(p, (dx / l) * 1.1, (dz / l) * 1.1);
    this.bursts.emit(p.x, 0.9, p.z, 0xff5a4a, 14, 3);
    if (this.hp <= 0 && this.s.lastStand && !this.standUsed) {
      // the Beta Tester's Charm: one killing blow per trial is shrugged off
      this.standUsed = true;
      this.hp = 1;
      this.invuln = 1.6;
      this.bursts.emit(p.x, 1, p.z, 0xffe08a, 30, 4);
    }
    if (this.hp > 0) sfx.playerHurt();
    this.on.onHurt?.(this.hp, this.s.maxHp);
    if (this.hp <= 0) {
      this.dead = true;
      this.player.obj.visible = true;
      sfx.playerDeath();
      this.on.onDeath?.();
    }
  }

  heal(n) {
    if (this.hp < this.s.maxHp) sfx.heal();
    this.hp = Math.min(this.s.maxHp, this.hp + n);
    this.on.onHurt?.(this.hp, this.s.maxHp);
  }

  // move a position by (dx, dz), sliding along walls
  push(p, dx, dz) {
    const w = this.area.walkable;
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      const nx = p.x + dx / steps;
      const nz = p.z + dz / steps;
      if (w(nx, nz)) {
        p.x = nx;
        p.z = nz;
      } else if (w(nx, p.z)) p.x = nx;
      else if (w(p.x, nz)) p.z = nz;
      else {
        // wedged against something round: try stepping round it at an angle
        const sx = dx / steps;
        const sz = dz / steps;
        for (const a of [0.8, -0.8, 1.57, -1.57]) {
          const c = Math.cos(a);
          const s = Math.sin(a);
          const tx = p.x + sx * c - sz * s;
          const tz = p.z + sx * s + sz * c;
          if (w(tx, tz)) {
            p.x = tx;
            p.z = tz;
            break;
          }
        }
      }
    }
  }

  // the nearest walkable spot to (x, z), searching outward in rings
  freeSpot(x, z) {
    const w = this.area.walkable;
    if (w(x, z)) return { x, z };
    for (let r = 0.3; r <= 4; r += 0.3)
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        const tx = x + Math.cos(a) * r;
        const tz = z + Math.sin(a) * r;
        if (w(tx, tz)) return { x: tx, z: tz };
      }
    return { x, z };
  }

  // ---------------- enemies ----------------
  spawn(type, x, z) {
    const e = makeEnemy(type);
    e.hp = e.maxHp = Math.ceil(e.hp * ENEMY_BUFF.hp * (this.hard ? 1.5 : 1));
    e.speedMul = ENEMY_BUFF.speed * (this.hard ? 1.2 : 1);
    // never start inside a prop or wall, or it could never move
    ({ x, z } = this.freeSpot(x, z));
    e.x = x;
    e.z = z;
    e.obj.position.set(x, 0, z);
    e.t = Math.random() * 2;
    e.spawnT = 0.6; // rises from the ground, harmless while it does
    this.scene.add(e.obj);
    this.enemies.push(e);
    this.bursts.emit(x, 0.2, z, e.color, 12, 2);
    return e;
  }

  // A practice target (the training yard's dummy and archery board): takes hits, never breaks.
  addTarget(t) {
    this.enemies.push({ ...t, dummy: true, keep: true, hp: Infinity, contact: 0, kbMul: 0, kx: 0, kz: 0, flash: 0, t: 0, spawnT: 0, hitT: 0, think() {} });
  }

  // a boss with its own brain (the dragon, Autumn): pushed in as it is
  addBoss(e) {
    Object.assign(e, { kx: 0, kz: 0, flash: 0, t: 0, spawnT: 0, kbMul: e.kbMul ?? 0 });
    e.x ??= e.obj.position.x;
    e.z ??= e.obj.position.z;
    e.maxHp ??= e.hp;
    this.enemies.push(e);
    return e;
  }

  hit(e, dmg, nx, nz, kb = 0.7) {
    if (e.dead || e.untouchable) return;
    const crit = Math.random() < this.s.crit;
    let d = dmg * (crit ? 2 : 1) * (e.dmgMul || 1); // dmgMul: the dragon's lowered head takes double
    // a boss may turn the blow aside (Autumn's ward and mirror), or soften it
    if (e.onHit) {
      const r = e.onHit(d, crit);
      if (r === false) return;
      if (typeof r === 'number') d = r;
    }
    sfx.enemyHit(crit);
    if (e.dummy) {
      e.flash = 0.12;
      e.hitT = 0.6;
      e.hitX = nx;
      e.hitZ = nz;
      this.bursts.emit(e.x, 1.1, e.z, crit ? 0xffe08a : e.color, crit ? 16 : 9, crit ? 4 : 2.5);
      if (crit) this.shake = Math.max(this.shake, 0.12);
      this.number(e, d, crit);
      return;
    }
    e.hp -= d;
    e.flash = 0.12;
    e.kx = nx * kb * e.kbMul;
    e.kz = nz * kb * e.kbMul;
    this.bursts.emit(e.x, 0.7, e.z, crit ? 0xffe08a : 0xffffff, crit ? 16 : 8, crit ? 4 : 2.5);
    if (crit) this.shake = Math.max(this.shake, 0.15);
    if (e.hp <= 0 && e.lastStand) {
      // Autumn's Beta Tester's Charm: the first killing blow is shrugged off
      e.lastStand = false;
      e.hp = Math.ceil(e.maxHp * 0.25);
      this.bursts.emit(e.x, 1.2, e.z, 0xffe08a, 40, 4);
      e.onSave?.();
    }
    if (e.hp <= 0) {
      e.dead = true;
      sfx.enemyDeath();
      this.bursts.emit(e.x, 0.5, e.z, e.color, 26, 4);
      if (!e.keepBody) this.scene.remove(e.obj);
      else {
        // a body that stays (the bosses) mustn't stay frozen in the white hit flash:
        // dead enemies are skipped by update(), so the flash would never fade
        e.flash = 0;
        for (const m of e.mats || []) {
          if (e.baseEm) m.emissive.copy(e.baseEm);
          else m.emissive.setScalar(0);
        }
      }
      if (this.s.killHeal && Math.random() < this.s.killHeal && this.hp < this.s.maxHp) this.heal(1);
      this.on.onKill?.(e);
    }
  }

  number(e, d, crit) {
    const txt = Number.isInteger(d) ? String(d) : d.toFixed(1);
    const s = textSprite(txt, { color: crit ? '#ffd257' : '#f4ead2', h: crit ? 0.8 : 0.62 });
    s.renderOrder = 10;
    s.material.depthTest = false;
    s.position.set(e.x + (Math.random() - 0.5) * 0.5, 2.3, e.z);
    this.scene.add(s);
    this.numbers.push({ s, life: 0.9 });
  }

  // ---------------- projectiles ----------------
  fire(p, dir, a, owner) {
    if (owner !== 'player') sfx.enemyShot();
    const mesh = new THREE.Mesh(
      a.shape === 'crescent'
        ? crescentGeo()
        : owner !== 'player'
        ? a.shape === 'skull'
          ? new THREE.IcosahedronGeometry(0.21, 1).scale(1, 0.92, 1.08)
          : new THREE.IcosahedronGeometry(0.2, 0)
        : a.shape === 'star'
          ? starGeo()
          : a.shape === 'arrow'
            ? arrowGeo()
          : a.kind === 'chakram'
            ? new THREE.TorusGeometry(0.22, 0.05, 4, 14).rotateX(Math.PI / 2)
            : new THREE.SphereGeometry(a.kind === 'orbs' ? 0.14 : 0.11, 8, 6),
      new THREE.MeshBasicMaterial({ color: a.color, toneMapped: false }),
    );
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot(), color: a.color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.set(0.8, 0.8, 1);
    mesh.add(glow);
    const y = owner === 'player' ? 1.0 : 0.7;
    mesh.position.set(p.x + dir.x * 0.5, y, p.z + dir.z * 0.5);
    if (a.shape === 'arrow') {
      mesh.rotation.y = Math.atan2(dir.x, dir.z); // point along its flight
      glow.scale.set(0.5, 0.5, 1);
    }
    if (a.shape === 'crescent') {
      // a C of wind, bowed forward, flat over the ground and turned to face its flight
      mesh.material.transparent = true;
      mesh.material.opacity = 0.85;
      mesh.material.side = THREE.DoubleSide;
      mesh.material.blending = THREE.AdditiveBlending;
      mesh.material.depthWrite = false;
      const trail = new THREE.Mesh(crescentGeo(0.78), new THREE.MeshBasicMaterial({ color: a.color, transparent: true, opacity: 0.35, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
      trail.position.z = -0.25;
      mesh.add(trail);
      glow.scale.set(1.6, 1.6, 1);
      glow.material.opacity = 0.5;
      mesh.position.y = 0.7;
      mesh.rotation.y = Math.atan2(dir.x, dir.z);
    }
    if (a.shape === 'skull') {
      // a glowing green skull: a jaw and two dark eye sockets on the cranium, facing where it flies
      const dark = new THREE.MeshBasicMaterial({ color: 0x06140a });
      const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.14), mesh.material);
      jaw.position.set(0, -0.16, 0.06);
      mesh.add(jaw);
      for (const sx of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), dark);
        eye.position.set(sx * 0.075, 0.02, 0.17);
        mesh.add(eye);
      }
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.06, 3), dark);
      nose.position.set(0, -0.06, 0.2);
      nose.rotation.x = Math.PI;
      mesh.add(nose);
      glow.scale.set(1.1, 1.1, 1);
      mesh.rotation.y = Math.atan2(dir.x, dir.z);
    }
    this.scene.add(mesh);
    this.shots.push({ mesh, vx: dir.x * a.speed, vz: dir.z * a.speed, speed: a.speed, life: a.range / a.speed, dmg: a.dmg, owner, pierce: a.pierce || 0, homing: a.homing, seeker: a.seeker, hitSet: new Set(), boomerang: a.boomerang, out: a.range / a.speed, spin: a.shape === 'star' || a.kind === 'chakram', face: a.shape === 'skull' || a.shape === 'crescent', hitR: a.hitR || 0.2, grows: a.shape === 'crescent', splash: a.splash, color: a.color });
    if (a.boomerang) this.shots.at(-1).life = 6;
  }

  // ---------------- effects ----------------
  arcFx(p, f, a) {
    const geo = new THREE.RingGeometry(0.4, a.range, 20, 1, 0, THREE.MathUtils.degToRad(a.arc));
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: a.color, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    mesh.rotation.x = -Math.PI / 2;
    // ring starts at +x (local) and sweeps counter-clockwise; centre it on the facing direction
    const face = Math.atan2(-f.z, f.x);
    mesh.rotation.z = face - THREE.MathUtils.degToRad(a.arc / 2);
    mesh.position.set(p.x, 0.45, p.z);
    this.scene.add(mesh);
    this.fx.push({ mesh, life: 0.16, max: 0.16 });
  }

  // the spear's thrust: a long bright rectangle that shoots out from the wanderer and fades
  lanceFx(p, f, a) {
    const geo = new THREE.PlaneGeometry(a.width, a.range).rotateX(-Math.PI / 2).translate(0, 0, a.range / 2);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: a.color, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    const core = new THREE.Mesh(
      new THREE.PlaneGeometry(a.width * 0.28, a.range).rotateX(-Math.PI / 2).translate(0, 0.01, a.range / 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    mesh.add(core);
    mesh.rotation.y = Math.atan2(f.x, f.z);
    mesh.position.set(p.x, 0.5, p.z);
    mesh.scale.z = 0.25;
    this.scene.add(mesh);
    this.fx.push({ mesh, life: 0.2, max: 0.2, thrust: true });
  }

  // an area burst around (x, z): hurts every enemy inside, pushing them outward
  splash(x, z, s) {
    const { r, dmg } = s.splash;
    this.ringFx({ x, z }, r, s.color);
    this.bursts.emit(x, 0.6, z, s.color, 22, 3.5);
    this.shake = Math.max(this.shake, 0.1);
    for (const e of this.enemies) {
      if (e.dead || e.untouchable || e.spawnT > 0) continue;
      const dx = e.x - x;
      const dz = e.z - z;
      const d = Math.hypot(dx, dz);
      if (d < r + e.r) this.hit(e, dmg, dx / (d || 1), dz / (d || 1), 0.6);
    }
  }

  ringFx(p, r, color) {
    const mesh = new THREE.Mesh(new THREE.RingGeometry(r * 0.8, r, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(p.x, 0.1, p.z);
    this.scene.add(mesh);
    this.fx.push({ mesh, life: 0.3, max: 0.3, grow: true });
  }

  // a warning circle on the ground before an enemy's area attack
  telegraph(x, z, r, time, color = 0xff5a3a) {
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(r, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, depthWrite: false }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.06, z);
    this.scene.add(mesh);
    this.fx.push({ mesh, life: time, max: time, telegraph: true });
  }

  // ---------------- update ----------------
  update(dt, t) {
    const p = this.player.obj.position;
    this.cd = Math.max(0, this.cd - dt);
    this.dashCd = Math.max(0, this.dashCd - dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.shake = Math.max(0, this.shake - dt);
    this.relicCd = Math.max(0, this.relicCd - dt);
    this.frenzyT = Math.max(0, (this.frenzyT || 0) - dt);
    if (this.frenzyT > 0 && Math.random() < dt * 14) this.bursts.emit(p.x, 0.9, p.z, 0xff8a4a, 1, 1.2);
    // the Warden's Seal: a golden glow instead of the hurt blink
    this.sealT = Math.max(0, (this.sealT || 0) - dt);
    if (this.sealT > 0 && Math.random() < dt * 18) this.bursts.emit(p.x, 0.4 + Math.random() * 1.4, p.z, 0xffd46a, 1, 1);
    this.rootT = Math.max(0, (this.rootT || 0) - dt); // rooted by a snare: can't move
    this.spellCd = Math.max(0, this.spellCd - dt);
    if (this.ward) {
      this.ward.t -= dt;
      this.ward.mesh.material.opacity = (0.14 + Math.sin(t * 6) * 0.06) * (this.ward.hits / 2 + 0.3);
      this.ward.mesh.rotation.y += dt;
      if (this.ward.t <= 0) {
        this.player.obj.remove(this.ward.mesh);
        this.ward = null;
      }
    }
    // Cloudburst: strikes everything inside every half second
    for (const z of this.zones) {
      z.life -= dt;
      z.tick -= dt;
      z.mesh.material.opacity = 0.18 + Math.max(0, Math.sin(t * 14)) * 0.18;
      if (z.tick <= 0) {
        z.tick = 0.5;
        this.bursts.emit(z.x + (Math.random() - 0.5) * 2.5, 2.4, z.z + (Math.random() - 0.5) * 2.5, z.color, 10, 1);
        for (const e of this.enemies) if (!e.dead && Math.hypot(e.x - z.x, e.z - z.z) < z.r + e.r) this.hit(e, 1, e.x - z.x, e.z - z.z, 0.2);
      }
      if (z.life <= 0) this.scene.remove(z.mesh);
    }
    this.zones = this.zones.filter((z) => z.life > 0);
    // Gradient Wells: pull, then collapse
    for (const w of this.wells) {
      w.life -= dt;
      w.g.rotation.y += dt * 2.5;
      w.disc.material.opacity = 0.14 + Math.sin(t * 10) * 0.05 + (1 - w.life / 2) * 0.12;
      const pull = (pos, rad, speed) => {
        const dx = w.x - pos.x;
        const dz = w.z - pos.z;
        const d = Math.hypot(dx, dz);
        if (d < w.r + rad && d > 0.25) {
          const k = Math.min(d - 0.2, speed * dt);
          this.push(pos, (dx / d) * k, (dz / d) * k);
        }
      };
      if (w.owner === 'player') {
        for (const e of this.enemies) {
          if (e.dead || e.untouchable || e.spawnT > 0) continue;
          const pos = { x: e.x, z: e.z };
          pull(pos, e.r, 3.4);
          e.x = pos.x;
          e.z = pos.z;
        }
      } else if (!this.dead) pull(p, PR, 2.1);
      if (Math.random() < dt * 12) this.bursts.emit(w.x + (Math.random() - 0.5) * w.r * 1.6, 0.3, w.z + (Math.random() - 0.5) * w.r * 1.6, w.color, 1, 0.6);
      if (w.life <= 0) {
        // the collapse
        this.ringFx({ x: w.x, z: w.z }, w.r, w.color);
        this.bursts.emit(w.x, 0.6, w.z, w.color, 34, 4.5);
        this.shake = Math.max(this.shake, 0.25);
        if (w.owner === 'player') {
          for (const e of this.enemies) {
            if (e.dead || e.untouchable) continue;
            const dx = e.x - w.x;
            const dz = e.z - w.z;
            const d = Math.hypot(dx, dz) || 1;
            if (d < w.r + e.r) this.hit(e, 3, dx / d, dz / d, 1.2);
          }
        } else if (Math.hypot(p.x - w.x, p.z - w.z) < 2.0) this.hurt(2, w.x, w.z);
        this.scene.remove(w.g);
      }
    }
    this.wells = this.wells.filter((w) => w.life > 0);
    // Coiling Pythons: wind forward, biting as they go
    for (const s of this.serpents) {
      if (s.dist < s.len) {
        s.dist += s.speed * dt;
        const side = Math.sin(s.dist * 1.4) * 0.85;
        const hx = s.ox + s.fx * s.dist - s.fz * side;
        const hz = s.oz + s.fz * s.dist + s.fx * side;
        const last = s.trail[0];
        if (!last || Math.hypot(hx - last.x, hz - last.z) > 0.12) {
          s.trail.unshift({ x: hx, z: hz });
          if (s.trail.length > 60) s.trail.pop();
        }
        if (s.owner === 'player') {
          for (const e of this.enemies) {
            if (e.dead || e.untouchable || s.hit.has(e)) continue;
            if (Math.hypot(e.x - hx, e.z - hz) < e.r + 0.55) {
              s.hit.add(e);
              this.hit(e, 2, s.fx, s.fz, 0.5);
              this.bursts.emit(hx, 0.6, hz, s.color, 10, 2);
            }
          }
        } else if (!s.bit && !this.dead && Math.hypot(p.x - hx, p.z - hz) < PR + 0.5) {
          s.bit = true;
          this.hurt(1, hx, hz);
        }
      } else s.fade += dt;
      s.segs.forEach((m, k) => {
        const q = s.trail[Math.min(s.trail.length - 1, k * 3)];
        if (q) {
          m.visible = true;
          m.position.set(q.x, 0.5 + Math.sin(t * 9 + k * 0.8) * 0.06, q.z);
        }
        m.material.opacity = 0.9 * Math.max(0, 1 - s.fade / 0.4);
      });
      if (s.fade > 0.4) {
        s.segs.forEach((m) => this.scene.remove(m));
        s.done = true;
      }
    }
    this.serpents = this.serpents.filter((s) => !s.done);
    // the familiar hovers by your shoulder and fires at the nearest enemy
    if (this.familiar) {
      const fm = this.familiar;
      fm.life -= dt;
      const tx = p.x + Math.cos(t * 2) * 0.9;
      const tz = p.z + Math.sin(t * 2) * 0.9;
      fm.obj.position.x += (tx - fm.obj.position.x) * Math.min(1, dt * 6);
      fm.obj.position.z += (tz - fm.obj.position.z) * Math.min(1, dt * 6);
      fm.obj.position.y = 1.8 + Math.sin(t * 5) * 0.12;
      fm.shot -= dt;
      if (fm.shot <= 0) {
        let best = null;
        let bd = 8;
        for (const e of this.enemies) {
          if (e.dead || e.untouchable) continue;
          const d = Math.hypot(e.x - fm.obj.position.x, e.z - fm.obj.position.z);
          if (d < bd) {
            bd = d;
            best = e;
          }
        }
        if (best) {
          const dir = new THREE.Vector3(best.x - fm.obj.position.x, 0, best.z - fm.obj.position.z).normalize();
          this.fire(fm.obj.position, dir, { kind: 'bolt', dmg: fm.dmg || 1, speed: 12, range: 9, color: fm.color || 0xc8b0ff, homing: true }, 'player');
          fm.shot = 0.7;
        } else fm.shot = 0.2;
      }
      if (fm.life <= 0) {
        this.bursts.emit(fm.obj.position.x, 1.8, fm.obj.position.z, fm.color || 0xc8b0ff, 16, 2);
        this.scene.remove(fm.obj);
        this.familiar = null;
      }
    }
    this.parryT = Math.max(0, this.parryT - dt);
    // follow-up strikes
    for (const l of this.later) if ((l.t -= dt) <= 0 && !this.dead) this.strike(l.a, l.quiet);
    this.later = this.later.filter((l) => l.t > 0);
    // passive healing from accessories
    if (this.s.regen && !this.dead && this.hp < this.s.maxHp) {
      this.regenT += dt;
      if (this.regenT >= this.s.regen) {
        this.regenT = 0;
        this.heal(1);
        this.bursts.emit(p.x, 1.2, p.z, 0x8fe3b0, 10, 1.5);
      }
    } else this.regenT = 0;

    if (this.dashT > 0) {
      this.dashT -= dt;
      const sp = this.s.dashDist / 0.17;
      this.push(p, this.dashDir.x * sp * dt, this.dashDir.z * sp * dt);
      if (Math.random() < 0.6) this.bursts.emit(p.x, 0.5, p.z, 0xc8d8ff, 2, 0.6);
    }
    // blink while invulnerable after a hit
    this.player.obj.visible = this.dead || this.invuln <= 0 || this.dashT > 0 || this.sealT > 0 || Math.floor(t * 18) % 2 === 0;

    // enemies
    for (const e of this.enemies) {
      if (e.dead) continue;
      e.t += dt;
      if (e.spawnT > 0) {
        e.spawnT -= dt;
        e.obj.position.y = -0.9 * Math.max(0, e.spawnT / 0.6);
        continue;
      }
      e.obj.position.y = 0;
      const dx = p.x - e.x;
      const dz = p.z - e.z;
      const d = Math.hypot(dx, dz) || 1;
      if (e.stun > 0) e.stun -= dt; // stunned: frozen in place
      else e.think(e, { dt, t, d, nx: dx / d, nz: dz / d, combat: this, player: p });
      // knockback decays
      if (e.kx || e.kz) {
        const pos = { x: e.x, z: e.z };
        this.push(pos, e.kx, e.kz);
        e.x = pos.x;
        e.z = pos.z;
        e.kx *= 0.5;
        e.kz *= 0.5;
        if (Math.abs(e.kx) + Math.abs(e.kz) < 0.01) e.kx = e.kz = 0;
      }
      // touching the wanderer hurts
      if (e.contact && !e.untouchable && !this.dead && Math.hypot(p.x - e.x, p.z - e.z) < e.r + PR) this.hurt(e.contact, e.x, e.z);
      // flash white when hit
      if (e.flash > 0) e.flash -= dt;
      for (const m of e.mats) {
        if (e.baseEm) m.emissive.copy(e.flash > 0 ? WHITE : e.baseEm); // ghosts keep a faint glow
        else m.emissive.setScalar(e.flash > 0 ? 0.9 : 0);
      }
      e.obj.position.x = e.x;
      e.obj.position.z = e.z;
      if (e.hitT > 0) e.hitT = Math.max(0, e.hitT - dt);
      e.animate?.(e, t, dt);
    }
    // keep enemies from stacking on one another
    for (let i = 0; i < this.enemies.length; i++)
      for (let j = i + 1; j < this.enemies.length; j++) {
        const a = this.enemies[i];
        const b = this.enemies[j];
        if (a.dead || b.dead) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        const min = a.r + b.r;
        if (d > 0 && d < min) {
          const k = (min - d) / 2;
          a.x -= (dx / d) * k;
          a.z -= (dz / d) * k;
          b.x += (dx / d) * k;
          b.z += (dz / d) * k;
        }
      }
    this.enemies = this.enemies.filter((e) => !e.dead);

    // projectiles
    for (const s of this.shots) {
      s.life -= dt;
      if (s.homing && s.owner !== 'player') {
        // an enemy's seeking shot curls towards the wanderer
        const dx = p.x - s.mesh.position.x;
        const dz = p.z - s.mesh.position.z;
        const l = Math.hypot(dx, dz) || 1;
        const k = Math.min(1, dt * 2.2);
        s.vx += ((dx / l) * s.speed - s.vx) * k;
        s.vz += ((dz / l) * s.speed - s.vz) * k;
      } else if (s.homing && this.enemies.length) {
        let best = null;
        let bd = Infinity;
        for (const e of this.enemies) {
          const dd = Math.hypot(e.x - s.mesh.position.x, e.z - s.mesh.position.z);
          if (dd < bd) {
            bd = dd;
            best = e;
          }
        }
        if (best && (bd < 7 || s.seeker)) {
          const tx = (best.x - s.mesh.position.x) / bd;
          const tz = (best.z - s.mesh.position.z) / bd;
          const k = Math.min(1, dt * (s.seeker ? 14 : 5));
          s.vx += (tx * s.speed - s.vx) * k;
          s.vz += (tz * s.speed - s.vz) * k;
        }
      }
      if (s.boomerang) {
        s.out -= dt;
        if (s.out <= 0) {
          // fly back to the wanderer, and hit things again on the way
          if (!s.back) {
            s.back = true;
            s.hitSet.clear();
          }
          const dx = p.x - s.mesh.position.x;
          const dz = p.z - s.mesh.position.z;
          const l = Math.hypot(dx, dz) || 1;
          s.vx = (dx / l) * s.speed;
          s.vz = (dz / l) * s.speed;
          if (l < 0.6) s.life = 0;
        }
      }
      if (s.spin) s.mesh.rotation.y += dt * 18;
      if (s.face) s.mesh.rotation.y = Math.atan2(s.vx, s.vz);
      if (s.grows) s.mesh.scale.setScalar(Math.min(1.35, s.mesh.scale.x + dt * 0.6)); // the wind spreads as it flies
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.z += s.vz * dt;
      const x = s.mesh.position.x;
      const z = s.mesh.position.z;
      if (!this.area.walkable(x, z) && !this.area.shotPasses?.(x, z)) {
        if (s.boomerang && !s.back) s.out = 0; // a chakram bounces back off walls
        else if (!s.boomerang) s.life = 0;
      }
      if (s.owner === 'player') {
        for (const e of this.enemies) {
          if (e.dead || e.untouchable || s.hitSet.has(e) || e.spawnT > 0) continue;
          if (Math.hypot(e.x - x, e.z - z) < e.r + s.hitR) {
            s.hitSet.add(e);
            const l = Math.hypot(s.vx, s.vz) || 1;
            this.hit(e, s.dmg, s.vx / l, s.vz / l, 0.45);
            if (s.pierce-- <= 0) {
              s.life = 0;
              break;
            }
          }
        }
      } else if (!this.dead && Math.hypot(p.x - x, p.z - z) < PR + Math.max(0.22, s.hitR)) {
        this.hurt(s.dmg, x - s.vx, z - s.vz);
        s.life = 0;
      }
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        this.bursts.emit(x, s.mesh.position.y, z, s.mesh.material.color.getHex(), 5, 1.5);
        // the staff's bolt bursts where it lands: on an enemy, a wall, or at the end of its flight
        if (s.splash && s.owner === 'player') this.splash(x, z, s);
      }
    }
    this.shots = this.shots.filter((s) => s.life > 0);

    // effects
    for (const f of this.fx) {
      f.life -= dt;
      const k = Math.max(0, f.life / f.max);
      if (f.telegraph) f.mesh.material.opacity = 0.18 + (1 - k) * 0.4;
      else f.mesh.material.opacity = k * 0.6;
      if (f.grow) f.mesh.scale.setScalar(1 + (1 - k) * 0.4);
      if (f.thrust) {
        f.mesh.scale.z = Math.min(1, 0.25 + (1 - k) * 4); // shoots out to full length almost at once
        for (const c of f.mesh.children) c.material.opacity = k * 0.8;
      }
      if (f.life <= 0) this.scene.remove(f.mesh);
    }
    this.fx = this.fx.filter((f) => f.life > 0);
    for (const n of this.numbers) {
      n.life -= dt;
      n.s.position.y += dt * 1.6;
      n.s.material.opacity = Math.min(1, n.life / 0.4);
      if (n.life <= 0) this.scene.remove(n.s);
    }
    this.numbers = this.numbers.filter((n) => n.life > 0);
    this.bursts.update(dt);
  }
}

// A slim arrow pointing along +z: shaft, head and fletching.
let _arrow;
function arrowGeo() {
  if (_arrow) return _arrow;
  const shaft = new THREE.CylinderGeometry(0.025, 0.025, 0.7, 5).rotateX(Math.PI / 2);
  const head = new THREE.ConeGeometry(0.07, 0.18, 5).rotateX(Math.PI / 2).translate(0, 0, 0.44);
  const fin = new THREE.BoxGeometry(0.16, 0.02, 0.14).translate(0, 0, -0.3);
  const merged = [shaft, head, fin].map((g) => g.toNonIndexed());
  const pos = merged.flatMap((g) => Array.from(g.attributes.position.array));
  _arrow = new THREE.BufferGeometry();
  _arrow.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  _arrow.computeVertexNormals();
  return _arrow;
}

// A flat four-pointed throwing star.
let _star;
// the War Fan's wind slash: a flat crescent bowed towards +z (its direction of flight)
function crescentGeo(r = 0.62) {
  return new THREE.RingGeometry(r * 0.72, r, 18, 1, -Math.PI / 2 - Math.PI * 0.42, Math.PI * 0.84).rotateX(-Math.PI / 2);
}
function starGeo() {
  if (_star) return _star;
  const sh = new THREE.Shape();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? 0.07 : 0.24;
    const a = (i / 8) * Math.PI * 2;
    i ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(r, 0);
  }
  return (_star = new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2));
}

// Little bursts of glowing particles for hits, deaths and dashes.
class Bursts {
  constructor(scene, n = 400) {
    this.scene = scene;
    this.n = n;
    this.pos = new Float32Array(n * 3).fill(-999);
    this.col = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.i = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(
      g,
      new THREE.PointsMaterial({ map: dot(), size: 0.16, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    );
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.c = new THREE.Color();
  }
  emit(x, y, z, color, count, speed) {
    this.c.set(color);
    for (let k = 0; k < count; k++) {
      const i = this.i;
      this.i = (this.i + 1) % this.n;
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.8);
      this.pos.set([x, y, z], i * 3);
      this.vel.set([Math.cos(a) * s, 1 + Math.random() * speed, Math.sin(a) * s], i * 3);
      this.col.set([this.c.r, this.c.g, this.c.b], i * 3);
      this.life[i] = 0.35 + Math.random() * 0.3;
    }
  }
  update(dt) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.pos[i * 3 + 1] = -999;
        continue;
      }
      this.vel[i * 3 + 1] -= 6 * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
  dispose() {
    this.scene.remove(this.points);
  }
}
