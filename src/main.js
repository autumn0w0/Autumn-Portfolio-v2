import * as THREE from 'three';
import './style.css';
import { buildCamp } from './world/camp.js';
import { volley } from './world/campLife.js';
import { buildDungeons } from './world/dungeons.js';
import { buildForge } from './world/forge.js';
import { buildHall } from './world/hall.js';
import { buildAcademy, shortDegree } from './world/academy.js';
import { buildGate } from './world/gate.js';
import { buildTrialForge, buildTrialHall, buildTrialDungeons, buildTrialAcademy, buildTrialGate } from './world/trials.js';
import { Combat } from './game/combat.js';
import { RELICS, TRIALS, trialState, setTrial, trialPassed, stats, hasDagger, loadout, currentAccessory, currentReward, trialCleared, hasClaim, claimReward, accessoryForJob, currentRelic, currentSpell, spellFrom, roadOpen, nextRoad, fourRoadsDone, getBuild, hasGun } from './game/build.js';
import { Player } from './world/player.js';
import { marker } from './world/effects.js';
import { initInput, moveVector, take, push, setEnabled } from './game/input.js';
import { state, onChange, complete, unlock, giveItem, save, reset, progress } from './game/state.js';
import { projects, skills, forgeStations, experience, profile, locations } from './content.js';
import * as ui from './ui/ui.js';
import * as H from './ui/panels.js';
import { drawPortrait } from './ui/portrait.js';
import { musicForArea, playTrack, setMusicVolume } from './game/music.js';
import { setSfxVolume, swing as sfxSwing } from './game/sfx.js';

// ---------------- renderer ----------------
const touch = matchMedia('(pointer: coarse)').matches;
const quality = state.settings.quality === 'auto' ? (touch || innerWidth < 900 ? 'low' : 'high') : state.settings.quality;

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, quality === 'high' ? 2 : 1.25));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.getElementById('game').appendChild(renderer.domElement);

// ---------------- camera: fixed isometric (PRD 2.4) ----------------
const ELEV = THREE.MathUtils.degToRad(40);
const YAW = Math.PI / 4;
const DIST = 50;
const OFFSET = new THREE.Vector3(Math.sin(YAW) * Math.cos(ELEV), Math.sin(ELEV), Math.cos(YAW) * Math.cos(ELEV)).multiplyScalar(DIST);
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 140);

function frame() {
  const a = innerWidth / innerHeight;
  // ~16 units of height on landscape screens, ~13 units of width on portrait phones
  const h = a >= 1 ? 16 : 13 / a;
  camera.left = (-h * a) / 2;
  camera.right = (h * a) / 2;
  camera.top = h / 2;
  camera.bottom = -h / 2;
  camera.updateProjectionMatrix();
}
frame();
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  frame();
});
// limited zoom
renderer.domElement.addEventListener(
  'wheel',
  (e) => {
    camera.zoom = THREE.MathUtils.clamp(camera.zoom * (e.deltaY > 0 ? 0.92 : 1.08), 0.75, 1.35);
    camera.updateProjectionMatrix();
    e.preventDefault();
  },
  { passive: false },
);

// ---------------- areas ----------------
// Each location is its own scene, built the first time it's visited.
const BUILDERS = {
  camp: { build: buildCamp, fog: 0x14151c },
  dungeons: { build: buildDungeons, fog: 0x07070a },
  forge: { build: buildForge, fog: 0x0b0806 },
  hall: { build: buildHall, fog: 0x08090d },
  academy: { build: buildAcademy, fog: 0x0a0908 },
  gate: { build: buildGate, fog: 0x0c0d14 },
  'trial-forge': { build: buildTrialForge, fog: 0x120806 },
  'trial-hall': { build: buildTrialHall, fog: 0x0a0c12 },
  'trial-dungeons': { build: buildTrialDungeons, fog: 0x07070a },
  'trial-academy': { build: buildTrialAcademy, fog: 0x0a0908 },
  'trial-gate': { build: buildTrialGate, fog: 0x0c0608 },
};
const areas = {};
function getArea(id) {
  if (areas[id]) return areas[id];
  const def = BUILDERS[id];
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(def.fog);
  scene.fog = new THREE.Fog(def.fog, DIST - 6, DIST + 42);
  const a = def.build(scene, { quality });
  a.scene = scene;
  a.id = id;
  areas[id] = a;
  return a;
}

const player = new Player(new THREE.Scene());
player.setLoadout(loadout());
player.setAccessory(currentAccessory());
const mark = marker();
const target = new THREE.Vector3();
let area = null;

let combat = null;
// outside the trials you can still swing whatever you carry (no enemies, no hearts)
let practice = null;

function enter(id, at) {
  combat?.dispose();
  combat = null;
  practice?.dispose();
  practice = null;
  area = getArea(id);
  area.scene.add(player.obj);
  area.scene.add(mark);
  player.place(at.x, at.z, at.heading ?? 0);
  target.set(at.x, 0, at.z);
  area.clamp(target);
  // some areas want the camera pulled back (the final battle)
  camera.zoom = area.camZoom || 1;
  camera.updateProjectionMatrix();
  ui.setLocation(area.name);
  musicForArea(id);
  applyMotion();
  player.setLoadout(loadout());
  player.setAccessory(currentAccessory());
  ui.setTimer(null);
  ui.setBoss(null);
  if (area.trial) startTrial();
  else {
    ui.setHearts(null);
    practice = new Combat(area, player);
    for (const t of area.targets || []) practice.addTarget(t);
  }
}

