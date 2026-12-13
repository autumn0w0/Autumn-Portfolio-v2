// Run builds: every road challenge rewards one item from that part of the portfolio,
// and each item changes how the wanderer fights. Picks are saved in state.build.
import { skills, experience } from '../content.js';
import { givesReward } from '../world/hall.js';
import { state, save } from './state.js';

// Weapons from the Forge: one per skill, keyed by the skill's gear type.
// Every Forge reward is a weapon: `attack` replaces the dagger's stab.
export const GEAR = {
  Longsword: {
    effect: 'A balanced blade. Quick, wide swings.',
    attack: { kind: 'melee', style: 'slash', dmg: 2, range: 2.0, arc: 120, cd: 0.36, color: 0x9fd4ff },
  },
  Greatsword: {
    effect: 'Slow, sweeping cleaves that hit everything in front of you.',
    attack: { kind: 'melee', style: 'cleave', windup: 0.25, dmg: 4, range: 2.6, arc: 170, cd: 0.78, color: 0xe8c07a },
  },
  Catalyst: {
    effect: 'Fires bolts of light that burst on impact, hurting everything nearby.',
    attack: { kind: 'bolt', style: 'cast', windup: 0.07, dmg: 2, speed: 15, range: 11, cd: 0.5, splash: { r: 1.9, dmg: 1.5 }, color: 0xb08cff },
  },
  Bow: {
    effect: 'Long-range arrows that pierce through every enemy in a line.',
    attack: { kind: 'bolt', style: 'shoot', windup: 0.18, dmg: 2.5, speed: 22, range: 16, cd: 0.55, pierce: 99, shape: 'arrow', color: 0x8fe3b0 },
  },
  'Great Hammer': {
    effect: 'Slams the ground, hitting everything around you.',
    attack: { kind: 'slam', style: 'slam', windup: 0.3, dmg: 3, range: 2.7, cd: 0.95, color: 0xf0b45a },
  },
  Chakram: {
    effect: 'A blade ring that flies out and comes back, cutting through everything both ways.',
    attack: { kind: 'chakram', style: 'throw', windup: 0.1, dmg: 1.5, speed: 13, range: 9, cd: 0.7, color: 0xf0b45a },
  },
  'Twin Daggers': {
    effect: 'Two lightning-fast stabs with every strike.',
    attack: { kind: 'melee', style: 'twin', dmg: 1.5, range: 1.8, arc: 110, cd: 0.32, hits: 2, gap: 0.09, color: 0x9fe8ff },
  },
  Tome: {
    effect: 'Each attack releases two seeking orbs.',
    attack: { kind: 'orbs', style: 'read', windup: 0.12, dmg: 1.5, speed: 9, range: 10, cd: 0.6, count: 2, color: 0xe9dcb8 },
  },
  Shuriken: {
    effect: 'Throws a fan of three spinning stars.',
    attack: { kind: 'bolt', style: 'throw', windup: 0.09, dmg: 1.5, speed: 17, range: 10, cd: 0.5, count: 3, spread: 0.28, shape: 'star', color: 0xa8f0ff },
  },
  'War Fan': {
    effect: 'Throws a crescent of wind that cuts through every enemy in its path.',
    attack: { kind: 'bolt', style: 'slash', windup: 0.06, dmg: 2, speed: 12, range: 8.5, cd: 0.5, pierce: 99, shape: 'crescent', hitR: 0.75, color: 0xff8a6a },
  },
  Spear: {
    effect: 'A piercing thrust: a long lance of light that hits every enemy in a straight line.',
    attack: { kind: 'pierce', style: 'stab', windup: 0.06, dmg: 2.5, range: 4.8, width: 0.9, cd: 0.5, color: 0xff8fc8 },
  },
  Kunai: {
    effect: 'A rapid burst of three kunai in a straight line.',
    attack: { kind: 'bolt', style: 'throw', windup: 0.08, dmg: 1.2, speed: 20, range: 12, cd: 0.55, hits: 3, gap: 0.08, color: 0xffd38a },
  },
};

// Autumn's gun: offered at the fire once Sir Wade and Monsieur LeBeau have run out of things to say.
// Homing bullets that put anything down in one shot. Akhilesh knows about it (he made it): carry it
// into the last fight and he uses it on you first, then sends you back to the start.
export const GUN = {
  name: 'The Developer’s Revolver',
  effect: 'Fires bullets that hunt down the nearest enemy. One shot puts anything down.',
  attack: { kind: 'bolt', style: 'gun', windup: 0.05, dmg: 9999, speed: 24, range: 22, cd: 0.6, homing: true, seeker: true, color: 0xffd257 },
};
export const hasGun = () => !!getBuild().gun;

