import { MUSIC_CREDITS } from '../game/music.js';
// HTML for every panel. Content comes from content.js; progress from state.js.
import { profile, skills, experience, projects, allProjectsUrl, locations, resumes } from '../content.js';

import { state } from '../game/state.js';
import { yearsOf } from '../world/hall.js';
import { shortDegree } from '../world/academy.js';
import { TRIALS, trialPassed, currentReward, hasClaim, getBuild, accessoryForJob, GEAR, RELICS, SPELLS, spellFrom, roadOpen, nextRoad } from '../game/build.js';
import { icon } from './icons.js';

const ext = (href, label, cls = '') => `<a ${cls ? `class="${cls}" ` : ''}href="${href}" target="_blank" rel="noopener">${label}</a>`;
// an experience's outside links: `links` if given, else its LinkedIn page
const orgLinks = (e) => e.links || (e.link ? [{ label: `${e.org} on LinkedIn`, url: e.link }] : []);
const L = Object.fromEntries(locations.map((l) => [l.id, l]));

export function socialsHTML({ resume = true } = {}) {
  const l = profile.links;
  return `<div class="btn-row">
    ${resume ? `<a class="btn primary" href="${l.resume}" target="_blank" rel="noopener">Résumé</a>` : ''}
    ${ext(l.linkedin, 'LinkedIn', 'btn')}
    ${ext(l.github, 'GitHub', 'btn')}
    <a class="btn" href="mailto:${l.email}">Email</a>
  </div>`;
}

// ---- Ashen Camp ----
export function aboutHTML() {
  const p = profile;
  return `
    <p class="lore">“${p.quote}”</p>
    <div class="id-card">
      <div class="id-sigil">${icon('lantern')}</div>
      <div>
        <h3 class="id-name">${p.name}</h3>
        <p class="id-title">${p.title}</p>
      </div>
    </div>
    ${p.bio.map((t) => `<p>${t}</p>`).join('')}
    <h4>Currently drawn to</h4>
    <ul class="chips">${p.focus.map((f) => `<li>${f}</li>`).join('')}</ul>
    <h4>Seeking</h4>
    <p>${p.objectives}</p>
    <h4>Find me</h4>
    ${socialsHTML()}`;
}

export function travelHTML(here_ = 'camp') {
  return `
    <p class="muted">Bonfires link the roads of the kingdom. Choose where to go.</p>
    <ul class="travel">${locations
      .map((l) => {
        const here = l.id === here_;
        const open = l.id === 'camp' || (l.open && roadOpen(l.id));
        const cls = here ? 'here' : open ? 'open' : 'sealed';
        const right = here
          ? '<em>You are here</em>'
          : open
            ? `<span class="travel-btns">${
                TRIALS[l.id] && trialPassed(l.id) ? `<button class="btn" data-act="retrial:${l.id}" title="${retrialNote(l.id)}">Retry trial</button>` : ''
              }<button class="btn" data-act="travel:${l.id}">Travel</button></span>`
            : `<em>${l.open ? (l.id === 'gate' ? 'The Guardian bars the way' : `Sealed · walk the road to ${L[nextRoad()]?.name.replace(/^The /, 'the ') || 'the next place'} first`) : 'Road not yet open'}</em>`;
        return `<li class="${cls}">
          <div><b>${l.name}</b><span>${l.section}${l.dir ? ` · ${l.dir}` : ''}</span></div>
          ${right}
        </li>`;
      })
      .join('')}</ul>
    <p class="muted small">The other roads open as they are built. Everything is already readable in the Portfolio Overview.</p>
    <div class="btn-row"><button class="btn" data-act="archive">Open Portfolio Overview</button></div>`;
}