// ---------------- road trials ----------------
function startTrial() {
  const tr = area.trial;
  // a trial you've already won comes back harder
  const hard = trialCleared(tr.id);
  combat = new Combat(area, player, {
    hard,
    onHurt: (hp, max) => ui.setHearts(hp, max),
    onKill: () => tr.killed?.(),
    onDeath: () => trialFailed(),
  });
  ui.setHearts(combat.hp, combat.s.maxHp);
  tr.start(combat, (type, data) => {
    if (type === 'wave') ui.toast(`Wave ${data.n} of ${data.of}`, 1600);
    if (type === 'timer') ui.setTimer(data.left, data.of);
    if (type === 'progress') ui.setProgress(data);
    if (type === 'boss') ui.setBoss(data);
    if (type === 'say') ui.toast(data, 2600);
    if (type === 'banner') {
      ui.banner(data.text, data.sub);
      // the Last Watch changes music with each stage
      if (data.text === 'Autumn') playTrack('boss-autumn');
      if (data.text === 'Akhilesh') playTrack('boss-akhilesh');
    }
    if (type === 'won') trialWon();
    // you brought the gun to the last fight: Akhilesh restarts your whole journey
    if (type === 'cheat') {
      reset();
      location.reload();
    }
    // a conversation in the middle of a fight (Autumn, between the second and third stages):
    // the fight waits while it is open, and goes on when it closes
    if (type === 'talk') ui.openDialogue({ farewell: false, ...data });
  }, { hard });
  const def = TRIALS[tr.id];
  setTimeout(() => ui.banner(def.title, hard ? `${def.goal} · harder this time` : def.goal, hard ? 'hard' : ''), 200);
}

// Winning earns a claim: no pop-up. You walk on into the location and choose there,
// at a Forge pedestal or with an echo in the Hall, reading what you choose.
function trialWon() {
  const id = area.trial.id;
  combat.heal(99);
  ui.setTimer(null);
  if (id === 'gate') return finalWon();
  setTrial(id, { status: 'cleared', claim: true });
  setTimeout(() => ui.banner(id === 'hall' ? 'The bell tolls' : 'Trial complete', hasGun() ? 'You carry the gun: no reward for you' : TRIALS[id].claimHint), 300);
  setTimeout(() => goTo(id, { force: true }), 3200);
}

// The dragon, Autumn and Akhilesh are down: the gate opens on the ending (the secret one with only the dagger).
function finalWon() {
  const ending = area.trial.ending;
  setTrial('gate', { status: 'cleared', ending });
  unlock('autumn');
  if (ending === 'secret') unlock('ember');
  ui.banner('Akhilesh falls', ending === 'secret' ? 'With nothing but the ember from the fire' : 'The Eternal Gate is open');
  setTimeout(() => {
    goTo('gate', { force: true });
    setTimeout(() => {
      area.openGate?.();
      setTimeout(() => ui.rollCredits(() => openFinale(ending)), 2600);
    }, 1200);
  }, 4200);
}

function openFinale(ending = trialState('gate').ending || '') {
  ui.openPanel({
    id: 'finale',
    kicker: ending === 'secret' ? 'Secret ending · Nothing but the Ember' : 'Beyond the Eternal Gate',
    title: 'Thank you for playing',
    cls: 'wide',
    html: H.finaleHTML(Math.round(progress() * 100), ending),
  });
}

// spend a trial's claim on one weapon or accessory (it replaces the old one; nothing stacks)
function claim(id, key) {
  if (!claimReward(id, key)) return;
  player.setLoadout(loadout());
  player.setAccessory(currentAccessory());
  if (practice) {
    practice.s = stats();
    practice.relic = currentRelic();
    practice.spell = currentSpell();
  }
  ui.closeDialogue();
  ui.closeAll();
  player.discover();
  const sub = { forge: 'Weapon claimed. Try it in the training yard.', hall: 'Gift accepted. It stays with you.', dungeons: 'Relic claimed. Press Q to use it.', academy: 'Spell learned. Press F to cast it.' }[id];
  ui.banner(currentReward(id), sub);
}

let deathOpen = false;
function trialFailed() {
  const id = area.trial.id;
  ui.setTimer(null);
  ui.setBoss(null);
  const tries = trialState(id).tries + 1;
  setTrial(id, { tries });
  ui.banner('You died', '', 'death');
  deathOpen = true;
  const show = () =>
    ui.openPanel({
      id: 'death',
      kicker: TRIALS[id].title,
      title: 'Fallen',
      cls: 'narrow',
      html: H.deathHTML(id, tries >= 1 && id !== 'gate'), // the Last Watch can't be skipped
      // a choice must be made; closing the panel brings it back
      onClose: () => deathOpen && setTimeout(() => deathOpen && show(), 50),
    });
  setTimeout(show, 1800);
}

// fade to black, swap areas, fade back in
let busy = false;
let exitCooldown = 0;
function goTo(id, { force = false } = {}) {
  // the roads open in order, clockwise from the Forge: a sealed one turns you back
  if (!force && !roadOpen(id)) return barred(id);
  // a location whose road trial isn't passed yet sends you into the trial first
  if (!force && TRIALS[id] && !trialPassed(id) && !String(area?.id).startsWith('trial-')) {
    // ...but not empty-handed: the dagger by the bonfire comes first
    if (!hasDagger()) return unarmed();
    id = `trial-${id}`;
  }
  if (busy || !BUILDERS[id] || (area?.id === id && !force)) return;
  busy = true;
  ui.closeDialogue();
  ui.closeAll();
  const fade = document.getElementById('fade');
  fade.classList.add('on');
  setTimeout(() => {
    const from = area.id;
    const dest = getArea(id);
    enter(id, dest.arrivals?.[from] || dest.arrivals?.[String(from).replace('trial-', '')] || dest.spawn);
    // render once before fading back so the new area is ready
    renderer.render(area.scene, camera);
    fade.classList.remove('on');
    busy = false;
    exitCooldown = 1;
    arrived(id);
  }, 650);
}

// turned back at a road that isn't open yet
let barredT = 0;
function barred(id) {
  if (busy) return;
  ui.closeAll();
  if (performance.now() - barredT > 2500) {
    const next = locations.find((l) => l.id === nextRoad());
    ui.banner(id === 'gate' ? 'The Guardian bars the way' : 'This road is sealed', next ? `Walk the road to ${next.name.replace(/^The /, 'the ')} (${next.dir}) first.` : '');
    barredT = performance.now();
  }
  exitCooldown = 1;
}