// Relics from the Dungeons: one per project, an active ability on Q with a cooldown.
export const RELICS = {
  rala: { name: "Duelist's Mirror", type: 'Mirror', color: 0x9fd4ff, cd: 6, effect: 'Q raises a parry for a moment: the next hit is blocked, and a shockwave stuns everything near you.' },
  pulseboard: { name: 'Pulse Lantern', type: 'Lantern', color: 0xffc070, cd: 8, effect: 'Q sends out a pulse that knocks enemies back, hurts them and stuns them for a moment.' },
  pneumonia: { name: "Healer's Vial", type: 'Vial', color: 0x8fe3b0, cd: 20, effect: 'Q heals two hearts. It takes a while to refill.' },
  botsmith: { name: 'Golem Seed', type: 'Golem', color: 0xd8a060, cd: 16, effect: 'Q builds a little stone golem that hovers beside you and hurls rocks at the nearest enemy for eight seconds.' },
  warden: { name: "Warden's Seal", type: 'Seal', color: 0xffd46a, cd: 14, effect: 'Q seals you in golden light: nothing can hurt you for two and a half seconds.' },
  deepfake: { name: 'Tuning Fork of Truth', type: 'Fork', color: 0x7fe8e0, cd: 10, effect: 'Q rings a true note: every enemy shot nearby shatters, and every enemy close by is stunned for two seconds.' },
  kravings: { name: 'Ember Spice', type: 'Spice', color: 0xff8a4a, cd: 15, effect: 'Q stirs up a craving: for six seconds you attack 60% faster.' },
  // Threadline holds no relic on purpose: it is still being built.
};
// Spells from the Academy: one per degree, certification or paper, a second attack on F.
// `from` says where in the Academy it rests: tome:<i>, cert:<i> or research.
export const SPELLS = {
  ward: { from: 'tome:2', name: "Scholar's Ward", type: 'Ward', color: 0xf0d890, cd: 12, effect: 'F raises a shimmering ward that blocks the next two hits within five seconds.' },
  sparks: { from: 'tome:3', name: 'First Lessons', type: 'Sparks', color: 0xffc070, cd: 6, effect: 'F releases five small sparks that seek out the nearest enemies.' },
  arc: { from: 'tome:1', name: 'Arc of Insight', type: 'Arc', color: 0x9fd4ff, cd: 5, effect: 'F looses lightning that leaps through up to four enemies.' },
  cloud: { from: 'cert:0', name: 'Cloudburst', type: 'Cloud', color: 0x8fb8ff, cd: 7, effect: 'F drops a storm ahead of you that strikes everything inside it, again and again.' },
  stream: { from: 'cert:1', name: 'Data Stream', type: 'Beam', color: 0x8fe3b0, cd: 5, effect: 'F fires a beam that pierces everything in a line.' },
  snare: { from: 'cert:2', name: 'Query Snare', type: 'Snare', color: 0xf0b45a, cd: 8, effect: 'F throws a cone of runes that roots enemies in place.' },
  well: { from: 'tome:0', name: 'Gradient Well', type: 'Well', color: 0xc8a0ff, cd: 9, effect: 'F opens a well ahead of you that drags enemies into its centre for two seconds, then collapses on them.' },
  leap: { from: 'cert:3', name: 'Region Leap', type: 'Leap', color: 0xffb860, cd: 6, effect: 'F blinks you five paces forward, and the ground cracks where you land, hurting and stunning everything close by.' },
  serpent: { from: 'cert:4', name: 'Coiling Python', type: 'Serpent', color: 0x9fe070, cd: 7, effect: 'F sends a serpent of light winding forward. It bites everything in its path.' },
  familiar: { from: 'research', name: 'Summon Familiar', type: 'Familiar', color: 0xc8b0ff, cd: 18, effect: 'F calls a small chatbot familiar that fights beside you for ten seconds.' },
};
export const spellFrom = (from) => Object.entries(SPELLS).find(([, s]) => s.from === from)?.[0] || null;
export const currentSpell = () => {
  const k = getBuild().spell;
  return SPELLS[k] ? { key: k, ...SPELLS[k] } : null;
};