export function noticeboardHTML() {
  const p = profile;
  const latest = experience[0];
  const roles = experience.reduce((n, e) => n + e.roles.length, 0);
  return `
    <div class="notice">
      <h4>Notice of the camp</h4>
      <p><b>${p.name}</b> — ${p.title}.</p>
      <ul class="facts">
        <li><span>Latest post</span><b>${latest.roles[0].title}, ${latest.org}</b></li>
        <li><span>Training</span><b>${p.education[0].degree} (${p.education[0].year})</b></li>
        <li><span>Research</span><b>${p.research.length} published paper</b></li>
        <li><span>Record</span><b>${roles} roles across ${experience.length} organisations</b></li>
        <li><span>Creations</span><b>${projects.length} featured projects</b></li>
        <li><span>Arts</span><b>${skills.slice(0, 4).map((s) => s.domain).join(', ')} and more</b></li>
      </ul>
    </div>
    <div class="notice">
      <h4>For travellers</h4>
      <table class="keys">
        <tr><td><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> / arrows</td><td>Move</td></tr>
        <tr><td><kbd>Shift</kbd></td><td>Sprint</td></tr>
        <tr><td><kbd>E</kbd></td><td>Interact</td></tr>
        <tr><td><kbd>Space</kbd> / <kbd>J</kbd></td><td>Strike (once you have the dagger)</td></tr>
        <tr><td><kbd>Q</kbd></td><td>Use your relic (from the Dungeons road)</td></tr>
        <tr><td><kbd>F</kbd></td><td>Cast your spell (from the Academy road)</td></tr>
        <tr><td><kbd>Esc</kbd></td><td>Pause</td></tr>
      </table>
      <p class="muted small">Something stirs on the roads. Don't leave the fire empty-handed: there's a dagger in the stump beside it.</p>
      <p class="muted small">In a hurry? The Portfolio Overview in the pause menu holds everything on one page.</p>
    </div>`;
}

export function noteHTML() {
  return `
    <p class="lore">A scrap of parchment, weighed down by a stone. The handwriting is quick and untidy.</p>
    <div class="parchment">
      <p>When I’m not building things: ${profile.interests.slice(0, -1).join(', ').toLowerCase()} and, of course, ${profile.interests.at(-1).toLowerCase()}.</p>
      <p>Which probably explains this place.</p>
      <p class="sig">— A.</p>
    </div>`;
}

export function snorlaxHTML() {
  return `
    <p class="lore">It is fast asleep. It has been asleep for a very long time. It seems content.</p>
    <h4>Why Snorlax?</h4>
    ${profile.whySnorlax.map((t) => `<p>${t}</p>`).join('')}`;
}

// the spell an Academy piece holds (tome:<i>, cert:<i>, research), as a claim box
function spellBox(from) {
  const k = spellFrom(from);
  return k ? claimBox('academy', k, SPELLS[k].name, SPELLS[k].effect, getBuild().spell === k) : '';
}

function retrialNote(id) {
  if (!TRIALS[id].slot) return `Fight ${TRIALS[id].title} again: the dragon, then Autumn, then Akhilesh. Be warned: it is harder the second time.`;
  const cur = currentReward(id);
  return `Want a different reward? Win ${TRIALS[id].title} again and pick anew. Be warned: it is harder the second time.${cur ? ` Your pick replaces the ${cur} you carry.` : ''}`;
}

// The trial signs by the fire: which trial waits down this road, and (once you've won it) a way back in.
const NUMERALS = ['I', 'II', 'III', 'IV', 'V'];
export function trialSignHTML(id) {
  const l = L[id];
  const T = TRIALS[id];
  const n = ['forge', 'hall', 'dungeons', 'academy', 'gate'].indexOf(id);
  const head = id === 'gate' ? 'The final trial' : `Trial ${NUMERALS[n]}`;
  const body = trialPassed(id)
    ? `<p>You have walked this road and won. You can face the trial again from here.</p>
    <div class="btn-row"><button class="btn primary" data-act="retrial:${id}">Face the trial again</button><button class="btn" data-act="travel:${id}">Go to ${l.name.replace(/^The /, 'the ')}</button></div>
    <p class="muted small">${retrialNote(id)}</p>`
    : roadOpen(id)
    ? `<p>You haven't faced it yet. Follow this road ${l.dir} to the torches at its end, and the trial will meet you there.</p>`
    : `<p>Not yet. ${id === 'gate' ? 'The Guardian keeps this road until the other four trials are behind you.' : 'Mist seals this road for now.'} The trials go in order: next is <b>${L[nextRoad()]?.name}</b>, to the ${L[nextRoad()]?.dir}.</p>`;
  return `
    <div class="sign-card">
      <span class="dir">${head} · ${l.dir}</span>
      <h3>${T.title}</h3>
      <p>${id === 'gate' && !trialPassed(id) ? 'Something waits beyond the Guardian' : T.goal}. Beyond it: ${l.name}.</p>
    </div>
    ${body}`;
}