// turned back at a trial road without a weapon
let unarmedT = 0;
function unarmed() {
  if (busy) return;
  ui.closeAll();
  if (performance.now() - unarmedT > 2500) {
    ui.banner('Something waits on this road', 'You’re unarmed. Take the dagger by the bonfire first.');
    unarmedT = performance.now();
  }
  // step back from the road's edge, towards the fire
  const p = player.obj.position;
  const l = Math.hypot(p.x, p.z);
  if (area?.id === 'camp' && l > 4) {
    const back = 2;
    p.x -= (p.x / l) * back;
    p.z -= (p.z / l) * back;
    target.set(p.x, 0, p.z);
  }
  exitCooldown = 1;
}

function arrived(id) {
  if (id.startsWith('trial-')) return;
  // a won trial's reward is waiting here
  if (hasClaim(id)) setTimeout(() => ui.toast(TRIALS[id].claimToast, 6000), 1800);
  // only once you walk back into the camp and see the empty log for yourself
  if (id === 'camp' && fourRoadsDone() && !state.campMissingSeen) {
    state.campMissingSeen = true;
    save();
    setTimeout(
      () =>
        ui.openPanel({
          id: 'missing',
          kicker: 'The Ashen Camp',
          title: 'Some people are missing',
          cls: 'narrow',
          html: `<p class="lore">Some people are missing from the camp.</p>
            <p>The log by the bonfire is empty. The masked one is gone, and his two cats went with him. The Guardian has left the north road, too.</p>
            <p class="muted">The way to the Eternal Gate is open.</p>
            <div class="btn-row"><button class="btn primary" data-act="close">Close</button></div>`,
        }),
      hasClaim(id) ? 3400 : 1600,
    );
  }
  if (id === 'dungeons') lastRoom = 'hall';
  if (id === 'hall') lastRoom = 'main';
  if (complete(`discover:${id}`)) {
    ui.banner(area.name, 'Location discovered');
    player.discover();
  } else ui.banner(area.name);
}

// ---------------- UI and input ----------------
ui.initUI();
initInput();
ui.onBlock((b) => setEnabled(!b));
ui.updateHUD();

onChange((ev) => {
  if (ev.type === 'objective' || ev.type === 'reset') ui.updateHUD();
  if (ev.type === 'quest') setTimeout(() => ui.toast(`Quest complete: ${ev.quest.title}`), 400);
  if (ev.type === 'achievement') ui.achievementToast(ev.achievement);
});

// ---------------- interactions ----------------
let near = null;

function bonfirePanel(tab = 'about') {
  ui.openPanel({
    id: 'bonfire',
    kicker: 'Bonfire',
    title: 'The Ashen Camp',
    cls: 'wide',
    html: () => `
      <nav class="tabs" role="tablist">
        <button role="tab" data-tab="about" class="${tab === 'about' ? 'on' : ''}">The adventurer</button>
        <button role="tab" data-tab="travel" class="${tab === 'travel' ? 'on' : ''}">Travel</button>
      </nav>
      <div class="tab-body">${tab === 'about' ? H.aboutHTML() : H.travelHTML(area.id)}</div>`,
    onRender: (el) =>
      el.querySelectorAll('[data-tab]').forEach((b) =>
        b.addEventListener('click', () => {
          tab = b.dataset.tab;
          ui.refreshPanel();
        }),
      ),
  });
  complete('learn:about');
}

function openProject(key) {
  const i = projects.findIndex((p) => p.key === key);
  const p = projects[i];
  if (!p) return;
  ui.openPanel({ id: 'project', kicker: p.chamber, title: p.title, cls: 'wide', html: H.projectHTML(p) });
  state.seenProjects[key] = true;
  save();
  if (projects.every((x) => state.seenProjects[x.key])) complete('learn:projects');
}

function openSkill(key) {
  const skill = skills.find((s) => s.key === key);
  const st = forgeStations.find((s) => s.skills.includes(key));
  if (!skill || !st) return;
  ui.openPanel({ id: 'skill', kicker: `${st.name} · ${st.theme}`, title: skill.domain, html: H.skillHTML(skill) });
  state.seenSkills[key] = true;
  save();
  if (skills.every((s) => state.seenSkills[s.key])) complete('learn:skills');
}

// A ghost speaks first, in a couple of lines; the full record is one click away.
function talkEcho(i) {
  const e = experience[i];
  if (!e) return;
  const lines = e.echo?.length ? e.echo : e.roles.map((r) => `${r.title}. ${r.bullets[0] || ''}`);
  const gift = accessoryForJob(i);
  const offer = gift && !gift.worn && hasClaim('hall');
  ui.openDialogue({
    name: `Echo of ${e.org}`,
    title: e.roles.map((r) => r.title).join(' · '),
    lines: offer ? [...lines, `You rang the bell. Something of mine is yours if you want it: the ${gift.name}. Read my full record, and it's waiting at the end.`] : lines,
    // the gift is only taken from the full record, so you read the job before you claim it
    options: [{ label: offer ? 'Read full record (reward inside)' : 'Read full record', act: `echo:${i}` }],
  });
  complete('learn:experience');
}

function openEcho(i) {
  const e = experience[i];
  if (!e) return;
  ui.closeDialogue();
  ui.openPanel({
    id: 'echo',
    kicker: 'An echo in the hall',
    title: e.org,
    cls: 'wide',
    html: H.echoHTML(i),
  });
  complete('learn:experience');
}