export const currentRelic = () => {
  const k = getBuild().relic;
  return RELICS[k] ? { key: k, ...RELICS[k] } : null;
};

// Accessories: worn, not wielded. Each gives a passive effect and comes from a job in
// your experience (matched by organisation name). The Hall road offers one per alcove job
// (main-room jobs only: cabins and cubicles); a job with no entry here gets a plain keepsake.
export const ACCESSORIES = [
  { key: 'rizzume', color: 0x8fe3b0, org: 'Rizzume', name: "Scorekeeper's Amulet", type: 'Ring', effect: 'One kill in four heals a heart.', mods: { killHeal: 0.25 } },
  { key: 'katalyse', color: 0x8fb8ff, org: 'Katalyse AI', name: 'Pipeline Plate', type: 'Armor', effect: 'Three extra hearts.', mods: { maxHp: 3 } },
  { key: 'mangarabbit', color: 0x8fe3b0, org: 'Manga Rabbit', name: "Founder's Mantle", type: 'Armor', effect: 'Slowly heals: one heart every 12 seconds.', mods: { regen: 12 } },
  { key: 'iitb', color: 0xb08cff, org: 'IIT Bombay', name: "Scholar's Circlet", type: 'Talisman', effect: 'You attack 35% faster.', mods: { atkSpeed: 1.35 } },
  { key: 'gdsc', color: 0x7fb8ff, org: 'GDG', name: "Storyteller's Quill", type: 'Talisman', effect: 'Your attacks reach 25% farther.', mods: { reach: 1.25 } },
  { key: 'whiteshadows', color: 0xffd257, org: 'White Shadows', name: "Pro's Gauntlets", type: 'Ring', effect: 'One hit in three lands a critical for double damage.', mods: { crit: 0.34 } },
  { key: 'marvel', color: 0xff6a5a, org: 'NetEase', name: "Beta Tester's Charm", type: 'Talisman', effect: 'Once per trial, survive a killing blow with one heart.', mods: { lastStand: true } },
  { key: 'dypcet', color: 0xf0b45a, org: 'DYPCET', name: "Coordinator's Buckler", type: 'Shield', effect: 'You take half damage.', mods: { dmgTaken: 0.5 } },
  { key: 'rise', color: 0x9fe8ff, org: 'RISE Media', name: "Freelancer's Boots", type: 'Boots', effect: 'Dash farther, and twice as often.', mods: { dashCd: 0.5, dashDist: 1.3 } },
  { key: 'birch', color: 0x7fe08a, org: 'Birch Biosciences', name: 'Verdant Amulet', type: 'Ring', effect: 'One kill in four heals a heart.', mods: { killHeal: 0.25 } },
];

// The Ashen Dagger from the stump by the bonfire: the wanderer's attack before any gear.
// Quick, short stabs: one puts a slime down, six a big one. Close to the Longsword against a
// single enemy, with less reach and a narrower arc, so the Forge weapons still feel like upgrades.
const BASE_ATTACK = { kind: 'melee', style: 'stab', dmg: 2, range: 1.8, arc: 100, cd: 0.34, color: 0xcfe0ff };
// armed at all: the dagger, or the gun that replaced it (or a Forge weapon that replaced the gun)
export const hasDagger = () => !!state.items?.dagger || !!state.build?.gun || !!state.build?.weapon;

export const forgeRewards = () =>
  skills.map((s) => ({
    worn: getBuild().weapon === s.key,
    key: s.key,
    title: s.domain,
    sub: s.name,
    type: s.type,
    effect: GEAR[s.type]?.effect || 'A weapon.',
    name: s.name,
  }));

export function getBuild() {
  state.build ||= {};
  return state.build;
}

// What the wanderer holds: the weapon's model type and glow colour, or the starting dagger.
export function loadout() {
  const skill = skills.find((k) => k.key === getBuild().weapon);
  const gear = skill && GEAR[skill.type];
  if (getBuild().gun) return { dagger: hasDagger(), type: 'Gun', color: GUN.attack.color };
  return { dagger: hasDagger(), type: gear ? skill.type : null, color: gear?.attack?.color };
}

