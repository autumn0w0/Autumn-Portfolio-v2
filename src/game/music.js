// Background music: one looping track per area, crossfaded on every change.
// Files live in public/music/. Browsers block sound until the first click or key press,
// so nothing plays before that; the first gesture starts whatever should be playing.
import { state } from './state.js';

const base = import.meta.env.BASE_URL || '/';
const FADE = 1.4; // seconds
const MASTER = 0.9; // overall music level, under the slider

// area id (or trial area id) -> track
const AREA_TRACKS = {
  camp: 'camp',
  forge: 'forge',
  hall: 'hall',
  dungeons: 'dungeons',
  academy: 'academy',
  gate: 'camp',
  'trial-forge': 'trial-battle',
  'trial-hall': 'trial-battle',
  'trial-dungeons': 'trial-descent',
  'trial-academy': 'academy',
  'trial-gate': 'boss-dragon',
};

const players = {}; // track -> HTMLAudioElement
let current = null; // track that should be playing
let unlocked = false;
const fading = new Map(); // audio -> { from, to, t, done }

const volume = () => {
  const v = Number(state.settings.music);
  if (state.settings.muted) return 0;
  return (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5) * MASTER;
};

function audio(track) {
  if (!players[track]) {
    const a = new Audio(`${base}music/${track}.mp3`);
    a.loop = true;
    a.preload = 'auto';
    a.volume = 0;
    players[track] = a;
  }
  return players[track];
}

function fadeTo(a, to, done) {
  fading.set(a, { from: a.volume, to, t: 0, done });
}

let last = performance.now();
function step(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  for (const [a, f] of fading) {
    f.t = Math.min(1, f.t + dt / FADE);
    a.volume = Math.max(0, Math.min(1, f.from + (f.to - f.from) * f.t));
    if (f.t >= 1) {
      fading.delete(a);
      f.done?.();
    }
  }
  requestAnimationFrame(step);
}
requestAnimationFrame(step);

function start(track) {
  if (!unlocked || !track) return;
  const a = audio(track);
  if (a.paused) a.play().catch(() => {});
  fadeTo(a, volume());
}

// switch to a track (crossfade); null fades everything out
export function playTrack(track) {
  if (track === current) return;
  const old = current && players[current];
  current = track || null;
  if (old) fadeTo(old, 0, () => old !== players[current] && old.pause());
  start(current);
}

export const musicForArea = (id) => playTrack(AREA_TRACKS[id] ?? null);

// settings slider
export function setMusicVolume() {
  const a = current && players[current];
  if (a) {
    fading.delete(a);
    a.volume = volume();
    if (a.paused && volume() > 0) start(current);
  }
}

// the first gesture unlocks sound
function unlock() {
  if (unlocked) return;
  unlocked = true;
  removeEventListener('pointerdown', unlock);
  removeEventListener('keydown', unlock);
  start(current);
}
addEventListener('pointerdown', unlock);
addEventListener('keydown', unlock);

// quiet while the tab is hidden
document.addEventListener('visibilitychange', () => {
  const a = current && players[current];
  if (!a || !unlocked) return;
  if (document.hidden) a.pause();
  else a.play().catch(() => {});
});

export const MUSIC_CREDITS = [
  ['Lament for a Warrior’s Soul', 'RandomMind', 'CC0'],
  ['Storm Incoming', 'North Fantasy Music', 'CC-BY 4.0'],
  ['Dark Forest Theme', 'The Cynic Project / cynicmusic.com', 'CC0'],
  ['In Darkness', 'Of Far Different Nature', 'CC-BY 4.0'],
  ['Battlegrounds', 'Doge', 'CC0'],
  ['Battle Music', 'Peter Eastman', 'CC-BY 3.0'],
  ['Dark Lands', 'Alexandr Zhelanov', 'CC-BY 4.0'],
  ['Dark souls type boss theme', 'Philémon Weber (Helmet)', 'CC-BY 4.0'],
];