function openTome(i) {
  const e = profile.education[i];
  if (!e) return;
  ui.closeDialogue();
  ui.openPanel({ id: 'tome', kicker: 'The Academy of Knowledge', title: shortDegree(e.degree), cls: 'wide', html: H.tomeHTML(i) });
  complete('learn:education');
}
function openCert(i) {
  const c = profile.certifications[i];
  if (!c) return;
  ui.closeDialogue();
  ui.openPanel({ id: 'cert', kicker: 'A sealed scroll', title: 'Certification', html: H.certHTML(i) });
  complete('learn:education');
}
function openResearch() {
  ui.closeDialogue();
  ui.openPanel({ id: 'research', kicker: 'The Academy of Knowledge', title: 'Research', cls: 'wide', html: H.researchHTML() });
  complete('learn:education');
}
function openRecords() {
  ui.closeDialogue();
  ui.openPanel({ id: 'records', kicker: 'The Academy of Knowledge', title: 'The Archive', cls: 'wide', html: H.recordsHTML() });
  complete('learn:education');
}

function openResumeShop() {
  ui.closeDialogue();
  ui.openPanel({ id: 'resumes', kicker: 'The Résumé Works', title: 'Pick a résumé', cls: 'wide', html: H.resumeShopHTML() });
}

function openContact() {
  ui.closeDialogue();
  ui.openPanel({ id: 'contact', kicker: 'The Eternal Gate', title: 'Reach Akhilesh', cls: 'wide', html: H.contactHTML() });
}

// Autumn talks like himself: a few words on first meeting, then one thing at a time.
const autumnLines = (() => {
  let first = true;
  let i = 0;
  const more = [
    ['Sir Wade says I give off final boss energy. I’ve asked him to stop saying that.', 'He has not stopped.'],
    ['Snowbell keeps creeping closer to the fire. Every night I move her back. Every night she wins a little more ground.'],
    ['The mask? Long story.', 'The short version: it stays on.'],
    ['Bober Kulba decides who gets to sit at this fire. You’re still standing here, so I suppose you passed.'],
    ['Don’t wait for me to explain the roads. Walk them. That’s the only way this place makes sense.'],
    ['Clear the other four roads and you won’t find me on this log.', 'Someone has to guard the last one.'],
  ];
  return () => {
    if (first) {
      first = false;
      return ['…', 'You found the fire. Most people walk straight past it.', 'Sit if you like. Just not on that end of the log. That’s Bober Kulba’s.'];
    }
    return more[i++ % more.length];
  };
})();

const handlers = {
  bonfire: () => bonfirePanel('about'),
  npc() {
    ui.openDialogue({
      name: 'Autumn',
      title: 'The masked one by the fire',
      lines: trialCleared('gate')
        ? [
            'You beat me at my own gate. Sit down, the fire’s warm.',
            'Bober Kulba has forgiven you. Mostly. Snowbell is still thinking about it.',
          ]
        : autumnLines(),
      // he'll offer the gun any time you ask, until you take it
      options: hasGun() || trialCleared('gate') ? [] : [{ label: 'Ask about his weapon', act: 'gun-ask' }],
    });
  },
  gunOffer() {
    ui.openDialogue({
      name: 'Autumn',
      title: 'The masked one by the fire',
      lines: [
        'You noticed it, then.',
        'Fine. I have this. A very powerful weapon. Don’t ask where it came from.',
        'It fires bullets that hunt down whatever’s nearest. One shot, and anything goes down.',
        'Do you want to use it?',
      ],
      options: [
        { label: 'Take the gun', act: 'gun-yes', choice: true },
        { label: 'Leave it', act: 'gun-no', choice: true },
      ],
    });
  },
  // the folk of the camp: each interactable carries its own lines
  talk: (it) => ui.openDialogue({ options: [], ...it.talk() }),
  resumeshop: () => openResumeShop(),
  snorlax: () => ui.openPanel({ id: 'snorlax', kicker: 'A sleeping companion', title: 'Snorlax', html: H.snorlaxHTML() }),
  note(it) {
    ui.openPanel({ id: 'note', kicker: 'Hidden note', title: 'An untidy note', html: H.noteHTML() });
    if (giveItem('note')) {
      area.scene.remove(it.mesh);
      area.scene.remove(it.glint);
      area.interactables.splice(area.interactables.indexOf(it), 1);
    }
  },
  dagger(it) {
    if (giveItem('dagger')) {
      area.scene.remove(it.mesh);
      area.scene.remove(it.glint);
      area.interactables.splice(area.interactables.indexOf(it), 1);
    }
    player.setLoadout(loadout());
    if (practice) practice.s = stats();
    ui.banner('The Ashen Dagger', 'Press Space or J to strike. Try it now.');
    setTimeout(() => ui.toast('The road to the Forge, to the east, is open to you now. Slimes take two stabs.', 4200), 1600);
  },
  sign: (it) => ui.openPanel({ id: 'sign', kicker: 'Signpost', title: 'The road ahead', html: H.signHTML(it.loc) }),
  trialsign: (it) => ui.openPanel({ id: 'sign', kicker: 'Trial sign', title: 'The trial on this road', html: H.trialSignHTML(it.loc) }),
  index: () => ui.openPanel({ id: 'index', kicker: 'The Forgotten Dungeons', title: 'Chamber index', html: H.indexHTML() }),
  project: (it) => openProject(it.id.split(':')[1]),
  exit: (it) => goTo(it.id.split(':')[1]),
  skill: (it) => openSkill(it.id.split(':')[1]),
  echo: (it) => talkEcho(+it.id.split(':')[1]),
  tome: (it) => openTome(+it.id.split(':')[1]),
  cert: (it) => openCert(+it.id.split(':')[1]),
  research: () => openResearch(),
  guardian() {
    ui.openDialogue({
      name: 'The Guardian',
      title: 'Keeper of the Eternal Gate',
      lines: [
        'You have come a long way, traveller. Few reach the edge of the kingdom.',
        'If you would speak with the one who built it, I carry his seals: a letter and his guild marks.',
      ],
      options: [{ label: 'Show me how to reach him', act: 'contact' }],
    });
  },
  // the first push opens it (and it stays open); after that it shows the ending again
  gate() {
    if (area.gateOpen) return openFinale();
    area.openGate?.();
    // the doors swing open, then the credits roll, then the farewell
    setTimeout(() => ui.rollCredits(() => openFinale()), 2600);
  },
  archivist() {
    ui.openDialogue({
      name: 'The Archivist',
      title: 'Keeper of the Academy',
      lines: hasClaim('academy')
        ? [
            'You read the runes right. The archive owes you a spell.',
            'Each of his degrees, each sealed certificate and his paper hold one. Read them, then learn the one you want.',
            'Only one, mind. The rest stay on the shelves.',
          ]
        : [
        'Quietly, please. Every book here remembers something.',
        'His schooling floats over the lecterns, oldest on the left. The scrolls on the wall are his certifications, and the paper on the pedestal is his research.',
        'Or, if you are in a hurry, I can show you the whole archive at once.',
        ],
      options: [{ label: 'Show me the archive', act: 'records' }],
    });
  },
  tablet: () => ui.openPanel({ id: 'secrets', kicker: 'The Eternal Gate', title: 'The Tablet of Small Secrets', cls: 'wide', html: H.secretsHTML() }),
  book: () => ui.openPanel({ id: 'book', kicker: 'The Hall of Echoes', title: 'The Book of Echoes', cls: 'wide', html: H.bookHTML() }),
  smith() {
    ui.openDialogue({
      name: 'The Smith',
      title: 'Keeper of the forge',
      lines: hasClaim('forge')
        ? [
            'So. You came through the Ember Pass. Not many do.',
            'You’ve earned one weapon from this forge. Every skill he has rests on its own pedestal.',
            'Read them. Take the one that suits the way you fight.',
          ]
        : [
            'Mind the sparks. Every skill he has was hammered out on this anvil.',
            'Each one rests on its own pedestal. Blades of intelligence on the left, tools of engineering on the right.',
            'Walk up to any of them and take a look.',
          ],
      options: [],
    });
  },
};