export function signHTML(id) {
  const l = L[id];
  return `
    <p class="lore">The carving is worn but legible.</p>
    <div class="sign-card">
      <span class="dir">${l.dir}</span>
      <h3>${l.name}</h3>
      <p>${l.blurb}</p>
      <p class="muted">Holds: <b>${l.section}</b></p>
    </div>
    ${
      l.open && !roadOpen(l.id)
        ? `<p>${l.id === 'gate' ? 'The Guardian of the Eternal Gate stands on this road. He keeps the gate behind him shut until the other four trials are done.' : 'Thick mist swallows this road.'} The roads open one at a time, clockwise from the Forge. Next: <b>${L[nextRoad()]?.name}</b>, to the ${L[nextRoad()]?.dir}.</p>
    <div class="btn-row"><button class="btn" data-act="archive:${l.id}">Read ${l.section} now</button></div>`
        : l.open && !trialPassed(l.id)
        ? `<p>The road is guarded: <b>${TRIALS[l.id].title}</b>. ${TRIALS[l.id].goal} to pass, and choose a reward from what lies beyond.</p>
    <div class="btn-row"><button class="btn primary" data-act="travel:${l.id}">Face the trial</button></div>`
        : l.open
        ? `<p>The road is open. Follow it ${l.dir} through the mist.</p>
    <div class="btn-row"><button class="btn primary" data-act="travel:${l.id}">Go there now</button>${
      TRIALS[l.id] ? `<button class="btn" data-act="retrial:${l.id}">Face the trial again</button>` : ''
    }</div>${TRIALS[l.id] ? `<p class="muted small">${hasClaim(l.id) ? `<b>Your reward waits for you there.</b> ` : ''}${retrialNote(l.id)}</p>` : ''}`
        : `<p>A wall of mist hangs over the road. It isn’t open yet. Until it is, the ${l.section.toLowerCase()} is in the Portfolio Overview.</p>
    <div class="btn-row"><button class="btn" data-act="archive:${l.id}">Read ${l.section}</button></div>`
    }`;
}

// ---- Forgotten Dungeons ----
export function projectHTML(p) {
  const i = projects.indexOf(p);
  const para = (title, text) => (text ? `<h4>${title}</h4><p>${text}</p>` : '');
  const list = (title, items) => (items?.length ? `<h4>${title}</h4><ul class="bullets">${items.map((x) => `<li>${x}</li>`).join('')}</ul>` : '');
  return `
    ${p.image ? `<img class="proj-shot" src="${p.image}" alt="Screenshot of ${p.title}">` : ''}
    ${p.wip ? `<div class="wip-note"><b>Under construction</b><span>${p.status || 'Still being built.'}</span></div>` : ''}
    <p class="proj-kind">${p.kind}</p>
    <h4>Overview</h4>
    <p>${p.description}</p>
    ${para('The problem', p.problem)}
    ${para('The solution', p.solution)}
    ${p.tech?.length ? `<h4>Built with</h4><ul class="chips">${p.tech.map((t) => `<li>${t}</li>`).join('')}</ul>` : ''}
    ${list(p.wip ? 'Working so far' : 'Key features', p.features)}
    ${list('Still to come', p.next)}
    ${para('Challenges', p.challenges)}
    ${para('Results', p.results)}
    <div class="btn-row">${p.links.map((l, k) => ext(l.url, `${l.label} ↗`, k === 0 ? 'btn primary' : 'btn')).join('')}</div>
    ${RELICS[p.key] ? claimBox('dungeons', p.key, RELICS[p.key].name, RELICS[p.key].effect, getBuild().relic === p.key) : ''}
    <p class="muted small proj-foot">One of ${projects.length} chambers in the Forgotten Dungeons</p>`;
}

export function indexHTML() {
  return `
    <p class="lore">Names cut into the stone, one for each chamber below.</p>
    <ul class="chamber-list">${projects
      .map(
        (p, i) => `<li>
          <span class="num">◆</span>
          <div><b>${p.title}${p.wip ? ' <em class="wip-tag">Under construction</em>' : ''}</b><span>${p.chamber} · ${p.kind}</span></div>
          <button class="btn" data-act="project:${p.key}">Read</button>
        </li>`,
      )
      .join('')}</ul>
    <p class="muted small">Every chamber can be reached through the passages from the hall. More projects on ${ext(allProjectsUrl, 'GitHub')}.</p>`;
}

// ---- Forge of Creation ----
export function skillHTML(s) {
  const rel = (s.related || []).map((k) => projects.find((p) => p.key === k)).filter(Boolean);
  return `
    <div class="skill-head">
      <span class="ico">${icon(s.type)}</span>
      <div>
        <p class="forged">${s.name}${s.level ? ` <span class="level">${s.level}</span>` : ''}</p>
        <p class="lore">${s.flavor}</p>
      </div>
    </div>
    <p>${s.description}</p>
    <h4>Technologies</h4>
    <ul class="chips">${s.tools.map((t) => `<li>${t}</li>`).join('')}</ul>
    ${rel.length ? `<h4>Used in</h4><div class="btn-row">${rel.map((p) => `<button class="btn" data-act="project:${p.key}">${p.title}</button>`).join('')}</div>` : ''}
    ${claimBox('forge', s.key, s.name, GEAR[s.type]?.effect, getBuild().weapon === s.key)}`;
}

