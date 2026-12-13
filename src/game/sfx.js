// Combat sound effects, synthesised with Web Audio (no files to load).
// Weapon swings by style, hits on enemies (crits ring), enemy deaths, the wanderer's
// grunt when hurt and his groan on death, dash, parry, ward and spell sounds.
// Level follows the "Sound effects" slider (state.settings.sfx).
import { state } from './state.js';

let ctx = null;
let out = null;
let noiseBuf = null;
const last = {}; // name -> time, so a burst of identical sounds doesn't stack up

const volume = () => {
  const v = Number(state.settings.sfx);
  if (state.settings.muted) return 0;
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.6;
};

function init() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  // a gentle compressor keeps piled-up hits from clipping
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  out = ctx.createGain();
  out.gain.value = volume();
  out.connect(comp).connect(ctx.destination);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

// browsers keep audio locked until the first click or key press
function unlock() {
  init()?.resume?.();
}
addEventListener('pointerdown', unlock);
addEventListener('keydown', unlock);

export function setSfxVolume() {
  if (out) out.gain.value = volume();
}

const rnd = (a, b) => a + Math.random() * (b - a);

function env(g, t, peak, attack, decay) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
}

// filtered noise: whooshes, cracks, breath
function noise(t, { dur, peak, attack = 0.005, type = 'bandpass', f0, f1 = f0, q = 1, dest = out }) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  s.playbackRate.value = rnd(0.9, 1.1);
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + attack + dur);
  const g = ctx.createGain();
  env(g, t, peak, attack, dur);
  s.connect(f).connect(g).connect(dest);
  s.start(t, Math.random() * 0.5);
  s.stop(t + attack + dur + 0.05);
}

// a pitched tone sweeping f0 -> f1
function tone(t, { dur, peak, attack = 0.003, type = 'sine', f0, f1 = f0, dest = out }) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + attack + dur);
  const g = ctx.createGain();
  env(g, t, peak, attack, dur);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + attack + dur + 0.05);
}

// a voice: a buzzing source through vowel formants (the wanderer's grunts)
function voice(t, { dur, peak, f0, f1, formants, breath = 0.15 }) {
  const bus = ctx.createGain();
  env(bus, t, peak, 0.02, dur);
  bus.connect(out);
  const o = ctx.createOscillator();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(f0, t);
  o.frequency.linearRampToValueAtTime(f0 * 1.08, t + 0.04);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  // a little roughness in the throat
  const lfo = ctx.createOscillator();
  lfo.frequency.value = rnd(28, 40);
  const lg = ctx.createGain();
  lg.gain.value = f0 * 0.04;
  lfo.connect(lg).connect(o.frequency);
  for (const [freq, q, gain] of formants) {
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = gain;
    o.connect(f).connect(g).connect(bus);
  }
  o.start(t);
  lfo.start(t);
  o.stop(t + dur + 0.1);
  lfo.stop(t + dur + 0.1);
  noise(t, { dur: dur * 0.8, peak: peak * breath, f0: 1400, f1: 900, q: 0.8 });
}

function play(name, gap, fn) {
  if (!init() || ctx.state !== 'running' || volume() <= 0) return;
  const now = ctx.currentTime;
  if (gap && now - (last[name] ?? -1) < gap) return;
  last[name] = now;
  fn(now);
}

// ---------- the wanderer's weapons ----------
export function swing(style = 'stab') {
  play('swing', 0.03, (t) => {
    switch (style) {
      case 'cleave': // greatsword: a heavy, low whoosh
        noise(t, { dur: 0.32, peak: 0.55, attack: 0.06, f0: 300, f1: 1200, q: 1.4 });
        noise(t + 0.05, { dur: 0.22, peak: 0.25, attack: 0.04, f0: 2200, f1: 700, q: 2 });
        break;
      case 'slam': // maul: wind-up, then the ground thump comes from slam()
        noise(t, { dur: 0.28, peak: 0.45, attack: 0.08, f0: 250, f1: 900, q: 1.2 });
        break;
      case 'shoot': // longbow: a string twang
        tone(t, { dur: 0.22, peak: 0.35, type: 'triangle', f0: rnd(190, 210), f1: 140 });
        tone(t, { dur: 0.1, peak: 0.15, type: 'sawtooth', f0: 420, f1: 300 });
        noise(t, { dur: 0.12, peak: 0.3, f0: 3000, f1: 1500, q: 2 });
        break;
      case 'gun': // the revolver: a sharp crack and a deep boom
        noise(t, { dur: 0.09, peak: 0.9, attack: 0.001, type: 'highpass', f0: 2500, f1: 1200, q: 0.7 });
        noise(t, { dur: 0.35, peak: 0.7, attack: 0.002, type: 'lowpass', f0: 2200, f1: 150, q: 0.8 });
        tone(t, { dur: 0.3, peak: 0.8, f0: 160, f1: 40 });
        break;
      case 'throw': // chakram, shuriken, kunai: a quick high zip
        noise(t, { dur: 0.13, peak: 0.4, attack: 0.01, f0: 2000, f1: 5000, q: 3 });
        break;
      case 'cast':
      case 'read': // staff, tome: a soft magical shimmer
        for (let k = 0; k < 3; k++) tone(t + k * 0.03, { dur: 0.25, peak: 0.12, f0: [660, 990, 1320][k] * rnd(0.98, 1.02), f1: [880, 1320, 1760][k] });
        noise(t, { dur: 0.2, peak: 0.12, f0: 5000, f1: 3000, q: 4 });
        break;
      case 'twin':
      case 'slash':
      case 'stab':
      default: // swords and daggers: a crisp whoosh
        noise(t, { dur: 0.16, peak: 0.45, attack: 0.02, f0: rnd(700, 900), f1: rnd(2600, 3400), q: 1.8 });
    }
  });
}