// prompts mention the waiting reward where it can be claimed
function promptFor(it) {
  const [kind, arg] = it.id.split(':');
  if (kind === 'skill' && hasClaim('forge')) return `${it.label} · claim a weapon`;
  if (kind === 'project' && hasClaim('dungeons') && RELICS[arg]) return `${it.label} · a relic rests here`;
  if ((kind === 'tome' || kind === 'cert' || kind === 'research') && hasClaim('academy') && spellFrom(it.id)) return `${it.label} · a spell waits`;
  if (kind === 'echo' && hasClaim('hall') && accessoryForJob(+arg)) return `${it.label} · a gift waits`;
  return it.label;
}

function interact() {
  if (!near || busy) return;
  player.interact();
  const key = near.id.split(':')[0];
  ui.setSpeaker(near.bust); // the dialogue box shows this model's bust
  handlers[key]?.(near);
  ui.setSpeaker(null);
}

const panels = {
  pause: () => ui.openPanel({ id: 'pause', kicker: 'Paused', title: 'The Forgotten Kingdom', cls: 'narrow', html: H.pauseHTML() }),
  settings: () =>
    ui.openPanel({
      id: 'settings',
      kicker: 'Settings',
      title: 'Settings',
      cls: 'narrow',
      html: H.settingsHTML(),
      onRender: (el) =>
        el.querySelectorAll('[data-set]').forEach((inp) =>
          inp.addEventListener(inp.type === 'range' ? 'input' : 'change', () => {
            const k = inp.dataset.set;
            state.settings[k] = inp.type === 'checkbox' ? inp.checked : inp.type === 'range' ? Number(inp.value) : inp.value;
            save();
            applyMotion();
            if (k === 'music') setMusicVolume();
            if (k === 'muted' || k === 'music' || k === 'sfx') applyMute();
            if (k === 'sfx') {
              setSfxVolume();
              sfxSwing('slash'); // a sample at the new level
            }
          }),
        ),
    }),
};

function toggle(id) {
  if (ui.topPanel()?.id === id) return ui.closeTop();
  ui.closeDialogue();
  ui.closeAll();
  panels[id]();
}