// The claim box under a pedestal or an echo: take it (if a trial win is waiting), or how to get it.
function claimBox(id, key, name, effect, yours) {
  const verb = { hall: 'Accept', academy: 'Learn' }[id] || 'Take';
  if (yours) return `<div class="claim yours"><b>${name}</b> is yours.${effect ? ` <span>${effect}</span>` : ''}</div>`;
  if (hasClaim(id))
    return `<div class="claim open"><p><b>${name}</b>${effect ? `: ${effect}` : ''}</p><button class="btn primary" data-act="claim:${id}:${key}">${verb} the ${name}</button><p class="muted small">You won ${TRIALS[id].title}: you may claim one${{ forge: ' weapon', hall: ' gift', dungeons: ' relic', academy: ' spell' }[id] || ''}.${currentReward(id) ? ` It replaces the ${currentReward(id)}.` : ''}</p></div>`;
  if (trialPassed(id))
    return `<div class="claim"><p class="muted small"><b>${name}</b>${effect ? `: ${effect}` : ''} Win ${TRIALS[id].title} again to claim it.</p></div>`;
  return '';
}

// ---- Hall of Echoes ----
export function echoClaim(i) {
  const a = accessoryForJob(i);
  return a ? claimBox('hall', a.key, a.name, a.effect, a.worn) : '';
}

export function echoHTML(i) {
  const e = experience[i];
  const order = experience.map((x, k) => k).reverse();
  const pos = order.indexOf(i);
  const prev = order[pos - 1];
  const next = order[pos + 1];
  return `
    <p class="echo-years">${yearsOf(e)} · ${e.roles.length} role${e.roles.length > 1 ? 's' : ''}</p>
    ${e.roles
      .map(
        (r) => `<div class="role">
          <h3>${r.title}</h3>
          <p class="role-meta">${r.meta}</p>
          <ul class="bullets">${r.bullets.map((x) => `<li>${x}</li>`).join('')}</ul>
        </div>`,
      )
      .join('')}
    <div class="btn-row echo-nav">
      ${prev !== undefined ? `<button class="btn" data-act="echo:${prev}">← Earlier</button>` : ''}
      ${orgLinks(e).map((l) => ext(l.url, `${l.label} ↗`, 'btn')).join('')}
      ${next !== undefined ? `<button class="btn" data-act="echo:${next}">Later →</button>` : ''}
    </div>${echoClaim(i)}`;
}

export function bookHTML(list = experience.map((e, i) => i), lore = 'Every echo in the hall, written down in one place. Most recent first.') {
  return `
    <p class="lore">${lore}</p>
    <ul class="chamber-list">${list
      .map((i) => [experience[i], i])
      .map(
        ([e, i]) => `<li>
          <span class="num yr-num">${yearsOf(e)}</span>
          <div><b>${e.org}</b><span>${e.roles.map((r) => r.title).join(' · ')}</span></div>
          <button class="btn" data-act="echo:${i}">Read</button>
        </li>`,
      )
      .join('')}</ul>`;
}

// ---- Academy of Knowledge ----
export function tomeHTML(i) {
  const e = profile.education[i];
  return `
    <p class="echo-years">${e.year}</p>
    <h3 class="tome-degree">${e.degree}</h3>
    <p>${e.institution}</p>
    ${e.grade ? `<p class="tome-grade">${e.grade}</p>` : ''}
    ${e.coursework?.length ? `<h4>Coursework</h4><ul class="chips">${e.coursework.map((c) => `<li>${c}</li>`).join('')}</ul>` : ''}
    ${e.achievements?.length ? `<h4>Achievements</h4><ul class="bullets">${e.achievements.map((c) => `<li>${c}</li>`).join('')}</ul>` : ''}${spellBox(`tome:${i}`)}`;
}

export function certHTML(i) {
  const c = profile.certifications[i];
  return `
    <p class="echo-years">${c.year}</p>
    <h3 class="tome-degree">${c.title}</h3>
    <p>${c.institution}</p>
    <div class="btn-row">${ext(c.link, 'Verify credential ↗', 'btn primary')}</div>${spellBox(`cert:${i}`)}`;
}