// The accessory for one job: its own entry, or a plain keepsake for a job that has none yet.
const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-');
function accessoryFor(job) {
  const own = ACCESSORIES.find((a) => job.org.toLowerCase().includes(a.org.toLowerCase()));
  if (own) return own;
  return { key: `org-${slug(job.org)}`, color: 0xc6a15b, org: job.org, name: `Keepsake of ${job.org}`, type: 'Talisman', effect: 'Two extra hearts.', mods: { maxHp: 2 } };
}
const allAccessories = () => [...ACCESSORIES, ...experience.map(accessoryFor)];
const findAccessory = (key) => allAccessories().find((a) => a.key === key) || null;

// One accessory per job in the Hall's alcoves, newest first (the one you wear is marked).
export function accessoryChoices() {
  const worn = getBuild().accessory;
  const seen = new Set();
  return experience
    .filter(givesReward)
    .map(accessoryFor)
    .filter((a) => !seen.has(a.key) && seen.add(a.key))
    .map((a) => ({ key: a.key, title: a.name, sub: a.org, type: a.type, effect: a.effect, name: a.name, worn: a.key === worn }));
}
export const currentAccessory = () => findAccessory(getBuild().accessory);

export function choose(slot, key) {
  getBuild()[slot] = key;
  if (slot === 'weapon') getBuild().gun = false; // a Forge weapon replaces the gun
  save();
}

// Combined stats for the current build: a weapon (Forge) and an accessory (Hall).
export function stats() {
  const b = getBuild();
  const s = { maxHp: 6, dmgTaken: 1, crit: 0, atkSpeed: 1, dashCd: 0.75, dashDist: 4.2, regen: 0, killHeal: 0, lastStand: false, attack: { ...BASE_ATTACK } };
  const skill = skills.find((k) => k.key === b.weapon);
  const gear = skill && GEAR[skill.type];
  if (gear?.attack) s.attack = { ...gear.attack };
  if (b.gun) s.attack = { ...GUN.attack };
  const acc = findAccessory(b.accessory);
  for (const [k, v] of Object.entries(acc?.mods || {})) {
    if (k === 'maxHp') s.maxHp += v;
    else if (k === 'dmgTaken' || k === 'dashCd' || k === 'dashDist') s[k] *= v;
    else s[k] = v;
  }
  s.attack.cd /= s.atkSpeed;
  if (acc?.mods?.reach) s.attack.range *= acc.mods.reach;
  return s;
}

export function buildSummary() {
  const b = getBuild();
  const out = [];
  const skill = skills.find((k) => k.key === b.weapon);
  if (b.gun) out.push({ slot: 'Weapon', name: GUN.name, from: 'Autumn, by the fire', type: 'Gun' });
  else if (skill) out.push({ slot: 'Weapon', name: skill.name, from: skill.domain, type: skill.type });
  const acc = findAccessory(b.accessory);
  if (acc) out.push({ slot: 'Accessory', name: acc.name, from: acc.org, type: acc.type });
  return out;
}

// ---- trials ----
export const TRIALS = {
  forge: {
    title: 'The Ember Pass',
    goal: 'Defeat the ember spawn',
    slot: 'weapon',
    rewardTitle: 'Choose your weapon',
    rewardKicker: 'The Forge of Creation',
    rewardLore: 'Pick one. It is yours for this journey, and it changes how you fight.',
    claimHint: 'Claim a weapon at the Forge',
    claimToast: 'Your reward waits: examine the pedestals and take one weapon.',
    deathLore: 'The ember spawn close over the pass. The fire at the camp still burns.',
  },
  gate: {
    title: 'The Last Watch',
    goal: 'Defeat the dragon, then Autumn, then Akhilesh',
    slot: null, // no reward to claim: the gate itself
    deathLore: 'The fire takes you at the last door. The fire at the camp still burns.',
  },
  academy: {
    title: 'The Rune Archive',
    goal: 'Step on the runes in the order they light',
    slot: 'spell',
    claimHint: 'Claim a spell in the Academy',
    claimToast: 'Your reward waits: each tome, scroll and paper here holds a spell. Read one and take it.',
    deathLore: 'The ink closes over the runes, and the archive is silent. The fire at the camp still burns.',
  },
  dungeons: {
    title: 'The Trapped Descent',
    goal: 'Reach the door at the bottom of the stair',
    slot: 'relic',
    claimHint: 'Claim a relic in the Dungeons',
    claimToast: 'Your reward waits: every finished chamber holds a relic. Read their projects and take one.',
    deathLore: 'The traps hold you fast. The stair is silent again. The fire at the camp still burns.',
  },
  hall: {
    title: 'The Restless Cloister',
    goal: 'Survive the ghosts until the bell tolls',
    slot: 'accessory',
    rewardTitle: 'Choose an accessory',
    rewardKicker: 'The Hall of Echoes',
    rewardLore: 'Every echo at a desk or in a cabin offers you something from its work. Pick one to wear: it stays with you, whatever you wield.',
    claimHint: 'The echoes in the Hall have gifts for you',
    claimToast: 'Your reward waits: talk to an echo at a desk or in a cabin and accept its gift.',
    deathLore: 'The cold closes in, and the cloister falls silent. The fire at the camp still burns.',
  },
};