ui.onAction((act) => {
  if (act === 'interact') return interact();
  if (act === 'touch-attack') return push('attack');
  if (act === 'touch-dash') return push('dash');
  if (act === 'touch-relic') return push('relic');
  if (act === 'touch-spell') return push('spell');
  if (act === 'resume') return ui.closeAll();
  if (act === 'about') {
    ui.closeDialogue();
    return bonfirePanel('about');
  }
  if (act === 'pause') return toggle(act);
  if (act === 'mute') return toggleMute();
  if (act === 'vol-menu') return volMenu();
  if (act === 'settings') return panels.settings();
  if (act === 'restart')
    return ui.openPanel({
      id: 'restart',
      kicker: 'Restart',
      title: 'Restart the journey?',
      cls: 'narrow',
      html: '<p>This forgets your discoveries, quests and achievements.</p><div class="btn-row"><button class="btn danger" data-act="restart-yes">Restart</button><button class="btn" data-act="close">Keep going</button></div>',
    });
  if (act === 'intro-pick') return introNext?.();
  if (act === 'intro-name') return introName?.();
  if (act === 'gun-ask') {
    const bust = area?.interactables.find((it) => it.id === 'npc')?.bust;
    ui.closeDialogue();
    ui.setSpeaker(bust);
    handlers.gunOffer();
    ui.setSpeaker(null);
    return;
  }
  if (act === 'gun-yes') {
    getBuild().gun = true;
    // the gun replaces the dagger: out of your hands, and off the stump if it's still there
    if (state.items) delete state.items.dagger;
    const stump = area?.interactables.find((it) => it.id === 'dagger');
    if (stump) {
      area.scene.remove(stump.mesh);
      area.scene.remove(stump.glint);
      area.interactables.splice(area.interactables.indexOf(stump), 1);
    }
    save();
    player.setLoadout(loadout());
    ui.closeDialogue();
    ui.openDialogue({ name: 'Autumn', title: 'The masked one by the fire', bust: area?.interactables.find((it) => it.id === 'npc')?.bust, lines: ['Good. It’s yours.', 'Try not to let it go to your head.'], options: [] });
    ui.toast('You got the Developer’s Revolver', 2600);
    return;
  }
  if (act === 'gun-no') {
    ui.closeDialogue();
    ui.openDialogue({ name: 'Autumn', title: 'The masked one by the fire', bust: area?.interactables.find((it) => it.id === 'npc')?.bust, lines: ['Smart. Or boring. Hard to tell with you.', 'It’ll be here if you change your mind.'], options: [] });
    return;
  }
  if (act === 'restart-yes') {
    reset();
    location.reload();
    return;
  }
  if (act.startsWith('travel:')) return goTo(act.split(':')[1]);
  if (act.startsWith('claim:')) {
    const [, id, key] = act.split(':');
    return claim(id, key);
  }
  // face a cleared trial again for a different reward (it replaces the old one)
  if (act.startsWith('retrial:')) {
    const id = act.split(':')[1];
    if (!hasDagger()) return unarmed();
    return goTo(`trial-${id}`);
  }
  if (act === 'trial-retry') {
    deathOpen = false;
    ui.closeAll();
    return goTo(area.id, { force: true });
  }
  if (act === 'trial-leave') {
    deathOpen = false;
    ui.closeAll();
    return goTo('camp');
  }
  if (act.startsWith('trial-skip:')) {
    const id = act.split(':')[1];
    if (id === 'gate') return; // only beating Akhilesh opens the Gate
    if (!trialCleared(id)) setTrial(id, { status: 'skipped' });
    deathOpen = false;
    ui.closeAll();
    return goTo(id, { force: true });
  }
  if (act.startsWith('project:')) return openProject(act.split(':')[1]);
  if (act.startsWith('skill:')) return openSkill(act.split(':')[1]);
  if (act.startsWith('echo:')) return openEcho(+act.split(':')[1]);
  if (act.startsWith('tome:')) return openTome(+act.split(':')[1]);
  if (act.startsWith('cert:')) return openCert(+act.split(':')[1]);
  if (act === 'research') return openResearch();
  if (act === 'records') return openRecords();
  if (act === 'contact') return openContact();
  if (act === 'copy-email') {
    try {
      navigator.clipboard.writeText(profile.links.email).then(
        () => ui.toast('Email address copied'),
        () => ui.toast(profile.links.email, 5000),
      );
    } catch {
      ui.toast(profile.links.email, 5000);
    }
    return;
  }
  if (act.startsWith('archive')) {
    const loc = act.split(':')[1];
    ui.closeAll();
    ui.openArchive(loc ? H.archiveAnchor[loc] : undefined);
  }
});

function applyMotion() {
  if (area?.ambient) area.ambient.points.visible = state.settings.motion;
}

// ---------------- loop ----------------
const timer = new THREE.Timer();
let t = 0;
let lastRoom = null;
const dir = new THREE.Vector3();
const R = new THREE.Vector3(Math.SQRT1_2, 0, -Math.SQRT1_2);
const U = new THREE.Vector3(-Math.SQRT1_2, 0, -Math.SQRT1_2);

function tick(now) {
  requestAnimationFrame(tick);
  timer.update(now);
  const dt = Math.min(0.05, timer.getDelta());
  t += dt;
  if (!area) return;

  // actions
  let a;
  while ((a = take())) {
    if (busy) continue;
    if (a === 'interact') {
      if (ui.dialogueActive()) ui.advanceDialogue();
      else if (ui.isBlocking()) ui.closeTop();
      else interact();
    } else if (a === 'pause') {
      if (ui.isBlocking()) ui.closeTop();
      else toggle('pause');
    } else if (combat && !ui.isBlocking()) {
      if (a === 'attack') combat.attack();
      if (a === 'dash') combat.dash(dir.clone());
      if (a === 'relic') combat.useRelic();
      if (a === 'spell') combat.castSpell();
    } else if (practice && !ui.isBlocking() && hasDagger()) {
      if (a === 'attack') practice.attack();
      if (a === 'relic') practice.useRelic();
      if (a === 'spell') practice.castSpell();
    }
  }

  // movement in screen space → world
  // rooted by Autumn's Query Snare: you can still fight, but not move
  const mv = busy || combat?.dead || combat?.rootT > 0 ? { x: 0, y: 0, sprint: false } : moveVector();
  dir.set(0, 0, 0).addScaledVector(R, mv.x).addScaledVector(U, mv.y);
  if (combat?.dashing) player.update(dt, dir.set(0, 0, 0), false, area.walkable);
  else player.update(dt, dir, mv.sprint && !combat, area.walkable);
  if (combat && !busy && !ui.isBlocking()) {
    combat.update(dt, t);
    area.trial?.update(dt);
  }
  if (practice && !busy) practice.update(dt, t);
  // the relic's cooldown, in the HUD
  const rc = combat || practice;
  ui.setRelic(rc?.relic ? { ...rc.relic, left: rc.relicCd, icon: rc.relic.type } : null);
  ui.setSpell(rc?.spell ? { ...rc.spell, left: rc.spellCd, icon: rc.spell.type } : null);

  // walking into an exit
  exitCooldown = Math.max(0, exitCooldown - dt);
  if (!busy && !exitCooldown && !ui.isBlocking() && !combat?.dead) {
    for (const ex of area.exits || []) {
      if (Math.hypot(ex.x - player.x, ex.z - player.z) < ex.r) {
        goTo(ex.to);
        break;
      }
    }
  }

  // entering a chamber
  if (area.roomAt) {
    const room = area.roomAt(player.x, player.z);
    if (room && room !== lastRoom) {
      lastRoom = room;
      const i = projects.findIndex((p) => p.key === room);
      if (i >= 0) ui.banner(projects[i].title, projects[i].chamber);
      else if (area.roomBanner?.[room]) ui.banner(...area.roomBanner[room]);
    }
  }

  // camera follow
  const k = 1 - Math.exp(-dt * 5);
  target.x += (player.x - target.x) * k;
  target.z += (player.z - target.z) * k;
  area.clamp(target);
  camera.position.copy(target).add(OFFSET);
  if (combat?.shake > 0) camera.position.add(new THREE.Vector3((Math.random() - 0.5) * combat.shake, 0, (Math.random() - 0.5) * combat.shake));
  camera.lookAt(camera.position.clone().sub(OFFSET));

  // nearest interactable
  near = null;
  if (!ui.isBlocking() && !busy) {
    let best = Infinity;
    for (const it of area.interactables) {
      const d = Math.hypot(it.x - player.x, it.z - player.z);
      if (d < it.r && d < best) {
        best = d;
        near = it;
      }
    }
  }
  ui.setPrompt(near ? promptFor(near) : null);
  mark.visible = !!near;
  if (near) {
    mark.position.set(near.x, near.y + Math.sin(t * 3) * 0.12, near.z);
    mark.rotation.y = t * 1.5;
  }

  for (const u of area.updaters) u(dt, t);
  area.tick?.(dt, t, player, target, state.settings.motion);

  renderer.render(area.scene, camera);
}
requestAnimationFrame(tick);