export function researchHTML() {
  return `
    ${profile.research
      .map(
        (r) => `<p class="echo-years">${r.year} · published paper</p>
      <h3 class="tome-degree">${r.title}</h3>
      <p>${r.institution}</p>
      <div class="btn-row">${ext(r.link, 'Read the paper ↗', 'btn primary')}</div>`,
      )
      .join('')}${spellBox('research')}`;
}

export function recordsHTML() {
  const p = profile;
  return `
    <p class="lore">Every record the Academy keeps, in one place.</p>
    <h4>Education</h4>
    <ul class="chamber-list">${p.education
      .map((e, i) => `<li><span class="num yr-num">${e.year}</span><div><b>${e.degree}</b><span>${e.institution}${e.grade ? ` · ${e.grade}` : ''}</span></div><button class="btn" data-act="tome:${i}">Read</button></li>`)
      .join('')}</ul>
    <h4>Certifications</h4>
    <ul class="chamber-list">${p.certifications
      .map((c, i) => `<li><span class="num yr-num">${c.year}</span><div><b>${c.title}</b><span>${c.institution}</span></div><button class="btn" data-act="cert:${i}">Read</button></li>`)
      .join('')}</ul>
    <h4>Research</h4>
    <ul class="chamber-list">${p.research
      .map((r) => `<li><span class="num yr-num">${r.year}</span><div><b>${r.title}</b><span>${r.institution}</span></div><button class="btn" data-act="research">Read</button></li>`)
      .join('')}</ul>`;
}

// ---- the Résumé Works (camp, upper left) ----
const resumeCards = () =>
  `<div class="resume-grid">${resumes
    .map(
      (r) => `<article class="resume-card">
        <span class="ct-k">Résumé</span>
        <b>${r.role}</b>
        <p>${r.blurb}</p>
        <div class="btn-row"><a class="btn primary" href="${r.file}" target="_blank" rel="noopener">View</a><a class="btn" href="${r.file}" download>Download</a></div>
      </article>`,
    )
    .join('')}</div>`;
export function resumeShopHTML() {
  return `
    <p class="lore">Brass shelves hiss and click. Every drawer holds the same wanderer, pressed for a different kind of work. Take whichever one you came for.</p>
    ${resumeCards()}`;
}

// ---- Eternal Gate ----
export function contactHTML() {
  const l = profile.links;
  return `
    <p class="lore">The guardian unrolls a seal-stamped letter. Every way to reach him is written on it.</p>
    <div class="contact-grid">
      <a class="contact-card" href="mailto:${l.email}"><span class="ct-k">Send an email</span><b>${l.email}</b></a>
      <a class="contact-card" href="${l.linkedin}" target="_blank" rel="noopener"><span class="ct-k">Connect on LinkedIn</span><b>akhilesh-damke</b></a>
      <a class="contact-card" href="${l.github}" target="_blank" rel="noopener"><span class="ct-k">View GitHub</span><b>autumn0w0</b></a>
    </div>
    <div class="btn-row"><button class="btn" data-act="copy-email">Copy email address</button></div>`;
}