export function slam() {
  play('slam', 0.05, (t) => {
    tone(t, { dur: 0.45, peak: 0.9, f0: 120, f1: 35 });
    noise(t, { dur: 0.35, peak: 0.5, type: 'lowpass', f0: 1800, f1: 200, q: 0.7 });
  });
}

// ---------- enemies ----------
export function enemyHit(crit = false) {
  play('hit', 0.035, (t) => {
    tone(t, { dur: 0.14, peak: 0.6, f0: rnd(150, 180), f1: 55 }); // body thump
    noise(t, { dur: 0.07, peak: 0.5, attack: 0.002, type: 'highpass', f0: 1800, f1: 900, q: 0.7 }); // the crack of the blow
    if (crit) {
      // a bright metallic ring on a critical
      for (const f of [1870, 2510, 3340]) tone(t, { dur: 0.35, peak: 0.12, f0: f * rnd(0.98, 1.02), f1: f * 0.97 });
      tone(t, { dur: 0.2, peak: 0.5, f0: 90, f1: 40 });
    }
  });
}

export function enemyDeath() {
  play('kill', 0.06, (t) => {
    tone(t, { dur: 0.4, peak: 0.6, type: 'triangle', f0: 220, f1: 50 });
    noise(t, { dur: 0.5, peak: 0.4, f0: 1600, f1: 150, q: 1 });
  });
}

export function enemyShot() {
  play('eshot', 0.08, (t) => {
    tone(t, { dur: 0.12, peak: 0.12, type: 'square', f0: 520, f1: 260 });
  });
}

// ---------- the wanderer ----------
// "uh!" with a little variation each time, so repeated hits don't sound canned
export function playerHurt() {
  play('hurt', 0.15, (t) => {
    const p = rnd(0.92, 1.1);
    voice(t, { dur: 0.24, peak: 0.55, f0: 135 * p, f1: 95 * p, formants: [[620, 6, 1.6], [1100, 8, 0.9], [2500, 10, 0.4]] });
    noise(t, { dur: 0.08, peak: 0.35, type: 'lowpass', f0: 900, f1: 200, q: 0.7 }); // armour knock
    tone(t, { dur: 0.15, peak: 0.12, f0: 1150, f1: 1100 });
  });
}

export function playerDeath() {
  play('death', 0.5, (t) => {
    voice(t, { dur: 0.9, peak: 0.6, f0: 125, f1: 60, formants: [[550, 5, 1.6], [900, 7, 0.9], [2400, 10, 0.3]], breath: 0.25 });
    noise(t + 0.55, { dur: 0.4, peak: 0.45, type: 'lowpass', f0: 1200, f1: 120, q: 0.6 }); // falls in his armour
    tone(t + 0.55, { dur: 0.35, peak: 0.5, f0: 100, f1: 40 });
  });
}

// a quick burst of speed: a rushing whoosh, the cloak snapping and a light rattle of armour
export function dash() {
  play('dash', 0.05, (t) => {
    noise(t, { dur: 0.26, peak: 0.6, attack: 0.015, f0: 400, f1: 2600, q: 1.2 }); // rush of air
    noise(t + 0.02, { dur: 0.18, peak: 0.3, attack: 0.01, f0: 3500, f1: 1200, q: 2.5 }); // cloak snap
    tone(t, { dur: 0.12, peak: 0.25, f0: 140, f1: 70 }); // push off the ground
    for (let k = 0; k < 3; k++) tone(t + 0.03 + k * 0.035, { dur: 0.06, peak: 0.05, f0: rnd(2200, 3200), f1: rnd(2000, 3000) }); // armour rattle
  });
}

export function parry() {
  play('parry', 0.05, (t) => {
    for (const f of [1320, 1980, 2970, 4150]) tone(t, { dur: 0.6, peak: 0.15, f0: f, f1: f * 0.99 });
    noise(t, { dur: 0.05, peak: 0.5, type: 'highpass', f0: 3000, f1: 2000, q: 0.7 });
  });
}

export function ward() {
  play('ward', 0.05, (t) => {
    tone(t, { dur: 0.45, peak: 0.25, f0: 880, f1: 860 });
    tone(t, { dur: 0.45, peak: 0.15, f0: 1320, f1: 1300 });
  });
}

export function spell() {
  play('spell', 0.1, (t) => {
    for (let k = 0; k < 4; k++) tone(t + k * 0.05, { dur: 0.4, peak: 0.12, f0: [440, 554, 659, 880][k], f1: [660, 830, 990, 1320][k] });
    noise(t, { dur: 0.45, peak: 0.18, attack: 0.08, f0: 800, f1: 4000, q: 2 });
  });
}

export function heal() {
  play('heal', 0.2, (t) => {
    tone(t, { dur: 0.3, peak: 0.15, f0: 660, f1: 660 });
    tone(t + 0.08, { dur: 0.35, peak: 0.15, f0: 990, f1: 990 });
  });
}