export function trialState(id) {
  state.trials ||= {};
  return state.trials[id] || { status: 'open', tries: 0 };
}
export function setTrial(id, patch) {
  state.trials ||= {};
  state.trials[id] = { ...trialState(id), ...patch };
  save();
}
// What a trial's slot holds right now (its name), if anything. A new pick always replaces it:
// one weapon, one accessory, never more.
export function currentReward(id) {
  const slot = TRIALS[id]?.slot;
  const b = getBuild();
  if (slot === 'weapon') return skills.find((k) => k.key === b.weapon)?.name || null;
  if (slot === 'accessory') return currentAccessory()?.name || null;
  if (slot === 'relic') return currentRelic()?.name || null;
  if (slot === 'spell') return currentSpell()?.name || null;
  return null;
}
// Winning a trial earns one claim; you spend it in the location itself, at a Forge pedestal
// or with an echo in the Hall, so you read what you're choosing. One win, one pick.
// with Autumn's gun, no other reward can be claimed: the gun is all you get
export const hasClaim = (id) => !getBuild().gun && !!trialState(id).claim;
export function claimReward(id, key) {
  if (!hasClaim(id)) return false;
  choose(TRIALS[id].slot, key);
  setTrial(id, { claim: false });
  return true;
}
// the accessory a main-room job offers (the conference room and the lounge offer none)
export function accessoryForJob(i) {
  if (!experience[i] || !givesReward(experience[i])) return null;
  const a = accessoryFor(experience[i]);
  return { ...a, worn: getBuild().accessory === a.key };
}
export const trialCleared = (id) => trialState(id).status === 'cleared';
// The Last Watch can't be skipped: only beating it opens the Gate.
export const trialPassed = (id) => !TRIALS[id] || trialCleared(id) || (id !== 'gate' && trialState(id).status === 'skipped');

// ---- the route ----
// The roads open one at a time, clockwise from the Forge: Forge, Hall, Dungeons, Academy, then
// the Gate. A road is open once every road before it is passed (a skipped trial counts), or if
// you have already passed it.
export const ROUTE = ['forge', 'hall', 'dungeons', 'academy', 'gate'];
export function roadOpen(id) {
  const i = ROUTE.indexOf(id);
  if (i < 0 || trialPassed(id)) return true;
  return ROUTE.slice(0, i).every(trialPassed);
}
// the road you have to walk next (null once the Gate is won)
export const nextRoad = () => ROUTE.find((id) => !trialPassed(id)) || null;
// the four roads before the Gate are behind you: Autumn and the Guardian leave the camp
export const fourRoadsDone = () => ROUTE.slice(0, 4).every(trialPassed);

// ---- the final battle ----
// Akhilesh (the last stage at the Gate) fights with everything you did NOT choose: every other weapon,
// spell, relic and accessory. With nothing but the dagger from the fire, he has the whole arsenal (the secret ending).
export function autumnArsenal() {
  const b = getBuild();
  const mine = skills.find((k) => k.key === b.weapon)?.type;
  const weapons = Object.keys(GEAR).filter((t) => t !== mine);
  const spells = Object.keys(SPELLS).filter((k) => k !== b.spell);
  const relics = Object.keys(RELICS).filter((k) => k !== b.relic);
  const worn = currentAccessory()?.key;
  const accessories = experience
    .filter(givesReward)
    .map(accessoryFor)
    .filter((a) => a.key !== worn);
  return { weapons, spells, relics, accessories, unarmed: isUnarmedRun() };
}
// only the dagger: no weapon, spell, relic or accessory taken
export const isUnarmedRun = () => {
  const b = getBuild();
  return !b.weapon && !b.gun && !b.spell && !b.relic && !b.accessory;
};