export function finaleHTML(pct, ending = '') {
  const l = profile.links;
  // a few lines of story first, depending on how the final fight went
  const story = {
    secret: `
    <p class="lore">The leaves settle. The gate stands open, and morning comes through it.</p>
    <p>You carried nothing out of the camp but the dagger from the fire. No blade from the forge, no spell, no relic, no keepsake. Akhilesh met you with all of it, every last thing this kingdom was built from, and still fell.</p>
    <p>“I made every piece of this place,” Akhilesh says, kneeling in the leaves. “You beat all of it with the one thing I left lying by the fire. That’s the part I’ll remember.”</p>`,
    autumn: `
    <p class="lore">The dragon is ash, and Akhilesh kneels among the leaves.</p>
    <p>“Well fought,” Akhilesh says. “You took the pieces I left you and made them yours. The gate is open.”</p>`,
  }[ending] || `
    <p class="lore">The great doors swing open. Beyond them, morning.</p>`;
  return `${story}
    <div class="farewell">
      <h3>Thank you for playing my résumé${state.playerName ? `, ${state.playerName.replace(/[&<>"']/g, '')}` : ''}.</h3>
      <p>Most portfolios get scrolled past in thirty seconds. You walked every road, read the echoes, opened the tomes and fought your way to the last door. You discovered <b>${pct}%</b> of the kingdom, and I’m genuinely grateful you stayed this long.</p>
      <p>Everything here, from the camp and the characters to the fights, was built by hand in code. If you liked how it was made, or something in it caught your eye, I’d love to hear from you: about a role, a project, or just AI, games and Snorlax.</p>
    </div>
    <div class="contact-grid">
      <a class="contact-card primary" href="mailto:${l.email}"><span class="ct-k">Send an email</span><b>${l.email}</b></a>
      <a class="contact-card" href="${l.linkedin}" target="_blank" rel="noopener"><span class="ct-k">Connect on LinkedIn</span><b>akhilesh-damke</b></a>
      <a class="contact-card" href="${l.github}" target="_blank" rel="noopener"><span class="ct-k">View GitHub</span><b>autumn0w0</b></a>
    </div>
    <div class="btn-row">
      <button class="btn" data-act="copy-email">Copy email address</button>
      <button class="btn" data-act="archive">Read the whole portfolio on one page</button>
    </div>
    <p class="farewell-sign">Until next time, traveller. The fire at the camp will keep burning.<span>— Akhilesh</span></p>`;
}

// ---- Road trials ----
export function rewardHTML(items, lore = 'Pick one. It is yours for this journey, and it changes how you fight.') {
  return `
    <p class="lore">${lore}</p>
    <div class="reward-grid${items.length > 6 ? ' many' : ''}">${items
      .map(
        (it) => `<button class="reward" data-pick="${it.key}">
          <span class="ico">${icon(it.type)}</span>
          <span class="rw-sub">${it.sub}${it.worn ? ' · yours now' : ''}</span>
          <b>${it.title}</b>
          <span class="rw-eff">${it.effect}</span>
        </button>`,
      )
      .join('')}</div>`;
}

export function deathHTML(id, canSkip) {
  return `
    <p class="lore">${TRIALS[id]?.deathLore || 'You fall. The fire at the camp still burns.'}</p>
    <div class="pause-list">
      <button data-act="trial-retry">Try again</button>
      <button data-act="trial-leave">Back to the camp</button>
      ${canSkip ? `<button data-act="trial-skip:${id}">Let me through <span class="muted small">(no reward)</span></button>` : ''}
    </div>`;
}

// ---- Pause (Esc) ----
export function pauseHTML() {
  return `<div class="pause-list">
    <button data-act="resume">Resume</button>
    <button data-act="archive">Portfolio Overview</button>
    <button data-act="settings">Settings</button>
    <button data-act="restart" class="danger">Restart Journey</button>
  </div>`;
}

export function settingsHTML() {
  const s = state.settings;
  return `<div class="settings">
    <label><span>Graphics</span>
      <select data-set="quality">
        ${['auto', 'high', 'low'].map((q) => `<option value="${q}" ${s.quality === q ? 'selected' : ''}>${q[0].toUpperCase() + q.slice(1)}</option>`).join('')}
      </select></label>
    <label><span>Ambient motion (ash, mist)</span><input type="checkbox" data-set="motion" ${s.motion ? 'checked' : ''}></label>
    <label><span>Mute all sound <span class="muted small">(M)</span></span><input type="checkbox" data-set="muted" ${s.muted ? 'checked' : ''}></label>
    <label><span>Music volume</span><input type="range" min="0" max="1" step="0.05" data-set="music" value="${s.music ?? 0.5}"></label>
    <label><span>Sound effects volume</span><input type="range" min="0" max="1" step="0.05" data-set="sfx" value="${s.sfx ?? 0.6}"></label>
    <p class="muted small">Graphics changes apply after a reload.</p>
    <details class="music-credits"><summary class="muted small">Music credits</summary>
      <ul class="muted small">${MUSIC_CREDITS.map(([t, a, l]) => `<li>“${t}” by ${a} (${l}), via OpenGameArt.org</li>`).join('')}</ul>
    </details>
  </div>`;
}

// ---- Portfolio Overview: everything on one plain page ----
export function archiveHTML() {
  const p = profile;
  const sec = (id, title, sub, inner) => `<section id="arc-${id}"><h2 class="orn"><span>${title}</span></h2>${sub ? `<p class="arc-sub">${sub}</p>` : ''}${inner}</section>`;
  return `
    <div class="arc-bar">
      <span class="arc-mark">Portfolio Overview</span>
      <button type="button" class="arc-back" data-act="close-archive">Return to the kingdom <kbd>Esc</kbd></button>
    </div>
    <div class="arc-page">
      <header class="arc-hero">
        <p class="arc-kicker">The Forgotten Kingdom · records of</p>
        <h1>${p.name}</h1>
        <p class="arc-role">${p.title}</p>
        <p class="arc-tag">${p.tagline}</p>
        ${socialsHTML()}
      </header>
      ${sec('about', 'About', 'The Ashen Camp', `${p.bio.map((t) => `<p>${t}</p>`).join('')}<p><b>Focus:</b> ${p.focus.join(' · ')}</p><p><b>Seeking:</b> ${p.objectives}</p>`)}
      ${sec(
        'experience',
        'Experience',
        'The Hall of Echoes · most recent first',
        `<div class="arc-exp">${experience
          .filter((e) => !e.nda) // NDA work stays in the game only
          .map((e) => {
            const ls = orgLinks(e);
            return `<article><h3>${ls.length ? ext(ls[0].url, e.org) : e.org}</h3>${ls.length > 1 ? `<p>${ls.map((l) => ext(l.url, l.label + ' ↗')).join(' · ')}</p>` : ''}${e.roles
              .map((r) => `<div class="role"><b>${r.title}</b><span class="muted">${r.meta}</span><ul>${r.bullets.map((x) => `<li>${x}</li>`).join('')}</ul></div>`)
              .join('')}</article>`;
          },
          )
          .join('')}</div>`,
      )}
      ${sec(
        'projects',
        'Projects',
        'The Forgotten Dungeons',
        `<div class="arc-proj">${projects
          .map((x) => `<article><h3>${x.title}</h3><span class="muted">${x.kind}</span><p>${x.description}</p><p>${x.links.map((k) => ext(k.url, k.label + ' ↗')).join(' · ')}</p></article>`)
          .join('')}</div><p class="muted">More on ${ext(allProjectsUrl, 'GitHub')}.</p>`,
      )}
      ${sec(
        'skills',
        'Skills',
        'The Forge of Creation',
        `<ul class="arc-skills">${skills
          .map((s) => `<li><span class="ico">${icon(s.type)}</span><div><b>${s.domain}</b><p>${s.description}</p><ul class="chips">${s.tools.map((t) => `<li>${t}</li>`).join('')}</ul></div></li>`)
          .join('')}</ul>`,
      )}
      ${sec(
        'education',
        'Education',
        'The Academy of Knowledge',
        `<ol class="arc-list">${p.education.map((e) => `<li><span class="yr">${e.year}</span><div><b>${e.degree}</b><span class="muted">${e.institution}${e.grade ? ` · ${e.grade}` : ''}</span></div></li>`).join('')}</ol>
        <h3 class="arc-h3">Certifications</h3>
        <ol class="arc-list">${p.certifications.map((c) => `<li><span class="yr">${c.year}</span><div>${ext(c.link, c.title)}<span class="muted">${c.institution}</span></div></li>`).join('')}</ol>
        <h3 class="arc-h3">Research</h3>
        <ol class="arc-list">${p.research.map((r) => `<li><span class="yr">${r.year}</span><div>${ext(r.link, r.title)}<span class="muted">${r.institution}</span></div></li>`).join('')}</ol>`,
      )}
      ${sec('resumes', 'Résumés', 'The Résumé Works · one for each kind of role', resumeCards())}
      ${sec('contact', 'Contact', 'The Eternal Gate', `<p><a href="mailto:${p.links.email}">${p.links.email}</a></p>${socialsHTML()}`)}
      ${sec('pursuits', 'Off the clock', '', `<ul class="chips">${p.interests.map((i) => `<li>${i}</li>`).join('')}</ul><h3 class="arc-h3">Why Snorlax?</h3>${p.whySnorlax.map((t) => `<p>${t}</p>`).join('')}`)}
      <footer class="arc-foot"><button type="button" class="arc-back" data-act="close-archive">Return to the kingdom</button></footer>
    </div>`;
}

export const archiveAnchor = { academy: 'education', forge: 'skills', dungeons: 'projects', hall: 'experience', gate: 'contact', camp: 'about' };

// ---- end credits (rolled by ui.rollCredits) ----
export function creditsHTML() {
  const block = (head, rows) => `<section><h3>${head}</h3>${rows.map((r) => (Array.isArray(r) ? `<p><span>${r[0]}</span><b>${r[1]}</b></p>` : `<p class="solo">${r}</p>`)).join('')}</section>`;
  return `
    <p class="credits-kicker">The Forgotten Kingdom</p>
    <h2>A portfolio by<br>${profile.name}</h2>
    ${block('Created by', [['Design, code, 3D models', profile.name], ['World, story and writing', profile.name], ['Concept art', profile.name]])}
    ${block('The camp', [['Knight of the fourth-Wall', 'Sir Wade'], ['The Cajun Cardmaster', 'Monsieur LeBeau'], ['The masked one by the fire', 'Autumn'], ['Keeper of the Eternal Gate', 'The Guardian'], ['Keeper of the forge', 'The Smith'], ['Keeper of the Academy', 'The Archivist']])}
    ${block('Also starring', [['The black cat', 'Bober Kulba'], ['The white cat', 'Snowbell'], ['Bonk Potato', 'Anky the ankylosaurus'], ['A small land shark', 'Nibbles'], ['Professionally asleep', 'Tank the Snorlax'], ['Last sentinel of the Spider Order', 'Rivet']])}
    ${block('Final boss', [['The Dragon of the Last Watch', 'Twin Dragon'], ['Stage two', 'Autumn'], ['Stage three', profile.name]])}
    ${block('Music', MUSIC_CREDITS.map(([t, a, l]) => [`“${t}”`, `${a} · ${l}`]))}
    <p class="credits-note">Music via OpenGameArt.org</p>
    ${block('Built with help from', [['Code, models and writing partner', 'Claude (Anthropic)'], ['Concept art and ideas', 'Gemini (Google)']])}
    ${block('Built with', [['3D', 'three.js'], ['Tooling', 'Vite'], ['Everything else', 'by hand, in code']])}
    ${block('Special thanks', ['Everyone who walked every road instead of scrolling past', 'and you, traveller'])}
    <p class="credits-end">Thank you for playing.</p>
    <p class="credits-fire">The fire at the camp will keep burning.</p>`;
}

// ---- the tablet at the Eternal Gate (after the final fight): every reference and secret ----
export function secretsHTML() {
  const group = (head, items) => `<h4>${head}</h4><ul class="secrets">${items.map(([a, b]) => `<li><b>${a}</b><span>${b}</span></li>`).join('')}</ul>`;
  return `
    <p class="lore">A slab of pale stone, set into the ground beside the Guardian. It wasn’t here before. Its runes only show once the last door has been fought for.</p>
    ${group('Who’s who', [
      ['Sir Wade', 'Wade Wilson, Deadpool: the fourth-wall breaking, the tacos, and the “friendly neighbourhood Spi—” slip.'],
      ['Monsieur LeBeau', 'Remy LeBeau, Gambit: the Cajun card shark who calls everyone cher. Wade nearly says “Gamb—” in the intro.'],
      ['Nibbles', 'Jeff the Land Shark from Marvel Rivals, the shark who plays volleyball better than everyone.'],
      ['Tank', 'A Snorlax, of course. Professionally asleep.'],
      ['Rivet', 'A nod to the whole Spider-Verse: the last sentinel of the Spider Order.'],
      ['Anky the ankylosaurus', 'Akhilesh’s favourite dinosaur, and a nod to ARK: Survival Evolved.'],
      ['The pirate ship in the bay', 'A nod to the Going Merry, the Straw Hat Pirates’ first ship in One Piece. It made it this far; the kraken is another matter.'],
      ['Autumn', 'Akhilesh’s own handle. The masked one by the fire was the developer all along.'],
    ])}
    ${group('Pieces of Akhilesh', [
      ['Bober Kulba and Snowbell', 'His real cats, black and white, keeping the fire in real life too.'],
      ['The beach and the water', 'His love for beaches and swimming.'],
      ['The volleyball court', 'He plays volleyball, so Sir Wade and LeBeau have to as well.'],
      ['The cookpot', 'His love for cooking, and it makes the camp feel lived in.'],
    ])}
    ${group('Souls-like nods', [
      ['The bonfire', 'Rest at the fire, the camp is your hub, and the fire “will keep burning”.'],
      ['“You died”', 'The death screen, and every trial restarting from the top.'],
      ['The Guardian', 'A gatekeeper who will not move until the other bosses are down.'],
      ['The Last Watch', 'A three-phase final boss: a dragon, a masked swordsman, then the one who made it all.'],
    ])}
    ${group('Secrets', [
      ['Nothing but the Ember', 'Beat the Last Watch carrying only the dagger from the bonfire for the secret ending.'],
      ['The Beta Tester’s Charm', 'The NetEase echo’s gift: Akhilesh beta tested Marvel Rivals in 2024.'],
      ['Old friends', 'Type certain names when Sir Wade asks for yours. A few of Akhilesh’s friends get their nicknames back.'],
      ['The untidy note', 'A scrap of parchment hidden around the camp.'],
    ])}
    ${group('Breaking the fourth wall', [
      ['Claude tokens', 'Sir Wade blames the default character on the developer running out of Claude tokens. True story.'],
      ['Rally number ten thousand', 'The volleyball match restarts every time someone opens the page.'],
    ])}
    <p class="muted small">Found something that isn’t on this tablet? Then you know the kingdom better than its stone does.</p>`;
}
