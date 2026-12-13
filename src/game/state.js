// Progress: discovered locations, quest objectives, achievements, found items.
// Saved to localStorage when it's available; the game works without it.
import { skills, projects } from '../content.js';

const KEY = 'forgotten-kingdom-save-v1';

// PRD 5.5 — quests are guidance, never gates.
export const QUESTS = [
  {
    id: 'flame',
    title: 'The First Flame',
    loc: 'camp',
    objectives: [
      { id: 'discover:camp', text: 'Discover the Ashen Camp' },
      { id: 'learn:about', text: 'Learn about the adventurer' },
    ],
  },
  {
    id: 'knowledge',
    title: 'Knowledge of the Ancients',
    loc: 'academy',
    objectives: [
      { id: 'discover:academy', text: 'Visit the Academy' },
      { id: 'learn:education', text: 'Discover academic history' },
    ],
  },
  {
    id: 'forge',
    title: "The Master's Forge",
    loc: 'forge',
    objectives: [
      { id: 'discover:forge', text: 'Explore the Forge' },
      { id: 'learn:skills', text: 'Discover technical abilities' },
    ],
  },
  {
    id: 'creations',
    title: 'The Lost Creations',
    loc: 'dungeons',
    objectives: [
      { id: 'discover:dungeons', text: 'Enter the Forgotten Dungeons' },
      { id: 'learn:projects', text: 'Discover the projects' },
    ],
  },
  {
    id: 'echoes',
    title: 'Echoes of the Past',
    loc: 'hall',
    objectives: [
      { id: 'discover:hall', text: 'Visit the Hall of Echoes' },
      { id: 'learn:experience', text: 'Discover professional experience' },
    ],
  },
  {
    id: 'gate',
    title: 'Beyond the Eternal Gate',
    loc: 'gate',
    objectives: [{ id: 'discover:gate', text: 'Discover contact information' }],
  },
];

// PRD 5.6
export const ACHIEVEMENTS = [
  { id: 'first-steps', title: 'First Steps', req: 'Start the journey' },
  { id: 'explorer', title: 'The Explorer', req: 'Discover three locations' },
  { id: 'craftsman', title: 'Master Craftsman', req: 'Discover all skill categories' },
  { id: 'crawler', title: 'Dungeon Crawler', req: 'Discover all projects' },
  { id: 'memories', title: 'Keeper of Memories', req: 'Discover experience' },
  { id: 'archivist', title: 'The Archivist', req: 'Discover education' },
  { id: 'final-flame', title: 'The Final Flame', req: 'Visit the Eternal Gate' },
  { id: 'legend', title: 'The Forgotten Legend', req: 'Discover everything' },
  { id: 'autumn', title: 'Akhilesh Falls', req: 'Defeat the dragon, Autumn and Akhilesh at the Eternal Gate' },
  { id: 'ember', title: 'Nothing but the Ember', req: 'Secret: defeat Akhilesh with only the dagger from the fire' },
];

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* no storage */
  }
  return null;
}

const blank = () => ({ done: {}, ach: {}, items: {}, seenSkills: {}, seenProjects: {}, build: {}, trials: {}, settings: { quality: 'auto', motion: true, music: 0.5, sfx: 0.6, muted: false } });

export const state = { ...blank(), ...(load() || {}) };
state.settings = { ...blank().settings, ...(state.settings || {}) };

const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);
function emit(ev) {
  listeners.forEach((fn) => fn(ev));
}

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* fine */
  }
}

export function reset() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* fine */
  }
  Object.assign(state, blank());
  emit({ type: 'reset' });
}

export const isDone = (id) => !!state.done[id];
export const discovered = (loc) => isDone(`discover:${loc}`);

export function complete(id) {
  if (state.done[id]) return false;
  state.done[id] = true;
  emit({ type: 'objective', id });
  for (const q of QUESTS) {
    if (q.objectives.some((o) => o.id === id) && q.objectives.every((o) => state.done[o.id])) emit({ type: 'quest', quest: q });
  }
  checkAchievements();
  save();
  return true;
}

export function unlock(id) {
  if (state.ach[id]) return;
  state.ach[id] = Date.now();
  const a = ACHIEVEMENTS.find((x) => x.id === id);
  emit({ type: 'achievement', achievement: a });
  save();
}

export function giveItem(id) {
  if (state.items[id]) return false;
  state.items[id] = true;
  emit({ type: 'item', id });
  save();
  return true;
}

export function checkAchievements() {
  const locs = ['camp', 'academy', 'forge', 'dungeons', 'hall', 'gate'];
  if (locs.filter(discovered).length >= 3) unlock('explorer');
  if (skills.every((s) => state.seenSkills[s.key])) unlock('craftsman');
  if (projects.every((p) => state.seenProjects[p.key])) unlock('crawler');
  if (isDone('learn:experience')) unlock('memories');
  if (isDone('learn:education')) unlock('archivist');
  if (discovered('gate')) unlock('final-flame');
  if (QUESTS.every((q) => q.objectives.every((o) => state.done[o.id]))) unlock('legend');
}

export const questDone = (q) => q.objectives.every((o) => state.done[o.id]);
export const activeQuest = () => QUESTS.find((q) => !questDone(q));

export function progress() {
  const all = QUESTS.flatMap((q) => q.objectives);
  return all.filter((o) => state.done[o.id]).length / all.length;
}