// ---------------- start ----------------
drawPortrait(document.querySelector('#hud .portrait'));
enter('camp', getArea('camp').spawn);
// first visit: Sir Wade and Monsieur LeBeau wait by the fire for the intro
if (!state.introSeen && location.hash !== '#overview' && location.hash !== '#archive') volley.wait();

// First visit (or after Restart Journey): Sir Wade breaks the fourth wall and introduces the place.
const KEYS_HTML = `
  <ul class="intro-keys">
    <li><span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></span>Move (arrows work too)</li>
    <li><span><kbd>Shift</kbd></span>Sprint</li>
    <li><span><kbd>E</kbd></span>Talk, read, interact</li>
    <li><span><kbd>Space</kbd><kbd>J</kbd></span>Strike (once you have the dagger)</li>
    <li><span><kbd>Q</kbd></span>Use your relic</li>
    <li><span><kbd>F</kbd></span>Cast your spell</li>
    <li><span><kbd>Esc</kbd></span>Pause menu</li>
  </ul>
  <p class="intro-note">On a phone? Use the on-screen controls.</p>`;

// ---------------- the player's name ----------------
// A few names show as a nickname instead: a small tribute to Akhilesh's friends.
const NICKNAMES = {
  perky: 'therky', perkyliondj: 'therky', dee: 'therky',
  inflavius: 'inflaviooon', sathak: 'inflaviooon',
  tyson: 'thaison', likhit: 'thaison',
  darkzy: 'dakze', yuraj: 'dakze',
  nexus: 'nexoos', zephyrus: 'nexoos',
  satej: 'bunty',
  shubha: 'shobha',
  samruddhi: 'sam',
};
const cleanName = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 18);
function showPlayerName() {
  const el = document.getElementById('player-name');
  if (el) el.textContent = state.playerName || 'The Wanderer';
}
showPlayerName();
const NAME_HTML = `<form class="name-form" data-name-form onsubmit="return false"><input id="name-input" type="text" maxlength="18" placeholder="your name" autocapitalize="off" pattern="[a-z0-9]*" autocomplete="off" spellcheck="false" autofocus></form>`;
// the name box only takes lowercase letters and digits, as you type
document.addEventListener('input', (e) => {
  if (e.target?.id !== 'name-input') return;
  const v = cleanName(e.target.value);
  if (v !== e.target.value) e.target.value = v;
});
// ---- the volume button: mutes and unmutes everything, keeping the slider levels ----
const SPEAKER = '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/>';
const VOL_ON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SPEAKER}<path d="M15.5 9a4 4 0 0 1 0 6"/><path d="M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>`;
const VOL_OFF = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SPEAKER}<path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>`;
function applyMute() {
  setMusicVolume();
  setSfxVolume();
  const b = document.getElementById('vol-btn');
  if (!b) return;
  const m = !!state.settings.muted;
  const silent = m || (Number(state.settings.music) <= 0 && Number(state.settings.sfx) <= 0);
  b.innerHTML = silent ? VOL_OFF : VOL_ON;
  b.classList.toggle('muted', m);
  const mb = document.querySelector('#vol-pop .vol-mute');
  if (mb) {
    mb.setAttribute('aria-pressed', String(m));
    mb.innerHTML = `${m ? 'Unmute' : 'Mute'} <kbd>M</kbd>`;
  }
}
// the speaker opens a small menu: a slider each for music and effects, and mute
const volPop = document.getElementById('vol-pop');
function volMenu(open = volPop.hidden) {
  volPop.hidden = !open;
  document.getElementById('vol-btn').setAttribute('aria-expanded', String(open));
  if (open) volPop.querySelectorAll('[data-vol]').forEach((inp) => (inp.value = state.settings[inp.dataset.vol] ?? 0.5));
}
volPop.querySelectorAll('[data-vol]').forEach((inp) => {
  inp.addEventListener('input', () => {
    const k = inp.dataset.vol;
    state.settings[k] = Number(inp.value);
    if (state.settings.muted && Number(inp.value) > 0) state.settings.muted = false; // turning it up unmutes
    save();
    applyMute();
    if (k === 'sfx') sfxSwing('slash'); // a sample at the new level
  });
  // hand the arrow keys back to the game once the slider is let go
  inp.addEventListener('change', () => inp.blur());
});
// a click anywhere else closes it
document.addEventListener('pointerdown', (e) => {
  if (!volPop.hidden && !e.target.closest('.vol-wrap')) volMenu(false);
});
function toggleMute() {
  state.settings.muted = !state.settings.muted;
  save();
  applyMute();
  const box = document.querySelector('[data-set="muted"]');
  if (box) box.checked = state.settings.muted;
}
applyMute();
document.addEventListener('keydown', (e) => {
  if (e.code !== 'KeyM' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  toggleMute();
});

// Enter in the name box confirms it
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target?.id === 'name-input') {
    e.preventDefault();
    introName?.();
  }
});

function wadeIntro(done) {
  const bustOf = (id) => area?.interactables.find((it) => it.id === id)?.bust;
  const finish = () => {
    state.introSeen = true;
    save();
    volley.play(); // off to the court, ball in hand
    done();
  };
  const wade = { name: 'Sir Wade', title: 'Knight of the fourth-Wall', bust: bustOf('talk:knight'), farewell: false, onClose: finish };
  const leBeau = { name: 'Monsieur LeBeau', title: 'The Cajun Cardmaster', bust: bustOf('talk:wynn'), farewell: false, onClose: finish };

  // each step replaces the conversation in place, so onClose only fires once, at the very end
  const steps = [
    () =>
      ui.openDialogue({
        ...wade,
        lines: [
          'Ooh, great choice. Small problem: the developer ran out of Claude tokens. So here’s our default character.',
          { text: 'Here are the controls.', html: KEYS_HTML },
          'And if you need anything, I’ll be playing volleyball with Gamb— I mean, Monsieur LeBeau.',
          'Oh, one more thing. See the masked guy by the fire? That’s Autumn. Don’t go near him. He’s giving serious final boss energy.',
          'Oh, and the dungeons! Okay, so there’s this one chamber where—',
        ],
        options: [{ label: '…', act: 'intro-pick' }],
      }),
    () =>
      // Monsieur LeBeau cuts in and gives the actual tour
      ui.openDialogue({
        ...leBeau,
        lines: [
          'Wade. Mon ami. Shut up.',
          'Pardon him, cher. He has been talking since the fire was lit, and that fire never goes out.',
          'Let Remy show you around properly. This is the Ashen Camp, the heart of the kingdom. Five roads lead out of here.',
          'Straight north is the Eternal Gate. Its guardian carries Akhilesh’s contact details. Go there when you want to talk business.',
          'Up the road to the west, the Academy of Knowledge: floating books, and the Archivist who keeps them. To the east, the Forge of Creation, where every skill is a piece of gear.',
          'Down to the south-west, the Forgotten Dungeons. Each chamber holds one of his projects. South-east, the Hall of Echoes: a statue for every place he has worked.',
          'The roads open one at a time, cher. First the Forge, then round like the hand of a clock: the Hall, the Dungeons, the Academy. The Gate is last, and its Guardian will not move until the other four are done.',
          'Before you go anywhere, take the dagger stuck in the stump by the fire. The trials are not kind to empty hands.',
          'Around camp: the training yard is lower left, if you want to practise on the dummy. Anky the ankylosaurus grazes to the west. Friendly, but he hits like a falling tree.',
          'Upper left, the Résumé Works, résumés in every flavour. The old mechanical spider out front is Rivet. He looks scary. He is scary. Be polite.',
          'Upper right, the beach, and Nibbles the shark. Plays volleyball better than both of us. Do not tell Wade.',
          'Lower right, the camp kitchen: the tent, the cookpot, and Tank, who was asleep before any of us got here and has no plans to stop.',
          'And by the fire, Autumn and his two cats, Bober Kulba and Snowbell. Wade says final boss. Me, I say he is the one worth talking to first.',
          'Rest at the bonfire whenever you need to. Now, the ball is waiting, and so is my rematch. À bientôt, cher.',
        ],
        options: [{ label: 'Let’s go', act: 'dlg-close' }],
      }),
  ];

  ui.openDialogue({
    ...wade,
    lines: [
      'Hello, wanderer! I’m your friendly neighbourhood Spi— oh. Sorry. Wrong script.',
      'Hopefully no particular superhero company sues Akhilesh for this.',
      { text: 'Anyway! Welcome to Akhilesh’s portfolio. First things first: what do I call you?', html: NAME_HTML },
    ],
    options: [{ label: 'That’s me', act: 'intro-name' }],
  });
  let step = 0;
  introNext = () => steps[step++]?.();
  introName = () => {
    const input = document.getElementById('name-input');
    if (!input) return;
    const typed = cleanName(input.value);
    state.playerName = NICKNAMES[typed] || typed;
    save();
    showPlayerName();
    introName = null;
    const who = state.playerName;
    ui.openDialogue({
      ...wade,
      lines: [
        who ? `Nice to meet you, ${who}!` : 'Mysterious. No name. Very Souls of you. “Wanderer” it is.',
        'Next question: do you want to play as a male or a female character?',
      ],
      options: [
        { label: 'Male', act: 'intro-pick', choice: true },
        { label: 'Female', act: 'intro-pick', choice: true },
      ],
    });
  };
}
let introNext = null;
let introName = null;

function arrive() {
  if (complete('discover:camp')) {
    setTimeout(() => {
      ui.banner('The Ashen Camp', 'Location discovered');
      player.discover();
    }, 500);
  } else {
    setTimeout(() => ui.banner('The Ashen Camp'), 400);
  }
  setTimeout(() => unlock('first-steps'), 2400);
}

function begin() {
  if (state.introSeen) return arrive();
  setTimeout(() => wadeIntro(arrive), 900); // let the title fade and the camp settle first
}

if (location.hash === '#overview' || location.hash === '#archive') {
  arrive(); // straight to the overview: no intro
  ui.openArchive();
} else {
  ui.showTitle(begin, () => ui.openArchive());
}

if (import.meta.env.DEV) window.__fk = { player, camera, ui, push, THREE, goTo, get area() { return area; }, get combat() { return combat; } };
