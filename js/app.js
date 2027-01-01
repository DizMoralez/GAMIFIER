import { CONFIG } from './config.js';
import {
  backupStatus, findAction, gameDay, ideaList, ideaTitleTaken, questProgress, regionHours, regionStats, rewardStates, rubricList, scoreLog, stampDaysAgo,
  streakCells, streakInfo, techniqueTaken,
} from './engine.js';
import { createStore, parseBackup, toBackupJson } from './storage.js';
import { spriteSvg } from './sprite.js';
import { iconSvg } from './icons.js';
import { readSyncConfig, sheetDb } from './sync.js';
import { adoptSongs, changedSongs, createSongbook } from './songs.js';
import { skyPhase } from './sky.js';

// Every key this app keeps on the device starts with the player's prefix, so two players' apps never collide.
import { activeTier, avatarState, privateStats, readPrivate, tierOf } from './tracker.js';

const KEY = name => `${CONFIG.STORAGE_PREFIX}.${name}`;
const store = createStore(undefined, KEY('data'));

// Region colours from the config: [data-region="id"] sets --c, which cards, bars and glows use.
const regionColors = document.createElement('style');
regionColors.textContent = Object.entries(CONFIG.COLORS).map(([id, c]) => `[data-region='${id}'] { --c: ${c}; }`).join('\n');
document.head.append(regionColors);
let data = store.load();

// The private tracker and your own sprites live under their own keys: not in `data`, so never synced or backed up.
const PRIVATE_KEY = KEY('private');
const SPRITE_KEY = KEY('sprites');
const readStored = (key, read, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? read(raw) : fallback;
  } catch (err) {
    return fallback;
  }
};
const keepStored = (key, value) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (err) {
    toast('Could not save on this phone. Free up storage.');
    return false;
  }
};
let priv = CONFIG.PRIVATE ? readStored(PRIVATE_KEY, readPrivate, null) : null;
let sprites = CONFIG.AVATAR ? readStored(SPRITE_KEY, JSON.parse, {}) : {};
let privOpen = false;
let calMonth = null;   // { y, m } shown on the progress screen; this month when null
let cursor = null; // data-key of the item the arrow rests on
let lastLogAt = -Infinity;
let dialogActions = {};
let backdate = 0; // days ago the next entries are logged for (0 = now); resets when you leave the screen

const $ = selector => document.querySelector(selector);
const esc = value => String(value).replace(/[&<>"']/g, c => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));
const fmt = n => n.toLocaleString('en-US');
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const ARROW = '<span class="arrow"></span>';
const WINTER = CONFIG.THEME === 'winter';
// Pixelify's digits misread (5 looks like S), so numbers inside prose use the title font.
const escDigits = value => esc(value).replace(/\d+/g, '<span class="digits">$&</span>');

// ----- shared pieces -----

function pick({ key, attrs = '', label, sub, right = '', cls = '' }) {
  return `<button class="pick ${cls}" data-key="${esc(key)}" ${attrs}>
    ${ARROW}
    <span class="pick-main">
      <span class="pick-label">${esc(label)}</span>
      ${sub ? `<span class="pick-sub">${esc(sub)}</span>` : ''}
    </span>
    ${right}
  </button>`;
}

const backButton = (to = 'home') => `<button class="box pick back" data-act="go" data-to="${to}">
  ${ARROW}<span class="back-label">BACK</span></button>`;

function regionCardInner(id, stats) {
  const region = CONFIG.REGIONS[id];
  const s = stats[id];
  const pct = (s.into / s.needed) * 100;
  return `<span class="card-band">
      <span class="card-name">${esc(region.name)}</span>
      <span class="card-level">Lv ${s.level}</span>
    </span>
    <span class="card-body" style="display:block">
      ${region.cardStreak ? '' : `<span class="card-skill">${esc(region.skill)}</span>`}
      <span class="bar" style="display:block"><span class="bar-fill" data-bar="${id}" style="width:${pct}%"></span></span>
      <span class="card-stats">
        <span>${fmt(s.into)} / ${fmt(s.needed)} XP</span>
        ${hoursText(id)}
        ${WINTER && region.cardStreak ? '' : `<span>${recentLabel}: ${s.recent}</span>`}
      </span>
    </span>`;
}

const recentLabel = CONFIG.CARD_DAYS > 1 ? `${CONFIG.CARD_DAYS} days` : 'Today';
const hoursText = id => {
  const hours = regionHours(data.log, CONFIG, id);
  return hours === null ? '' : `<span>${fmt(hours)} h</span>`;
};

// The streak on a home card: the status icon, lit once the status is reached, and the days in a row.
function streakMark(id) {
  const info = streakInfo(data.log, CONFIG, id, Date.now());
  const { status } = CONFIG.STREAKS[id];
  return `<span class="streak-mark" aria-label="${info.run} days in a row${info.statusActive ? `, ${esc(status.name)}` : ''}">${iconSvg(status.icon, !info.statusActive)}${info.run}</span>`;
}

// The lotus stands for meditation: in colour while FLOW STATE is on, grey while it is not.
const statusOn = id => streakInfo(data.log, CONFIG, id, Date.now()).statusActive;
const lotus = size => iconSvg('lotus', !statusOn('spirit'), size);
const shieldIcon = off => iconSvg(WINTER ? 'guard' : 'shield', off);

// A home card without the small print.
function leanCardInner(id, stats) {
  const region = CONFIG.REGIONS[id];
  const s = stats[id];
  return `<span class="card-band">
      <span class="card-name">${esc(region.name)}</span>
      ${region.cardStreak ? streakMark(id) : ''}
      <span class="card-level">Lv ${s.level}</span>
    </span>
    <span class="card-body lean"><span class="bar"><span class="bar-fill" data-bar="${id}" style="width:${(s.into / s.needed) * 100}%"></span></span></span>`;
}

// ----- screens -----

// "Log for" picker on the skill screens: every entry logged while it is set lands on that past day.
function dayLabel(n) {
  if (n === 0) return 'Today';
  if (n === 1) return 'Yesterday';
  return new Date(stampDaysAgo(Date.now(), n) - CONFIG.DAY_ROLLOVER_HOUR * 3600000)
    .toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}
const dayPicker = () => `<section class="box daypick${backdate ? ' past' : ''}">
    <label>Log for <select id="day-pick" aria-label="Day to log for">${
      Array.from({ length: 8 }, (_, n) => `<option value="${n}"${n === backdate ? ' selected' : ''}>${esc(dayLabel(n))}</option>`).join('')
    }</select></label>
    ${backdate ? '<p class="dim">A past day: entries and streaks count for it. Timers still log now.</p>' : ''}
  </section>`;

const daysAgoText = n => (n === 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`);

function backupNudge() {
  if (loadSyncConfig() || syncState === 'on') return '';   // already copied somewhere else
  const { daysAgo, due } = backupStatus(data, Date.now(), CONFIG);
  if (!due) return '';
  return `<section class="box menu nudge">${pick({
    key: 'nav-backup',
    attrs: 'data-act="go" data-to="settings"',
    label: 'Time to back up',
    sub: daysAgo === null ? 'No backup yet' : `Last backup: ${daysAgoText(daysAgo)}`,
  })}</section>`;
}

// locked: fogged. An `unlockable` skill opens for good once its UNLOCK button is used (data.unlocked).
const isLocked = k => !!CONFIG.REGIONS[k].locked && !(data.unlocked || []).includes(k);
const openSkills = id => CONFIG.GROUPS[id].skills.filter(k => !isLocked(k));

// A group card has no level of its own: each skill shows its level and bar right away.
function groupCardInner(id, stats) {
  const group = CONFIG.GROUPS[id];
  const skills = openSkills(id);
  const recent = skills.reduce((n, k) => n + stats[k].recent, 0);
  const rows = skills.map(k => {
    const s = stats[k];
    return `<span class="skill-row" data-region="${k}">
      <span class="skill-row-head">
        <span class="skill-row-name">${CONFIG.REGIONS[k].icon ? `<img class="skill-icon" src="${CONFIG.REGIONS[k].icon}" width="32" height="32" alt="">` : ''}${esc(CONFIG.REGIONS[k].name)}</span>
        <span class="skill-row-lv">Lv ${s.level}</span>
      </span>
      <span class="bar skill-bar"><span class="bar-fill" data-bar="${k}" style="width:${(s.into / s.needed) * 100}%"></span></span>
      ${CONFIG.HOME_LEAN ? '' : `<span class="card-stats"><span>${fmt(s.into)} / ${fmt(s.needed)} XP</span>${hoursText(k)}<span>${recentLabel}: ${s.recent}</span></span>`}
    </span>`;
  }).join('');
  return `<span class="card-band">
      <span class="card-name">${esc(group.name)}</span>
      ${CONFIG.HOME_LEAN ? '' : `<span class="card-level num">${recentLabel}: ${recent}</span>`}
    </span>
    <span class="card-body skill-rows">${rows}</span>`;
}

// ----- quests -----

const questDone = id => {
  const q = CONFIG.QUESTS.find(x => x.id === id);
  if (!q) return false;
  const p = questProgress(q, data.log, CONFIG, Date.now(), scholars());
  return p.complete || !!p.cleared;
};
const questVisible = q => !q.after || questDone(q.after);
const visibleQuests = () => CONFIG.QUESTS.filter(questVisible);
const rewardVisible = r => {
  const q = r.unlock.type === 'quest' && CONFIG.QUESTS.find(x => x.id === r.unlock.quest);
  return !q || questVisible(q);
};
// Finished quests leave the active lists and live in the Quest Log.
const activeQuests = () => visibleQuests().filter(q => !questDone(q.id));
const finishedQuests = () => CONFIG.QUESTS.filter(q => questDone(q.id));
const questColor = q => esc(q.color || q.home);
const questFor = id => activeQuests().filter(q => q.home === id);
const heroTitle = () => finishedQuests().filter(q => q.grantsTitle).map(q => q.grantsTitle).pop() || '';

function pips(p, cls = 'pip') {
  return Array.from({ length: p.target }, (_, i) => (
    `<span class="${cls}${i < p.done ? ' done' : ''}"></span>`)).join('');
}

function questOverview() {
  if (!activeQuests().length) return '';
  const now = Date.now();
  const rows = activeQuests().map(q => {
    const p = questProgress(q, data.log, CONFIG, now, scholars());
    const clear = p.complete || p.cleared;
    return `<button class="pick quest-row" data-region="${questColor(q)}" data-key="quest-${esc(q.id)}" data-act="go" data-to="${esc(q.home)}">
      ${ARROW}
      <span class="pick-main">
        <span class="quest-row-head">
          <span class="pick-label">${esc(q.title)}</span>
          ${p.stages || (WINTER && !clear) ? '' : `<span class="quest-count num${clear ? ' clear' : ''}">${clear && p.done === p.target ? 'CLEAR' : `${p.done}/${p.target}`}</span>`}
        </span>
        ${p.stages ? '' : `<span class="pick-sub">${escDigits(q.goal)}${!WINTER && q.type === 'streak' && p.streak ? ` · <span class="digits">${p.streak}</span> day streak` : ''}</span>`}
        ${p.stages ? `<span class="part-chips">${p.stages.flatMap(s => s.parts).map(part => `<span class="part-chip ${part.state}">${esc(part.label)}</span>`).join('')}</span>`
    : `<span class="pips" aria-hidden="true">${pips(p)}</span>`}
      </span>
    </button>`;
  }).join('');
  return `<section class="box menu quests-home">
    <h2 class="title quests-title">QUESTS</h2>
    ${rows}
  </section>`;
}

function questLogView() {
  const rows = finishedQuests().map(q => `<section class="box quest" data-region="${questColor(q)}">
    <h2 class="title">${esc(q.title)}</h2>
    <p class="dim">${escDigits(q.goal)}</p>
    <p class="reward-line">${escDigits(q.rewardLine || 'Quest clear!')}</p>
  </section>`).join('');
  return `
    ${backButton()}
    <section class="box"><h1 class="title">QUEST LOG</h1></section>
    ${rows || '<section class="box"><p class="dim">No finished quests yet.</p></section>'}`;
}

const runText = info => `${info.run} ${info.run === 1 ? 'day' : 'days'}`;
// Streak count, the row of days (rest days striped) and the shield, shared by quest and streak panels.
function streakBody(info, label = 'Streak') {
  const cells = streakCells(info);
  const row = cells.map(c => (
    `<span class="day${c.done ? ' done' : ''}${c.rest ? ' rest' : ''}${c.today ? ' today' : ''}"${c.rest ? ' title="Rest day"' : ''}>${c.letter}</span>`
  )).join('');
  const shield = info.shieldReady
    ? `${shieldIcon(false)}<span>Rest day shield: ready</span>`
    : `${shieldIcon(true)}<span>Shield back in ${info.shieldBackIn} ${info.shieldBackIn === 1 ? 'day' : 'days'}</span>`;
  return `${label ? `<p class="streak">${label}: ${runText(info)}</p>` : ''}
    <div class="week" style="grid-template-columns:repeat(${cells.length},1fr)" aria-label="${info.run} days in a row">${row}</div>
    <p class="dim num shield-line">${shield}</p>`;
}

function questPanel(q) {
  const p = questProgress(q, data.log, CONFIG, Date.now(), scholars());
  const done = p.complete || p.cleared;
  let body;
  if (q.type === 'streak') {
    // A streak with carried days shows its own panel; the quest then shows only what was logged in the app.
    body = streakBody(p.info, CONFIG.STREAKS[q.streak].carry ? 'Logged in a row' : 'Streak');
  } else if (q.type === 'parts') {
    // Parts recorded side by side get a grid; the single steps after them share one row.
    const button = part => `<button class="song-part ${part.state}" data-act="part" data-quest="${esc(q.id)}" data-part="${esc(part.id)}"${
      part.state === 'open' ? '' : ' disabled'} aria-label="${esc(part.label)}, ${part.state}"><span>${esc(part.label)}</span>${part.state === 'open' ? `<span>+${part.xp}</span>` : ''}</button>`;
    const grid = (parts, cls) => (parts.length ? `<div class="song-parts ${cls}">${parts.map(button).join('')}</div>` : '');
    body = p.stages.filter(s => s.parts.length > 1).map(s => grid(s.parts, '')).join('')
      + grid(p.stages.filter(s => s.parts.length === 1).flatMap(s => s.parts), 'steps');
  } else {
    const cells = Array.from({ length: p.target }, (_, i) => (
      `<span class="day${i < p.done ? ' done' : ''}">${i + 1}</span>`)).join('');
    body = `<p class="streak">${esc(q.unit || 'Done')}: ${p.done}/${p.target}</p>
    <div class="week" aria-label="${p.done} of ${p.target} ${esc(q.unit || '')}">${cells}</div>`;
  }
  const reward = q.rewardLine || 'Quest clear!';
  return `<section class="box quest" data-region="${questColor(q)}">
    <h2 class="title">QUEST: ${esc(q.title)}</h2>
    ${p.stages || (WINTER && q.type === 'roster') ? '' : `<p class="dim">${escDigits(q.goal)}</p>`}
    ${body}
    ${p.stages && !done ? '' : `<p class="reward-line${done ? '' : ' pending'}">${escDigits(reward)}</p>`}
  </section>`;
}

// The category's streak, its shield and its status. Left out while a streak quest shows the same thing.
function streakPanel(id, always = false) {
  const def = CONFIG.STREAKS[id];
  if (!def || ((WINTER || !always) && !def.carry && questFor(id).some(q => q.type === 'streak'))) return '';
  const info = streakInfo(data.log, CONFIG, id, Date.now());
  const st = def.status;
  const title = def.title || `${def.name} STREAK`;
  const status = !st ? '' : info.statusActive
    ? WINTER && title === st.name ? '' : `<p class="status-line">${iconSvg(st.icon, false, WINTER ? 2 : 3)}${esc(st.name)}</p>`
    : `<p class="dim">${escDigits(`${st.at} days in a row earns ${st.name}`)}</p>`;
  return `<section class="box quest" data-region="${esc(id)}">
    <h2 class="title">${esc(title)}${WINTER ? `: ${runText(info).toUpperCase()}` : ''}</h2>
    ${streakBody(info, WINTER ? '' : 'Streak')}
    ${status}
  </section>`;
}

const statusChips = () => Object.entries(CONFIG.STREAKS)
  .filter(([id, def]) => def.status && streakInfo(data.log, CONFIG, id, Date.now()).statusActive)
  .map(([id, def]) => `<span class="tag status" data-region="${esc(id)}">${WINTER ? '' : iconSvg(def.status.icon)}${esc(def.status.name)}</span>`)
  .join('') + privateChip();

function privateChip() {
  const tier = activeTier(priv, Date.now());
  return tier && tier.status ? `<span class="tag">${esc(tier.status)}</span>` : '';
}

// ----- the character -----

function heroSprite() {
  if (!CONFIG.AVATAR) return spriteSvg();
  const state = avatarState(CONFIG, { log: data.log, timer, priv, now: Date.now() });
  const own = sprites[state] || sprites.everyday;
  const picture = own ? `<img class="portrait" src="${esc(own)}" width="256" height="256" alt="${esc(CONFIG.CHARACTER)}">` : spriteSvg();
  return picture.replace('class="portrait"', `class="portrait" data-state="${state}"`);
}

// One <img> for the character, moved into each redraw. A new <img> paints blank until its picture is read again,
// which showed as a blink on button taps. A different picture is swapped in only once it is ready.
let portrait = null;
let wanted = '';
function keepPortrait() {
  const fresh = $('#view .portrait');
  if (!fresh) return;
  wanted = fresh.getAttribute('src');
  if (!portrait) { portrait = fresh; return; }
  for (const name of ['class', 'alt', 'data-state']) {
    if (fresh.hasAttribute(name)) portrait.setAttribute(name, fresh.getAttribute(name));
    else portrait.removeAttribute(name);
  }
  fresh.replaceWith(portrait);
  if (portrait.getAttribute('src') === wanted) return;
  const src = wanted;
  const next = new Image();
  next.src = src;
  next.decode().catch(() => {}).then(() => { if (wanted === src) portrait.setAttribute('src', src); });
}

// ----- the private tracker -----

const colorVars = () => (priv.pack.colors.length === 3 ? priv.pack.colors.map((c, i) => `--s${i + 1}:${c}`).join(';') : '');

const tierButtons = act => priv.pack.groups.map(g => `<span class="quick-label">${esc(g.name)}</span>
    <div class="tier-row">${g.tiers.map(t => `<button type="button" class="pt tier" ${act(t)}><i class="lv lv${t.level}"></i>${esc(t.label)}</button>`).join('')}</div>`).join('');

// After the pack's number of days in a row the button goes grey. Tapping it then plays the warning and leads to
// the calendar, where a day can still be filled in.
function privatePanel() {
  if (!priv) return '';
  const resting = privateStats(priv, CONFIG, Date.now()).warn;
  const open = resting || !privOpen ? '' : `${tierButtons(t => `data-act="privLog" data-tier="${esc(t.id)}"`)}
    <button class="pt quick-log" data-act="go" data-to="progress">PROGRESS</button>`;
  return `<div class="quick private" style="${colorVars()}">
    <button class="pt ${resting ? 'grey resting' : 'green'} priv-main" ${resting ? 'data-act="replay"' : `data-act="privToggle" aria-expanded="${privOpen}"`}>${priv.pack.icon ? `<img src="${priv.pack.icon}" alt="">` : ''}${esc(priv.pack.label)}</button>
    ${open}
  </div>`;
}

const dayDate = day => new Date(day * 86400000);   // read with the getUTC* methods

function progressView() {
  if (!priv) return backButton();
  const s = privateStats(priv, CONFIG, Date.now());
  const now = dayDate(s.today);
  const { y, m } = calMonth || { y: now.getUTCFullYear(), m: now.getUTCMonth() };
  const first = Date.UTC(y, m, 1) / 86400000;
  const length = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const lead = (dayDate(first).getUTCDay() + 6) % 7;   // Monday first
  let days = 0;
  let count = 0;
  const cells = Array.from({ length }, (_, i) => {
    const d = first + i;
    const hit = s.days.get(d);
    if (hit) { days++; count += hit.count; }
    const cls = hit ? `hit lv${hit.level}` : s.first !== null && d >= s.first && d < s.today ? 'clean' : '';
    return `<button class="cal-day ${cls}${d === s.today ? ' today' : ''}" data-act="privDay" data-day="${d}"${d > s.today ? ' disabled' : ''}
      aria-label="${i + 1}: ${hit ? `${hit.count} logged` : 'nothing'}">${i + 1}${hit && hit.count > 1 ? `<small>×${hit.count}</small>` : ''}</button>`;
  }).join('');
  const month = new Date(Date.UTC(y, m, 1)).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const stat = (label, n) => `<div class="box stat"><span class="stat-n num">${n}</span><span class="stat-label">${label}</span></div>`;
  return `
    ${backButton()}
    <section class="box priv-head"><h1 class="title">${esc(priv.pack.label)}</h1></section>
    <div class="stats">${stat('CLEAN DAYS NOW', s.clean === null ? '-' : s.clean)}${stat('BEST CLEAN RUN', s.clean === null ? '-' : s.best)}</div>
    <section class="box cal" style="${colorVars()}">
      <div class="cal-head"><button class="pt cal-nav" data-act="calMove" data-step="-1" aria-label="Month before">&lt;</button>
        <h2 class="title">${esc(month.toUpperCase())}</h2>
        <button class="pt cal-nav" data-act="calMove" data-step="1" aria-label="Month after">&gt;</button></div>
      <div class="cal-grid">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(w => `<span class="cal-week">${w}</span>`).join('')}
        ${'<span></span>'.repeat(lead)}${cells}</div>
      <p class="cal-sum num">${days} ${days === 1 ? 'day' : 'days'} · ${count} logged</p>
      <p class="cal-key"><i class="lv lv1"></i>LIGHT<i class="lv lv2"></i>MID<i class="lv lv3"></i>STRONG${[...s.days.values()].some(v => !v.level) ? '<i class="lv lv0"></i>?' : ''}</p>
    </section>`;
}

const savePrivate = next => {
  if (!keepStored(PRIVATE_KEY, next)) return false;
  priv = next;
  return true;
};

function logPrivate(tierId, ts = Date.now()) {
  const entry = { id: uid(), tier: tierId, ts };
  if (!savePrivate({ ...priv, log: [...priv.log, entry] })) return;
  privOpen = false;
  render();
  const s = privateStats(priv, CONFIG, Date.now());
  const day = gameDay(ts, CONFIG);
  const tier = tierOf(priv.pack, tierId);
  const tell = () => toast(`Logged: ${tier.label}${tier.status && day === s.today ? ` · ${tier.status}` : ''}`, entry.id, 5000, 'privUndo');
  // The warning comes up once a day, with the first entry of a day that keeps the run going.
  if (s.warn && priv.pack.warning && day === s.today && s.days.get(day).count === 1) sayWarning(tell);
  else tell();
}

const sayWarning = done => say(priv.pack.warning, { name: priv.pack.speaker, done });

// A text box at the foot of the screen, as in turn-based RPGs: a sentence a page, typed out letter by letter.
// A tap finishes the line, the next one moves on.
let talking = false;
function say(text, { name = '', done = () => {} } = {}) {
  if (talking) return;
  talking = true;
  const pages = text.match(/[^.!?]+[.!?]*/g).map(line => line.trim()).filter(Boolean);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const veil = document.createElement('div');
  veil.className = 'talk';
  veil.innerHTML = `<button type="button" class="talk-box" aria-label="${esc(text)}">
    ${name ? `<span class="talk-name">${esc(name)}</span>` : ''}<span class="talk-text"></span><span class="talk-next"></span></button>`;
  document.body.append(veil);
  veil.querySelector('button').focus();
  let page = 0;
  let shown = 0;
  let tick = null;
  const whole = () => shown >= pages[page].length;
  const paint = () => {
    veil.querySelector('.talk-text').textContent = pages[page].slice(0, shown);
    veil.classList.toggle('ready', whole());
  };
  const start = () => {
    shown = still ? pages[page].length : 0;
    paint();
    if (!still) tick = setInterval(() => { shown++; paint(); if (whole()) clearInterval(tick); }, 45);
  };
  veil.addEventListener('click', event => {
    event.stopPropagation();
    if (!whole()) {
      clearInterval(tick);
      shown = pages[page].length;
      paint();
    } else if (++page < pages.length) {
      start();
    } else {
      veil.remove();
      talking = false;
      done();
    }
  });
  start();
}

function dropPrivate(id) {
  if (savePrivate({ ...priv, log: priv.log.filter(e => e.id !== id) })) render();
}

// One day of the calendar: what is in it, with DEL, and the tiers to add to it (also for past days).
function openDayDialog(day) {
  const date = dayDate(day);
  const today = gameDay(Date.now(), CONFIG);
  const ts = day === today ? Date.now() : new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 20).getTime();
  const list = priv.log.filter(e => gameDay(e.ts, CONFIG) === day).sort((a, b) => a.ts - b.ts);
  const tiers = priv.pack.groups.flatMap(g => g.tiers);
  openDialog(`
    <h2 class="title">${esc(date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }))}</h2>
    ${list.map((e, i) => `<div class="roster-row"><span class="roster-name">${esc((tierOf(priv.pack, e.tier) || { label: 'Strength unknown' }).label)}</span>
      <button type="button" class="entry-del" data-dialog="del${i}">DEL</button></div>`).join('')}
    <p class="dim">Add to this day:</p>
    ${priv.pack.groups.map(g => `<span class="dim">${esc(g.name)}</span><div class="tier-row">${g.tiers.map(t =>
    `<button type="button" class="pt tier" data-dialog="add${tiers.findIndex(x => x.id === t.id)}"><i class="lv lv${t.level}"></i>${esc(t.label)}</button>`).join('')}</div>`).join('')}
    <div class="stack">${dialogButton('cancel', 'CLOSE')}</div>`, {
    ...Object.fromEntries(list.map((e, i) => [`del${i}`, () => { closeDialog(); dropPrivate(e.id); }])),
    ...Object.fromEntries(tiers.map((t, i) => [`add${i}`, () => { closeDialog(); logPrivate(t.id, ts); }])),
    cancel: closeDialog,
  });
  $('#modal').style.cssText = colorVars();
}

function openSetupDialog() {
  openDialog(`
    <h2 class="title">Setup code</h2>
    <p class="dim">Paste it here. It stays on this phone.</p>
    <textarea id="setup" rows="6" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea>
    <p class="error" id="dialog-error"></p>
    <div class="stack"><button type="submit" class="action" data-dialog="submit">${ARROW}SAVE</button>${CANCEL}</div>`, {
    submit() {
      let next;
      try {
        next = readPrivate($('#setup').value.trim());
      } catch (err) {
        $('#dialog-error').textContent = err.message;
        return;
      }
      const have = priv ? priv.log : [];
      const ids = new Set(have.map(e => e.id));
      closeDialog();
      if (savePrivate({ pack: next.pack, log: [...have, ...next.log.filter(e => !ids.has(e.id))] })) {
        render();
        toast(`${next.pack.label} is on this phone.`);
      }
    },
    cancel: closeDialog,
  });
}

async function exportPrivate() {
  const name = `${CONFIG.APP_NAME.toLowerCase()}-private-${new Date().toLocaleDateString('en-CA')}.json`;
  const file = new File([JSON.stringify(priv)], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); } catch (err) { /* closed */ }
    return;
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function privateSection() {
  if (!CONFIG.PRIVATE) return '';
  return `<section class="box stack">
      <h2 class="title">PRIVATE</h2>
      ${priv
    ? `<p class="dim">${esc(priv.pack.label)} is set up. It stays on this phone: never synced, never in a backup.</p>
      <button class="action" data-act="privExport">${ARROW}EXPORT PRIVATE LOG</button>
      <button class="action" data-act="privSetup">${ARROW}PASTE A NEW CODE</button>
      <button class="action" data-act="privRemove">${ARROW}REMOVE FROM THIS PHONE</button>`
    : `<p class="dim">Something that should stay on this phone only.</p>
      <button class="action" data-act="privSetup">${ARROW}ADD SETUP CODE</button>`}
    </section>`;
}

function characterSection() {
  if (!CONFIG.AVATAR) return '';
  const states = CONFIG.AVATAR.states.filter(st => st.id !== 'private' || priv);
  return `<section class="box stack">
      <h2 class="title">CHARACTER</h2>
      <div class="sprite-grid">${states.map(st => `<div class="sprite-slot">
        <button class="sprite-pick" data-act="spriteAdd" data-state="${st.id}" aria-label="Choose a picture">
          ${sprites[st.id] ? `<img src="${esc(sprites[st.id])}" alt="">` : '<span class="sprite-empty">+</span>'}</button>
        <span class="sprite-name">${esc(st.label || priv.pack.label)}</span>
        ${sprites[st.id] ? `<button class="text-link" data-act="spriteRemove" data-state="${st.id}">REMOVE</button>` : ''}
      </div>`).join('')}</div>
    </section>`;
}

// Turns a generated picture (big square pixels on a plain background) into a small see-through sprite.
function cutOut(image) {
  const N = 128;
  const S = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const big = canvas.getContext('2d', { willReadFrequently: true });
  const scale = S / Math.max(image.width, image.height);
  const w = image.width * scale;
  const h = image.height * scale;
  big.imageSmoothingEnabled = false;
  big.drawImage(image, (S - w) / 2, (S - h) / 2, w, h);
  const src = big.getImageData(0, 0, S, S).data;
  const c = S / N;
  const px = new Uint8ClampedArray(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      for (let k = 0; k < 4; k++) {
        const values = [];
        for (let dy = c / 4; dy < c - c / 4; dy++) {
          for (let dx = c / 4; dx < c - c / 4; dx++) values.push(src[((y * c + dy) * S + x * c + dx) * 4 + k]);
        }
        values.sort((a, b) => a - b);
        px[(y * N + x) * 4 + k] = values[values.length >> 1];
      }
    }
  }
  const at = (i, k) => px[i * 4 + k];
  const around = i => [i % N ? i - 1 : -1, i % N < N - 1 ? i + 1 : -1, i - N, i + N].filter(j => j >= 0 && j < N * N);
  const edge = [];
  for (let n = 0; n < N; n++) edge.push(n, N * (N - 1) + n, n * N, n * N + N - 1);
  const gone = new Uint8Array(N * N);
  const seeThrough = edge.filter(i => at(i, 3) < 128).length > edge.length / 2;
  if (seeThrough) {
    for (let i = 0; i < N * N; i++) gone[i] = at(i, 3) < 128 ? 1 : 0;
  } else {
    const bg = [0, 1, 2].map(k => edge.map(i => at(i, k)).sort((a, b) => a - b)[edge.length >> 1]);
    const near = i => Math.hypot(at(i, 0) - bg[0], at(i, 1) - bg[1], at(i, 2) - bg[2]) < 42;
    const queue = [...edge];
    while (queue.length) {
      const i = queue.pop();
      if (gone[i] || !near(i)) continue;
      gone[i] = 1;
      queue.push(...around(i));
    }
    // the soft grey glow these pictures have around the outline
    const grey = i => {
      const rgb = [at(i, 0), at(i, 1), at(i, 2)];
      const light = (rgb[0] + rgb[1] + rgb[2]) / 3;
      return Math.max(...rgb) - Math.min(...rgb) < 30 && light > 38 && light < 165;
    };
    for (let pass = 0; pass < 4; pass++) {
      const glow = [];
      for (let i = 0; i < N * N; i++) if (!gone[i] && grey(i) && around(i).some(j => gone[j])) glow.push(i);
      for (const i of glow) gone[i] = 1;
    }
    const seen = Uint8Array.from(gone);   // loose specks
    for (let i = 0; i < N * N; i++) {
      if (seen[i]) continue;
      const part = [i];
      seen[i] = 1;
      for (let n = 0; n < part.length; n++) {
        for (const j of around(part[n])) if (!seen[j]) { seen[j] = 1; part.push(j); }
      }
      if (part.length < 6) for (const j of part) gone[j] = 1;
    }
  }
  for (let i = 0; i < N * N; i++) px[i * 4 + 3] = gone[i] ? 0 : 255;
  canvas.width = canvas.height = N;
  canvas.getContext('2d').putImageData(new ImageData(px, N, N), 0, 0);
  return canvas.toDataURL('image/png');
}

function pickSprite(state) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.onchange = () => {
    const file = input.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const next = { ...sprites, [state]: cutOut(image) };
      URL.revokeObjectURL(url);
      if (!keepStored(SPRITE_KEY, next)) return;
      sprites = next;
      render();
      toast('Sprite saved.');
    };
    image.onerror = () => { URL.revokeObjectURL(url); toast('Could not read that picture.'); };
    image.src = url;
  };
  input.click();
}

function todayXp() {
  const scores = scoreLog(data.log, CONFIG);
  const today = gameDay(Date.now(), CONFIG);
  return data.log.reduce((sum, e) => (gameDay(e.ts, CONFIG) === today ? sum + (scores.get(e.id) || 0) : sum), 0);
}
const warmedToday = () => {
  const today = gameDay(Date.now(), CONFIG);
  return data.log.some(e => findAction(CONFIG, e.region, e.action)?.boost && gameDay(e.ts, CONFIG) === today);
};

// The big button on the winter home screen. MEDITATE opens a pop-up that logs a finished sit in one tap;
// the timer is one tap further.
function quickPanel() {
  const def = CONFIG.QUICK_SIT;
  if (!def) return '';
  if (timer && timer.region === def.region && def.actions.includes(timer.action)) return timerBar();
  return `<div class="quick" data-region="${def.region}">
    <button class="pt teal quick-main" data-act="sit" aria-haspopup="dialog">${lotus()}${esc(def.label)}</button>
  </div>`;
}

function openSitDialog() {
  const def = CONFIG.QUICK_SIT;
  // The kind picked last time is picked already.
  const last = data.log.filter(e => e.region === def.region && def.actions.includes(e.action)).sort((a, b) => b.ts - a.ts)[0];
  let kind = last ? last.action : def.actions[0];
  const action = () => findAction(CONFIG, def.region, kind);
  const lengths = action().choices;
  const button = (name, label, cls = '', extra = '') => `<button type="button" class="pt ${cls}" data-dialog="${name}"${extra}>${label}</button>`;
  const handlers = {
    cancel: closeDialog,
    toTimer: () => show(true),
    toLog: () => show(false),
    // The full form, for a sit that started earlier or needs a note.
    earlier: () => openChoiceDialog(def.region, action()),
    open: () => begin(0),
  };
  const begin = length => {
    closeDialog();
    if (timer) toast('A timer is already running.');
    else startTimer(def.region, action(), length);
  };
  const show = timing => { $('#sit-timer').hidden = !timing; $('#sit-log').hidden = timing; };
  def.actions.forEach(id => {
    handlers[`kind-${id}`] = () => {
      kind = id;
      for (const k of def.actions) {
        const el = $(`[data-dialog="kind-${k}"]`);
        el.classList.toggle('black', k === id);
        el.setAttribute('aria-pressed', k === id);
      }
    };
  });
  lengths.forEach(m => {
    handlers[`log-${m}`] = () => { closeDialog(); logEntry(def.region, kind, { minutes: m }); };
  });
  def.minutes.forEach(m => {
    handlers[`timer-${m}`] = () => begin(m);
  });
  openDialog(`
    <h2 class="title">${esc(def.label)}</h2>
    <div class="quick-row">${def.actions.map(id => {
    const a = findAction(CONFIG, def.region, id);
    return button(`kind-${id}`, `${esc(a.label.replace(/ sesh$/i, '').toUpperCase())}<small>+${a.perHour / 60} XP/MIN</small>`,
      `quick-kind${kind === id ? ' black' : ''}`, ` aria-pressed="${kind === id}"`);
  }).join('')}</div>
    <div class="sit" id="sit-log">
      <span class="quick-label">I SAT FOR (MIN)</span>
      <div class="quick-times">${lengths.map(m => button(`log-${m}`, m, 'sit-done green')).join('')}${button('earlier', 'EARLIER', 'sit-done sit-more')}</div>
      ${button('toTimer', 'START A TIMER INSTEAD', 'quick-log')}
    </div>
    <div class="sit" id="sit-timer" hidden>
      <span class="quick-label">START A TIMER (MIN)</span>
      <div class="quick-times">${def.minutes.map(m => button(`timer-${m}`, m, 'quick-time', ' data-audio')).join('')}${button('open', 'OPEN', 'quick-time')}</div>
      ${button('toLog', 'I ALREADY SAT', 'quick-log')}
    </div>
    <div class="stack">${CANCEL}</div>`, handlers);
}

const navLinks = () => [
  { to: 'quests', label: 'Quest Log', short: 'QUESTS', icon: 'scroll' },
  { to: 'history', label: 'History', short: 'HISTORY', icon: 'hourglass' },
  ...(CONFIG.REWARDS.length ? [{ to: 'vault', label: 'Reward Vault', short: 'VAULT', icon: 'chest' }] : []),
  { to: 'settings', label: 'Settings', short: 'SETUP', icon: 'gear' },
];

const TILE_ICONS = { fortune: () => iconSvg('coins'), spirit: () => lotus() };

// Winter home: the character stands in the mountain scene, then the big button, quests, tiles and a dock.
function winterHomeView(stats) {
  const tiles = CONFIG.HOME.filter(id => !CONFIG.GROUPS[id]).map(id => {
    const region = CONFIG.REGIONS[id];
    const s = stats[id];
    return `<button class="box pick tile" data-region="${id}" data-act="go" data-to="${id}" aria-label="Open ${esc(region.name)}">
      ${TILE_ICONS[id] ? TILE_ICONS[id]() : ''}
      <span class="tile-name">${esc(region.name)}</span>
      <span class="tile-level">Lv ${s.level}${region.cardStreak && !questFor(id).some(q => q.type === 'streak') ? ` · ${runText(streakInfo(data.log, CONFIG, id, Date.now()))}` : ''}</span>
      <span class="bar"><span class="bar-fill" data-bar="${id}" style="width:${(s.into / s.needed) * 100}%"></span></span>
    </button>`;
  }).join('');
  const groups = CONFIG.HOME.filter(id => CONFIG.GROUPS[id]).map(id => `
    <button class="box pick card home-card" data-region="${id}" data-act="go" data-to="${id}" aria-label="Open ${esc(CONFIG.GROUPS[id].name)}">
      ${groupCardInner(id, stats)}
    </button>`).join('');
  return `
    <section class="scene">${heroSprite()}<div class="box nametag snow"><h1 class="hero-name">${esc(CONFIG.CHARACTER)}</h1>
      ${heroTitle() ? `<p class="hero-rank">${esc(heroTitle().toUpperCase())}</p>` : ''}
      <div class="chips">${statusChips()}${warmedToday() ? '<span class="tag">WARMED +20%</span>' : ''}<span class="tag">TODAY +${fmt(todayXp())}</span></div></div></section>
    ${backupNudge()}
    ${quickPanel()}
    ${privatePanel()}
    ${questOverview()}
    <div class="tiles">${tiles}</div>
    ${groups}
    <nav class="dock">${navLinks().map(n => `<button class="pt" data-act="go" data-to="${n.to}" aria-label="${n.label}">${iconSvg(n.icon)}${n.short}</button>`).join('')}</nav>
    <p class="version num" id="sync-line">${esc(CONFIG.APP_NAME)} v${esc(CONFIG.VERSION)} · ${syncLabel()}</p>`;
}

function homeView(_route, stats) {
  if (WINTER) return winterHomeView(stats);
  const cards = CONFIG.HOME.map(id => `
    <button class="box pick card" data-region="${id}" data-act="go" data-to="${id}" aria-label="Open ${esc((CONFIG.GROUPS[id] || CONFIG.REGIONS[id]).name)}">
      ${CONFIG.GROUPS[id] ? groupCardInner(id, stats) : CONFIG.HOME_LEAN ? leanCardInner(id, stats) : regionCardInner(id, stats)}
    </button>`).join('');
  return `
    <section class="box hero">${spriteSvg()}<div class="hero-info"><h1 class="hero-name">${esc(CONFIG.CHARACTER)}</h1>
      ${heroTitle() ? `<p class="hero-rank">${esc(heroTitle().toUpperCase())}</p>` : ''}
      <div class="chips">${statusChips()}${warmedToday() ? '<span class="tag">WARMED +20%</span>' : ''}<span class="tag">TODAY +${fmt(todayXp())}</span></div></div></section>
    ${backupNudge()}
    ${questOverview()}
    ${cards}
    <nav class="box menu">
      ${pick({ key: 'nav-quests', attrs: 'data-act="go" data-to="quests"', label: 'Quest Log', right: `<span class="pick-xp">${finishedQuests().length}</span>` })}
      ${pick({ key: 'nav-history', attrs: 'data-act="go" data-to="history"', label: 'History' })}
      ${CONFIG.REWARDS.length ? pick({ key: 'nav-vault', attrs: 'data-act="go" data-to="vault"', label: 'Reward Vault' }) : ''}
      ${pick({ key: 'nav-settings', attrs: 'data-act="go" data-to="settings"', label: 'Settings' })}
    </nav>
    <p class="version num" id="sync-line">${esc(CONFIG.APP_NAME)} v${esc(CONFIG.VERSION)} · ${syncLabel()}</p>`;
}

const xpText = a => (a.session ? `+${a.xp}/${a.xp + a.bonus}` : a.choices ? `+${a.perHour / 60}/min` : a.perHour ? `+${a.perHour}/hr` : `+${a.xp}`);
// The game day the next entry lands on (today, or the day picked in "Log for").
const logDay = () => gameDay(stampDaysAgo(Date.now(), backdate), CONFIG);
// A oncePerDay action already logged that day is shown done and can't be tapped again.
const doneForDay = (id, a) => a.oncePerDay && data.log.some(e => e.region === id && e.action === a.id && gameDay(e.ts, CONFIG) === logDay());
const actionPick = (id, a) => {
  const done = doneForDay(id, a);
  return pick({
    key: `log-${a.id}-${id}`,
    attrs: `data-act="log" data-region-id="${id}" data-action="${a.id}"${done ? ' disabled' : ''}`,
    label: a.label,
    sub: done ? a.doneSub || a.sub : a.sub,
    right: `<span class="pick-xp">${xpText(a)}</span>`,
  });
};

// Mastery: every skill is open at once, each with its bar and its actions.
const combosFor = id => (CONFIG.COMBOS || []).filter(c => c.home === id);
const comboRate = c => c.writes.reduce((sum, w) => sum + findAction(CONFIG, w.region, w.action).perHour, 0);
const comboXp = c => c.writes.reduce((sum, w) => sum + findAction(CONFIG, w.region, w.action).xp, 0);
const comboPicks = id => {
  const list = combosFor(id);
  if (!list.length) return '';
  return `<section class="box menu combos"${WINTER ? ` data-region="${esc(id)}"` : ''}>${list.map(c => pick({
    key: `combo-${c.id}`,
    attrs: `data-act="combo" data-id="${esc(c.id)}"`,
    label: c.label,
    sub: c.sub,
    right: `<span class="pick-xp">+${c.checklist ? `${comboXp(c)} XP` : `${comboRate(c)}/hr`}</span>`,
  })).join('')}</section>`;
};

// GEAR: rewards with `gear: <skill>` show in that skill's drop-down; locked art until unlocked.
function gearRow(skill) {
  const items = rewardStates(data.log, data.claimed, CONFIG, scholars()).filter(r => r.gear === skill && r.art);
  if (!items.length) return '';
  return `<span class="gear"><span class="gear-label">GEAR</span><span class="gear-items">${items.map(r =>
    `<img class="gear-art" src="${r.state === 'locked' ? r.artLocked : r.art}" alt="${esc(r.title)}${r.state === 'locked' ? ' (locked)' : ''}">`).join('')}</span></span>`;
}

const openFolds = new Set();   // skills unfolded on the Mastery screen; all folded on entry

function groupView(id, stats) {
  const group = CONFIG.GROUPS[id];
  const skills = group.skills.map(k => {
    const region = CONFIG.REGIONS[k];
    if (isLocked(k)) return '';
    const open = openFolds.has(k);
    return `<section class="box card card-static skill-card" data-region="${k}">
      <button class="fold" data-act="fold" data-id="${k}" aria-expanded="${open}">${regionCardInner(k, stats)}</button>
      ${open ? `<span class="card-actions">${region.actions.filter(a => !a.hidden).map(a => actionPick(k, a)).join('')}</span>` : ''}
      ${open ? gearRow(k) : ''}
    </section>`;
  }).join('');
  const locked = group.skills.filter(k => isLocked(k) && !CONFIG.REGIONS[k].unlockable);
  const unlockable = group.skills.filter(k => isLocked(k) && CONFIG.REGIONS[k].unlockable);
  return `
    ${backButton()}
    <section class="box group-head" data-region="${id}"><h1 class="title">${esc(group.name)}</h1></section>
    ${questFor(id).map(questPanel).join('')}
    ${dayPicker()}
    ${songbook && CONFIG.SONGBOOK.home === id ? songbook.link() : ''}
    ${comboPicks(id)}
    ${skills}
    ${locked.length ? `<section class="box fogged locked-line">
      <span class="pick-label">${locked.map(k => esc(CONFIG.REGIONS[k].skill)).join(' · ')}</span>
      <span class="fog-tag">LOCKED</span></section>` : ''}
    ${unlockable.map(k => `<section class="box menu fogged">${pick({
      key: `unlock-${k}`, attrs: `data-act="unlock" data-id="${esc(k)}"`, label: `UNLOCK ${CONFIG.REGIONS[k].name}`,
      sub: 'Opens for good', right: '<span class="fog-tag">LOCKED</span>' })}</section>`).join('')}
    ${streakPanel(id)}`;
}

function regionView(id, stats) {
  const region = CONFIG.REGIONS[id];
  // A region whose actions are all logged elsewhere (Fortune: calendar sync and the roster) has nothing to backdate.
  const loggable = region.actions.some(a => !a.hidden);
  const shown = region.actions.filter(a => !a.hidden);
  const sets = (region.sets || []).map(set => `<section class="box menu" data-region="${id}">
      <h2 class="title set-head">${set.icon === 'lotus' ? lotus() : iconSvg(set.icon)}${esc(set.label)}</h2>
      ${shown.filter(a => a.set === set.id).map(a => actionPick(id, a)).join('')}
    </section>`).join('');
  // The streak quest and the streak panel say the same thing, so only one of them is on the screen, on top.
  const quests = questFor(id);
  const first = WINTER && region.cardStreak ? quests.filter(q => q.type === 'streak') : [];
  return `
    ${backButton()}
    ${first.map(questPanel).join('')}
    ${region.cardStreak ? streakPanel(id, true) : ''}
    <section class="box card card-static" data-region="${id}">${regionCardInner(id, stats)}</section>
    ${loggable ? dayPicker() : ''}
    ${sets}
    <section class="box menu"${WINTER ? ` data-region="${id}"` : ''}>${id === CONFIG.ROSTER_REGION ? pick({
      key: 'nav-scholars', attrs: 'data-act="go" data-to="scholars"', label: 'Scholars',
      sub: 'Roster, recruit, remove', right: WINTER && quests.some(q => q.type === 'roster') ? '' : `<span class="pick-xp">${scholars().length}</span>` }) : ''}${shown.filter(a => !a.set).map(a => actionPick(id, a) + (a.idea ? workingOnPick(id) : '')).join('')}</section>
    ${region.ideas ? ideasPanel(id) : ''}
    ${quests.filter(q => !first.includes(q)).map(questPanel).join('')}
    ${region.cardStreak ? '' : streakPanel(id)}`;
}

// ----- ideas pipeline (TikTok Studio) -----

let showFulfilled = false;
// The idea being worked on, while it is still open. Record, edit and post attach to it.
const currentIdea = id => ideaList(data.log, CONFIG, id).find(i => i.id === data.workingOn && !i.fulfilled) || null;

const workingOnPick = id => {
  const idea = currentIdea(id);
  return pick({
    key: `choose-${id}`, attrs: `data-act="chooseIdea" data-id="${esc(id)}"`, label: 'Choose idea',
    sub: `Working on: ${idea ? idea.title : 'none'}`,
  });
};

const ideaRow = (id, i) => `<div class="idea-row${i.id === data.workingOn && !i.fulfilled ? ' current' : ''}" data-region="${esc(id)}">
    <div class="entry-main">
      <div class="entry-label">${esc(i.title)}</div>
      ${i.rubric ? `<div class="dim">${esc(i.rubric)}</div>` : ''}
    </div>
    <span class="rep" aria-label="${i.pips.filter(p => p.done).map(p => p.letter).join(' ') || 'nothing yet'}">${
      i.pips.map(p => `<span class="rep-pip${p.done ? ' done' : ''}">${p.letter}</span>`).join('')}</span>
  </div>`;

function ideasPanel(id) {
  const list = ideaList(data.log, CONFIG, id);
  const open = list.filter(i => !i.fulfilled);
  const done = list.filter(i => i.fulfilled);
  return `<section class="box ideas" data-region="${esc(id)}">
    <h2 class="title">IDEAS · ${open.length}</h2>
    <div class="idea-list">${open.map(i => ideaRow(id, i)).join('') || '<p class="dim">No open ideas. Tap New idea.</p>'}</div>
    <button class="action" data-act="toggleFulfilled" aria-expanded="${showFulfilled}">${ARROW}FULFILLED IDEAS · ${done.length}</button>
    ${showFulfilled ? `<div class="idea-list">${done.slice().reverse().map(i => ideaRow(id, i)).join('') || '<p class="dim">None yet.</p>'}</div>` : ''}
  </section>`;
}

function formatWhen(ts) {
  return new Date(ts).toLocaleString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const techLabel = e => cap((findAction(CONFIG, e.region, e.action) || {}).noun || 'technique');

const entryLabel = e => {
  const action = findAction(CONFIG, e.region, e.action);
  return action ? action.logged || action.label : (CONFIG.RETIRED || {})[`${e.region}.${e.action}`] || e.action;
};

// What a studio session or a finished song part says about itself.
const RESULTS = { success: 'Success', notyet: 'Not yet' };
function entryDetail(e) {
  const quest = e.quest && CONFIG.QUESTS.find(q => q.id === e.quest);
  const part = quest && quest.stages && quest.stages.flatMap(s => s.parts).find(p => p.id === e.part);
  return [
    e.tag, e.song, RESULTS[e.result],
    quest && `${quest.title}: ${part ? part.label : e.part}`,
  ].filter(Boolean).join(' · ');
}

function historyView() {
  const scores = scoreLog(data.log, CONFIG);
  const ideaTitles = new Map(data.log.filter(e => e.title).map(e => [e.id, e.title]));
  // Rows of retired actions (old sleep and routine entries) stay in the data but are not listed.
  const listed = data.log.filter(e => !findAction(CONFIG, e.region, e.action)?.status);
  const rows = listed.sort((a, b) => b.ts - a.ts).map(e => `
    <div class="entry" data-region="${esc(e.region)}">
      <div class="entry-main">
        <div class="entry-label">${esc(entryLabel(e))}</div>
        ${e.technique ? `<div class="dim">${esc(techLabel(e))}: ${esc(e.technique)}</div>` : ''}
        ${e.title ? `<div class="dim">Idea: ${esc(e.title)}</div>` : ''}
        ${e.ideaId && ideaTitles.has(e.ideaId) ? `<div class="dim">For: ${esc(ideaTitles.get(e.ideaId))}</div>` : ''}
        ${entryDetail(e) ? `<div class="dim">${escDigits(entryDetail(e))}</div>` : ''}
        ${e.note ? `<div class="dim">"${esc(e.note)}"</div>` : ''}
        <div class="dim num">${esc(formatWhen(e.ts))}${e.minutes ? ` · ${e.minutes} min` : ''}</div>
      </div>
      <span class="entry-xp">+${scores.get(e.id)}</span>
      <button class="entry-del" data-act="delete" data-id="${esc(e.id)}" aria-label="Delete ${esc(entryLabel(e))}">DEL</button>
    </div>`).join('');
  return `
    ${backButton()}
    <section class="box"><h1 class="title">HISTORY</h1></section>
    <section class="box history">${rows || '<p class="dim" style="padding:10px">Nothing logged yet.</p>'}</section>`;
}

// The Scholars roster is on only when the config has ROSTER_REGION and SCHOLARS.
const scholars = () => (Array.isArray(data.scholars) ? data.scholars : CONFIG.SCHOLARS || []);

function scholarsView() {
  const recruit = findAction(CONFIG, CONFIG.ROSTER_REGION, 'recruit');
  const rows = scholars().map((name, i) => `<div class="roster-row" data-region="${CONFIG.ROSTER_REGION}">
      <span class="roster-name">${esc(name)}</span>
      <button class="entry-del" data-act="unenroll" data-id="${i}" aria-label="Remove ${esc(name)}">DEL</button>
    </div>`).join('');
  return `
    ${backButton(CONFIG.ROSTER_REGION)}
    <section class="box" data-region="${CONFIG.ROSTER_REGION}"><h1 class="title">SCHOLARS · ${scholars().length}</h1></section>
    <section class="box menu" data-region="${CONFIG.ROSTER_REGION}">${pick({
      key: 'recruit', attrs: 'data-act="recruitDialog"', label: 'Recruit new Scholar',
      sub: 'Adds them to the roster', right: `<span class="pick-xp">+${recruit.xp}</span>` })}</section>
    <section class="box history">${rows || '<p class="dim">No Scholars yet.</p>'}</section>
    <p class="dim version">Retention (+100 a Scholar) is checked on the 1st of each month.</p>`;
}

function vaultView() {
  const rows = rewardStates(data.log, data.claimed, CONFIG, scholars()).filter(rewardVisible).map(r => {
    const foot = {
      locked: '<span class="tag">LOCKED</span>',
      unlocked: `<button class="action" data-act="claim" data-id="${esc(r.id)}">${ARROW}MARK CLAIMED</button>`,
      claimed: '<span class="tag">CLAIMED</span>',
    }[r.state];
    return `<section class="box reward ${r.state}">
      ${r.art ? `<img class="reward-art" src="${r.state === 'locked' ? r.artLocked : r.art}" alt="${esc(r.title)}">` : ''}
      <h2 class="reward-title">${esc(r.title)}</h2>
      <p class="dim">${esc(r.requirement)}</p>
      ${foot}
    </section>`;
  }).join('');
  return `
    ${backButton()}
    <section class="box"><h1 class="title">REWARD VAULT</h1></section>
    ${rows}`;
}

function settingsView() {
  const { daysAgo } = backupStatus(data, Date.now(), CONFIG);
  const lastBackup = daysAgo === null ? 'never' : daysAgoText(daysAgo);
  return `
    ${backButton()}
    <section class="box"><h1 class="title">SETTINGS</h1></section>
    <section class="box stack">
      <h2 class="title">BACKUP</h2>
      <p class="dim">iOS can clear app storage. Export now and then, and keep the file in iCloud Drive or Files.</p>
      <p class="dim num">${fmt(data.log.length)} ${data.log.length === 1 ? 'entry' : 'entries'} on this device.</p>
      <p class="dim num">Cloud sync: ${syncLabel()}</p>
      <p class="dim num">Last backup: ${lastBackup}</p>
      <button class="action" data-act="export">${ARROW}EXPORT BACKUP</button>
      <button class="action" data-act="import">${ARROW}IMPORT BACKUP</button>
    </section>
    ${syncSection()}
    ${characterSection()}
    ${privateSection()}
    <p class="version num">${esc(CONFIG.APP_NAME)} v${esc(CONFIG.VERSION)}</p>`;
}

// Private sync for the app outside Claude. Inside Claude the artifact database does the job.
function syncSection() {
  if (window.claude) return '';
  const config = loadSyncConfig();
  return `<section class="box stack">
      <h2 class="title">SYNC</h2>
      ${config
    ? `<p class="dim">Connected to your Google Sheet. ${syncError ? esc(syncError) : ''}</p>
      <button class="action" data-act="syncNow">${ARROW}SYNC NOW</button>
      <button class="action" data-act="syncOff">${ARROW}DISCONNECT</button>`
    : `<p class="dim">Keeps your log in your own Google Sheet, so your devices match.</p>
      <button class="action" data-act="syncDialog">${ARROW}CONNECT</button>`}
    </section>`;
}

// ----- render -----

function currentRoute() {
  const route = location.hash.slice(1);
  const screens = ['history', 'settings', 'quests', ...(CONFIG.REWARDS.length ? ['vault'] : []), ...(CONFIG.ROSTER_REGION ? ['scholars'] : []), ...(priv ? ['progress'] : [])];
  if (songbook && (route === 'songs' || route.startsWith('song/'))) return route.split('/')[0];
  return CONFIG.HOME.includes(route) || screens.includes(route) ? route : 'home';
}

function render() {
  const stats = regionStats(data.log, CONFIG, Date.now());
  const route = currentRoute();
  const views = { home: homeView, history: historyView, vault: vaultView, settings: settingsView, scholars: scholarsView, quests: questLogView, progress: progressView, ...songbook?.views };
  const view = views[route] || (CONFIG.GROUPS[route] ? groupView : regionView);
  // The winter home screen shows a running sit inside the big button's place, not on top of the scene.
  const inPlace = WINTER && route === 'home' && timer && CONFIG.QUICK_SIT?.actions.includes(timer.action) && timer.region === CONFIG.QUICK_SIT.region;
  $('#view').innerHTML = (inPlace ? '' : timerBar()) + view(route, stats);
  keepPortrait();
  const front = $('#fall-front');   // a few flakes in front of the character, on the home scene only
  if (front) front.hidden = route !== 'home';
  if (cursor) document.querySelector(`[data-key="${CSS.escape(cursor)}"]`)?.classList.add('is-cursor');
  return stats;
}

function animateBar(regionId, fromPct) {
  const fill = document.querySelector(`[data-bar="${regionId}"]`);
  if (!fill) return;
  const toWidth = fill.style.width;
  fill.style.transition = 'none';
  fill.style.width = `${fromPct}%`;
  void fill.offsetWidth;
  fill.style.transition = '';
  fill.style.width = toWidth;
}

let toastTimer;
function toast(message, undoId = null, ms = undoId ? 5000 : 2200, undoAct = 'undo') {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(message)}</span>${
    undoId ? `<button class="toast-undo" data-act="${undoAct}" data-id="${esc(undoId)}">UNDO</button>` : ''}`;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms);
}

let levelTimer;
function showLevelUp(regionId, level) {
  const el = $('#levelup');
  el.dataset.region = regionId;
  el.innerHTML = `<p class="levelup-title">LEVEL UP!</p>
    <p class="levelup-sub">${esc(CONFIG.REGIONS[regionId].name)}<br>Lv ${level}</p>
    <p class="levelup-hint">Tap to continue</p>`;
  el.hidden = false;
  clearTimeout(levelTimer);
  levelTimer = setTimeout(() => { el.hidden = true; }, 3200);
}

// ----- data changes -----

// Removes an entry and, for a combo, the entries logged with it.
function dropEntry(d, id) {
  const target = d.log.find(e => e.id === id);
  d.log = d.log.filter(e => e.id !== id && !(target && target.link && e.link === target.link));
  return d;
}

// Applies a change, and undoes it if it could not be saved.
function commit(change) {
  const before = data;
  data = change(structuredClone(data));
  if (store.save(data)) {
    syncOut(before, data);
    return true;
  }
  data = before;
  toast('Could not save. Export a backup and free up storage.');
  return false;
}

function logEntry(regionId, actionId, extra = {}) {
  const action = findAction(CONFIG, regionId, actionId);
  const before = regionStats(data.log, CONFIG, Date.now())[regionId];
  const entry = { id: uid(), region: regionId, action: actionId, ts: stampDaysAgo(Date.now(), backdate), ...stageExtra(regionId, action), ...extra };
  const clearedBefore = new Set(finishedQuests().map(q => q.id));
  if (!commit(d => {
    d.log.push(entry);
    if (action.fulfils && entry.ideaId) delete d.workingOn;   // posted: the idea is fulfilled, nothing is selected
    return d;
  })) return;

  const after = render()[regionId];
  const earned = scoreLog(data.log, CONFIG).get(entry.id);
  const cleared = finishedQuests().filter(q => !clearedBefore.has(q.id));
  const daysBack = gameDay(Date.now(), CONFIG) - gameDay(entry.ts, CONFIG);
  const what = action.part ? entryDetail(entry) : entryLabel(entry);
  toast(`+${earned} XP: ${what}${daysBack > 0 ? ` (${dayLabel(daysBack)})` : ''}${cleared.map(q => ` · QUEST CLEAR: ${q.title}${q.rewardXp ? ` +${q.rewardXp} XP` : ''}`).join('')}`, entry.id);
  if (after.level > before.level) showLevelUp(regionId, after.level);
  else animateBar(regionId, (before.into / before.needed) * 100);
}

// A stage action (record, edit, post) belongs to the idea being worked on, if there is one.
const stageExtra = (regionId, action) => {
  const idea = action.stage && currentIdea(regionId);
  return idea ? { ideaId: idea.id } : {};
};

// ----- dialogs -----

function openDialog(html, actions) {
  const modal = $('#modal');
  dialogActions = actions;
  modal.innerHTML = `<form novalidate>${html}</form>`;
  if (!modal.open) modal.showModal();
}

function closeDialog() {
  dialogActions = {};
  $('#modal').close();
}

const dialogButton = (name, label) => `<button type="button" class="action" data-dialog="${name}">${ARROW}${label}</button>`;
const CANCEL = dialogButton('cancel', 'CANCEL');
const noteField = value => `<label>How it went (optional)
    <input id="note" maxlength="140" autocomplete="off" value="${esc(value)}"></label>`;
const noteValue = () => {
  const note = $('#note').value.trim();
  return note ? { note } : {};
};

function openNoteDialog(regionId, action) {
  openDialog(`
    <h2 class="title">${esc(action.label)}</h2>
    <p class="dim num">+${action.xp} XP</p>
    ${noteField('')}
    <div class="stack">
      <button type="submit" class="action" data-dialog="submit" autofocus>${ARROW}LOG</button>
      ${CANCEL}
    </div>`, {
    submit() {
      const extra = noteValue();
      closeDialog();
      logEntry(regionId, action.id, extra);
    },
    cancel: closeDialog,
  });
}

function openTechniqueDialog(regionId, action, name = '', note = '') {
  const noun = action.noun || 'technique';
  openDialog(`
    <h2 class="title">${esc(action.label)}</h2>
    <p class="dim num">+${action.xp} XP, once per ${noun}</p>
    ${action.info ? `<p class="dim">${esc(action.info)}</p>` : ''}
    <label>${cap(noun)} name
      <input id="technique" maxlength="60" autocomplete="off" autofocus value="${esc(name)}"></label>
    <p class="error" id="dialog-error"></p>
    ${noteField(note)}
    <div class="stack">
      <button type="submit" class="action" data-dialog="submit">${ARROW}LOG</button>
      ${CANCEL}
    </div>`, {
    submit() {
      const technique = $('#technique').value.trim().replace(/\s+/g, ' ');
      if (!technique) {
        $('#dialog-error').textContent = `Enter a ${noun} name.`;
        return;
      }
      if (techniqueTaken(data.log, CONFIG, technique, regionId, action.id)) {
        if (!action.fallback) {
          $('#dialog-error').textContent = `"${technique}" is already logged. Each ${noun} pays once.`;
          return;
        }
        openDuplicateDialog(regionId, action, technique, $('#note').value);
        return;
      }
      const extra = { technique, ...noteValue() };
      closeDialog();
      logEntry(regionId, action.id, extra);
    },
    cancel: closeDialog,
  });
}

function openDuplicateDialog(regionId, action, technique, note) {
  const fallback = findAction(CONFIG, regionId, action.fallback);
  openDialog(`
    <h2 class="title">Already learned</h2>
    <p>"${esc(technique)}" has already earned its new technique XP. Log it as a regular ${esc(fallback.label.toLowerCase())} for +${fallback.xp} XP?</p>
    <div class="stack">
      <button type="submit" class="action" data-dialog="submit">${ARROW}LOG +${fallback.xp} XP</button>
      ${dialogButton('back', 'BACK')}
    </div>`, {
    submit() {
      const trimmed = note.trim();
      closeDialog();
      logEntry(regionId, fallback.id, { technique, ...(trimmed ? { note: trimmed } : {}) });
    },
    back: () => openTechniqueDialog(regionId, action, technique, note),
  });
}

function openConfirm(title, text, yesLabel, onYes) {
  openDialog(`
    <h2 class="title">${esc(title)}</h2>
    <p>${esc(text)}</p>
    <div class="stack">
      <button type="submit" class="action" data-dialog="submit">${ARROW}${esc(yesLabel)}</button>
      ${dialogButton('cancel', 'NO')}
    </div>`, {
    submit() {
      closeDialog();
      onYes();
    },
    cancel: closeDialog,
  });
}

// ----- timer -----

// A running timer survives closing the app: it is just a start time on disk.
const TIMER_KEY = KEY('timer');
const loadTimer = () => {
  try { return JSON.parse(localStorage.getItem(TIMER_KEY)) || null; } catch (err) { return null; }
};
const keepTimer = t => {
  try { t ? localStorage.setItem(TIMER_KEY, JSON.stringify(t)) : localStorage.removeItem(TIMER_KEY); } catch (err) { /* timer stays in memory */ }
  timer = t;
};
const saveTimer = t => {
  keepTimer(t);
  if (cloud) cloudWrite(c => c.doc('meta/timer').set({ timer: t }), () => enqueueFlag('timer'));
  else enqueueFlag('timer');
};
let timer = loadTimer();
const clock = ms => {
  const t = Math.max(0, Math.floor(ms / 1000));
  const pad = n => String(n).padStart(2, '0');
  return `${pad(Math.floor(t / 3600))}:${pad(Math.floor(t / 60) % 60)}:${pad(t % 60)}`;
};

function timerBar() {
  const action = timer && findAction(CONFIG, timer.region, timer.action);
  if (!action) return '';
  return `<section class="box timer" data-region="${esc(timer.region)}">
    <p class="dim">${esc(action.label)}${timer.song ? `: ${esc(timer.song)}` : ''}${timer.length ? escDigits(`, ${timer.length} min`) : ''}</p>
    <p class="timer-clock" id="timer-clock">${timerText()}</p>
    ${timer.length ? `<p class="dim timer-hint">${esc(bellHint())}</p>` : ''}
    <div class="stack">
      <button class="action" data-act="timerStop">${ARROW}STOP AND LOG</button>
      <button class="action" data-act="timerCancel">${ARROW}CANCEL TIMER</button>
    </div>
  </section>`;
}

// A countdown shows what is left (rounded up, so it starts on the full length), the others what has passed.
const timerEnd = () => timer.start + timer.length * 60000;
const timerText = () => (timer.length ? clock(Math.max(0, timerEnd() - Date.now()) + 999) : clock(Date.now() - timer.start));

// The bell. A page can only make sound after a tap, so the audio is opened when the timer starts.
let audio = null;
let wakeLock = null;
function openAudio() {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    audio.resume();
  } catch (err) { audio = null; }
}
function ringBell() {
  if (!audio) return;
  // Without this an iPhone on silent stays silent. Set only for the bell, so music playing earlier is left alone.
  if (navigator.audioSession) navigator.audioSession.type = 'playback';
  audio.resume();
  for (const delay of [0, 1.4, 2.8]) {
    for (const [hz, gain] of [[528, .35], [1056, .12], [1584, .05]]) {
      const tone = audio.createOscillator();
      const vol = audio.createGain();
      const at = audio.currentTime + delay;
      tone.frequency.value = hz;
      vol.gain.setValueAtTime(gain, at);
      vol.gain.exponentialRampToValueAtTime(.001, at + 2.4);
      tone.connect(vol).connect(audio.destination);
      tone.start(at);
      tone.stop(at + 2.5);
    }
  }
  setTimeout(() => { if (navigator.audioSession) navigator.audioSession.type = 'auto'; }, 6000);
}
// Keeps the screen on while a countdown runs, where the phone allows it.
async function keepAwake() {
  if (!timer?.length || document.hidden || (wakeLock && !wakeLock.released)) return;
  try { wakeLock = await navigator.wakeLock.request('screen'); } catch (err) { wakeLock = null; }
  const hint = $('.timer-hint');
  if (hint) hint.textContent = bellHint();
}
const letSleep = () => { wakeLock?.release().catch(() => {}); wakeLock = null; };
const bellHint = () => {
  if (!audio) return 'No bell this time, the app was reopened. The sit still logs itself.';
  if (wakeLock && !wakeLock.released) return 'The screen stays on for the bell. Lock it or leave the app and there is no bell, but the time still counts.';
  return 'Keep this screen on for the bell. If it locks there is no bell, but the time still counts.';
};

// A countdown that reached zero logs itself, dated at the moment it ended, even if that was while the app was closed.
// The id comes from the start time, so two devices finishing the same sit make one entry.
function finishTimer() {
  const { region, action, start, length } = timer;
  const end = timerEnd();
  const id = `sit-${start}`;
  const late = Date.now() - end > 5000;
  saveTimer(null);
  letSleep();
  if (data.log.some(e => e.id === id)) { render(); return; }
  if (!late) ringBell();
  logEntry(region, action, { id, minutes: length, ts: end });
}

function tickTimer() {
  if (!timer) return;
  if (timer.length && Date.now() >= timerEnd() && !$('#modal').open) { finishTimer(); return; }
  const el = $('#timer-clock');
  if (el) el.textContent = timerText();
}
setInterval(tickTimer, 1000);

// length: minutes to count down from. Left out, the timer counts up until stopped.
function startTimer(regionId, action, length = 0, song = '') {
  saveTimer({ region: regionId, action: action.id, start: Date.now(), ...(length ? { length } : {}), ...(song ? { song } : {}) });
  if (length) openAudio();
  closeDialog();
  render();
  keepAwake();
}

// Optional start and end times, for sessions logged late (a dead phone, a missed timer).
// Filled in, they replace the minutes, and the entry is dated at the end time.
// New idea: a title (unique, any case) and an optional rubric, suggested from earlier ones.
function openIdeaDialog(regionId, action) {
  openDialog(`
    <h2 class="title">${esc(action.label)}</h2>
    <p class="dim num">+${action.xp} XP</p>
    <label>Title <input id="idea-title" maxlength="80" autocomplete="off" autofocus></label>
    <label>Rubric (optional) <input id="idea-rubric" maxlength="40" autocomplete="off" list="rubrics"></label>
    <datalist id="rubrics">${rubricList(data.log).map(r => `<option value="${esc(r)}">`).join('')}</datalist>
    <p class="error" id="dialog-error"></p>
    <div class="stack">
      <button type="submit" class="action" data-dialog="submit">${ARROW}ADD IDEA</button>
      ${CANCEL}
    </div>`, {
    submit() {
      const title = $('#idea-title').value.trim().replace(/\s+/g, ' ');
      const rubric = $('#idea-rubric').value.trim().replace(/\s+/g, ' ');
      if (!title) { $('#dialog-error').textContent = 'Enter a title.'; return; }
      if (ideaTitleTaken(data.log, CONFIG, regionId, title)) { $('#dialog-error').textContent = `"${title}" is already an idea.`; return; }
      closeDialog();
      logEntry(regionId, action.id, { title, ...(rubric ? { rubric } : {}) });
    },
    cancel: closeDialog,
  });
}

function openChooseIdeaDialog(regionId) {
  const open = ideaList(data.log, CONFIG, regionId).filter(i => !i.fulfilled);
  const set = value => () => {
    closeDialog();
    if (commit(d => { if (value) d.workingOn = value; else delete d.workingOn; return d; })) render();
  };
  const handlers = { none: set(null), cancel: closeDialog };
  const buttons = open.map((i, n) => {
    handlers[`i${n}`] = set(i.id);
    return `<button type="button" class="action choice" data-dialog="i${n}">${ARROW}<span>${esc(i.title)}</span></button>`;
  }).join('');
  openDialog(`
    <h2 class="title">Choose idea</h2>
    <p class="dim">Record, edit and post mark this idea. Posting fulfils it.</p>
    <div class="stack">${buttons}${dialogButton('none', 'NONE')}</div>
    <div class="stack">${CANCEL}</div>`, handlers);
}

// Record a video: which skill it features. A featured skill also gets its bonus entry, linked to the record
// entry so undo and delete take both.
function openFeatureDialog(regionId, action) {
  const f = action.feature;
  const bonus = r => findAction(CONFIG, r, f.action);
  const handlers = { cancel: closeDialog, none() { closeDialog(); logEntry(regionId, action.id); } };
  const buttons = f.regions.map(r => {
    handlers[r] = () => { closeDialog(); logFeatured(regionId, action, r); };
    return `<button type="button" class="action choice" data-dialog="${esc(r)}">${ARROW}<span>${esc(CONFIG.REGIONS[r].name)}</span><span class="choice-xp">+${bonus(r).xp} XP</span></button>`;
  }).join('');
  openDialog(`
    <h2 class="title">${esc(action.label)}</h2>
    <p class="dim num">+${action.xp} XP</p>
    <p class="dim">Does the video feature a skill? That skill gets XP too.</p>
    <div class="stack">${dialogButton('none', 'NO SKILL')}${buttons}</div>
    <div class="stack">${CANCEL}</div>`, handlers);
}

function logFeatured(regionId, action, featured) {
  const ts = stampDaysAgo(Date.now(), backdate);
  const link = uid();
  const entries = [
    { id: uid(), region: regionId, action: action.id, ts, link, ...stageExtra(regionId, action) },
    { id: uid(), region: featured, action: action.feature.action, ts, link },
  ];
  logGroup(entries, `${action.label} + ${findAction(CONFIG, featured, action.feature.action).label}`, ts);
}

// Length chips: each tap adds to the length, so 30 + 30 is an hour. RESET clears it.
const DURATIONS = [5, 10, 15, 30, 45, 60];
const durationChips = () => `<div class="dur">${
  DURATIONS.map(m => `<button type="button" class="action dur-chip" data-dialog="dur${m}">+${m === 60 ? '1 HR' : m}</button>`).join('')
}<button type="button" class="action dur-chip" data-dialog="durReset">RESET</button></div>`;
const durationHandlers = (add, reset) => ({ ...Object.fromEntries(DURATIONS.map(m => [`dur${m}`, () => add(m)])), durReset: reset });

// Optional start time as two selects (a native time input clipped its minutes on the pixel font).
// Blank = it finished just now.
const pad2 = n => String(n).padStart(2, '0');
const timeOptions = count => `<option value="">--</option>${Array.from({ length: count }, (_, n) => `<option value="${n}">${pad2(n)}</option>`).join('')}`;
const timeFields = () => `<div class="when-row"><span class="when-label">Started at<span class="dim when-hint">Blank = just now</span></span>
    <select id="t-sh" aria-label="Start hour">${timeOptions(24)}</select>
    <span class="when-colon">:</span>
    <select id="t-sm" aria-label="Start minute">${timeOptions(60)}</select>
  </div>`;

// null when no start is picked, { error } when unusable, otherwise { ts }: the entry is dated at start + length
// (when it finished), never in the future.
function readStart(minutes) {
  const h = $('#t-sh').value;
  const m = $('#t-sm').value;
  if (h === '' && m === '') return null;
  if (h === '') return { error: 'Pick the start hour too.' };
  // The start falls on the game day picked in "Log for": hours before the rollover are the night after it.
  const now = Date.now();
  const day = new Date(now - CONFIG.DAY_ROLLOVER_HOUR * 3600000);
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate() - backdate + (Number(h) < CONFIG.DAY_ROLLOVER_HOUR ? 1 : 0), Number(h), Number(m || 0));
  if (start.getTime() > now + 60000) start.setDate(start.getDate() - 1); // not in the future, so a day earlier
  return { ts: Math.min(start.getTime() + (minutes || 0) * 60000, Date.now()) };
}

// A studio session: what it was, how long, which song. The result buttons log it.
function openSessionDialog(regionId, action) {
  const sessions = data.log.filter(e => e.region === regionId && e.action === action.id).sort((a, b) => b.ts - a.ts);
  const current = activeQuests().find(q => q.type === 'parts' && q.region === regionId);
  const songs = [...new Map([...CONFIG.QUESTS.filter(q => q.color === regionId).map(q => q.title), ...sessions.map(e => e.song)]
    .filter(Boolean).map(s => [s.toLowerCase(), s])).values()];
  const picked = sessions[0]?.song || current?.title || '';
  const ADD_NEW = '+new';
  const STEP = 30;
  let tag = '';
  let minutes = 60;
  const show = () => {
    $('#step-value').textContent = `${minutes / 60} h`;
    for (const el of document.querySelectorAll('.tag-btn')) el.setAttribute('aria-pressed', String(el.textContent === tag));
  };
  const step = by => () => { minutes = Math.max(STEP, Math.min(720, minutes + by)); show(); };
  const log = result => () => {
    if (!tag) { $('#dialog-error').textContent = `Pick ${action.tags.slice(0, -1).join(', ')} or ${action.tags.at(-1)}.`; return; }
    const adding = $('#song').value === ADD_NEW;
    const typed = (adding ? $('#song-new') : $('#song')).value.trim().replace(/\s+/g, ' ');
    const song = songs.find(s => s.toLowerCase() === typed.toLowerCase()) || typed;
    if (adding && !song) { $('#dialog-error').textContent = 'Enter the song name.'; return; }
    const extra = { tag, result, ...(song ? { song } : {}), minutes, ...noteValue() };
    closeDialog();
    logEntry(regionId, action.id, extra);
  };
  const resultButton = (name, label, xp) => `<button type="button" class="action choice" data-dialog="${name}">${ARROW}<span>${label}</span><span class="choice-xp">+${xp} XP</span></button>`;
  openDialog(`
    <h2 class="title">Studio session</h2>
    <div class="tag-row">${action.tags.map((t, i) => `<button type="button" class="tag-btn" data-dialog="tag${i}" aria-pressed="false">${esc(t)}</button>`).join('')}</div>
    <div class="stepper">
      <button type="button" class="action step" data-dialog="minus" aria-label="Less">-</button>
      <span class="stepper-value num" id="step-value"></span>
      <button type="button" class="action step" data-dialog="plus" aria-label="More">+</button>
    </div>
    <label>Song (optional)
      <select id="song"><option value="">No song</option>${songs.map(s =>
    `<option value="${esc(s)}"${s.toLowerCase() === picked.toLowerCase() ? ' selected' : ''}>${esc(s)}</option>`).join('')}<option value="${ADD_NEW}">+ Add new</option></select></label>
    <label id="song-new-row" hidden>Song name
      <input id="song-new" maxlength="60" autocomplete="off"></label>
    ${noteField('')}
    <p class="error" id="dialog-error"></p>
    <div class="stack">
      ${resultButton('success', 'SUCCESS', action.xp + action.bonus)}
      ${resultButton('notyet', 'NOT YET', action.xp)}
      ${CANCEL}
    </div>`, {
    ...Object.fromEntries(action.tags.map((t, i) => [`tag${i}`, () => { tag = t; $('#dialog-error').textContent = ''; show(); }])),
    minus: step(-STEP), plus: step(STEP),
    success: log('success'), notyet: log('notyet'),
    cancel: closeDialog,
  });
  $('#song').addEventListener('change', () => {
    $('#song-new-row').hidden = $('#song').value !== ADD_NEW;
    if ($('#song').value === ADD_NEW) $('#song-new').focus();
  });
  show();
}

// Ticks survive closing the dialog, until the entry is logged or the game day ends.
function openChecklistDialog({ id: name, title, xp, checklist, log }) {
  const key = KEY(`checklist.${name}`);
  const today = gameDay(Date.now(), CONFIG);
  const done = new Set();
  try {
    const kept = JSON.parse(localStorage.getItem(key));
    if (kept && kept.day === today) kept.done.forEach(i => done.add(i));
  } catch (err) { /* none kept */ }
  const keep = () => {
    try { localStorage.setItem(key, JSON.stringify({ day: today, done: [...done] })); } catch (err) { /* memory only */ }
  };
  const handlers = {
    submit() {
      done.clear();
      keep();
      closeDialog();
      log();
    },
    cancel: closeDialog,
  };
  let i = 0;
  const steps = checklist.map((section, n) => `${section.title ? `<h3 class="check-head">${n + 1}. ${esc(section.title)}</h3>` : ''}${section.items.map(item => {
    const id = i++;
    handlers[`c${id}`] = () => {
      if (!done.delete(id)) done.add(id);
      $(`[data-dialog="c${id}"]`).setAttribute('aria-pressed', done.has(id));
      keep();
    };
    return `<button type="button" class="check-row" data-dialog="c${id}" aria-pressed="${done.has(id)}"><span>${esc(item)}</span></button>`;
  }).join('')}`).join('');
  openDialog(`
    <h2 class="title">${esc(title)}</h2>
    <p class="dim num">+${xp} XP</p>
    <div class="checklist">${steps}</div>
    <div class="stack">
      <button type="submit" class="action" data-dialog="submit">${ARROW}LOG</button>
      ${CANCEL}
    </div>`, handlers);
}

// Fixed lengths, no timer (meditation): one button per length, each shows its XP.
function openChoiceDialog(regionId, action) {
  const perMinute = action.perHour / 60;
  const handlers = { cancel: closeDialog };
  const buttons = action.choices.map(m => {
    handlers[`m${m}`] = () => {
      const range = readStart(m);
      if (range && range.error) { $('#dialog-error').textContent = range.error; return; }
      const extra = { ...noteValue(), ...range };
      closeDialog();
      logEntry(regionId, action.id, { minutes: m, ...extra });
    };
    return `<button type="button" class="action choice" data-dialog="m${m}">${ARROW}<span>${m} MIN</span><span class="choice-xp">+${Math.round(perMinute * m)} XP</span></button>`;
  }).join('');
  openDialog(`
    <h2 class="title">${esc(action.label)}</h2>
    ${timeFields()}
    ${noteField('')}
    <p class="error" id="dialog-error"></p>
    <div class="stack">${buttons}</div>
    <div class="stack">${CANCEL}</div>`, handlers);
}

// A flat session that may have started earlier (banya, yoga).
function openWhenDialog(regionId, action) {
  openDialog(`
    <h2 class="title">${esc(action.label)}</h2>
    ${timeFields()}
    ${noteField('')}
    <p class="error" id="dialog-error"></p>
    <div class="stack">
      <button type="submit" class="action choice" data-dialog="submit">${ARROW}<span>LOG</span><span class="choice-xp">+${action.xp} XP</span></button>
      ${CANCEL}
    </div>`, {
    submit() {
      const range = readStart(0);
      if (range && range.error) { $('#dialog-error').textContent = range.error; return; }
      const extra = { ...noteValue(), ...range };
      closeDialog();
      logEntry(regionId, action.id, extra);
    },
    cancel: closeDialog,
  });
}

// song: the song being practiced, kept on the entry.
function openTimedDialog(regionId, action, song = '') {
  if (timer) {
    toast('A timer is already running.');
    return;
  }
  const perHour = !!action.perHour;
  const min = action.minMinutes || 1;
  const askMinutes = perHour || !!action.minMinutes;
  openDialog(`
    <h2 class="title">${esc(action.label)}</h2>
    ${song ? `<p>${esc(song)}</p>` : ''}
    <p class="dim num">${perHour ? `${action.perHour} XP an hour` : `+${action.xp} XP${action.minMinutes ? `, ${action.minMinutes} min or more` : ''}`}</p>
    <div class="stack">
      <button type="button" class="action" data-dialog="start">${ARROW}START TIMER</button>
    </div>
    <label>Length in minutes
      <input id="minutes" type="number" inputmode="numeric" min="${min}" max="720" autocomplete="off"></label>
    ${durationChips()}
    ${timeFields()}
    <p class="error" id="dialog-error"></p>
    ${noteField('')}
    <div class="stack">
      <button type="submit" class="action" data-dialog="submit">${ARROW}${askMinutes ? 'LOG MINUTES' : 'LOG WITHOUT TIMER'}</button>
      ${CANCEL}
    </div>`, {
    start: () => startTimer(regionId, action, 0, song),
    ...durationHandlers(
      m => { const el = $('#minutes'); el.value = Math.min(720, (Math.round(Number(el.value)) || 0) + m); },
      () => { $('#minutes').value = ''; },
    ),
    submit() {
      const extra = noteValue();
      const minutes = Math.round(Number($('#minutes').value)) || 0;
      if (askMinutes && !(minutes >= min)) {
        $('#dialog-error').textContent = min > 1 ? `Needs ${min} minutes or more, or start the timer.` : 'Enter the length, or start the timer.';
        return;
      }
      const range = readStart(minutes);
      if (range && range.error) {
        $('#dialog-error').textContent = range.error;
        return;
      }
      if (minutes > 0) extra.minutes = minutes;
      if (range) extra.ts = range.ts;
      if (song) extra.song = song;
      closeDialog();
      logEntry(regionId, action.id, extra);
    },
    cancel: closeDialog,
  });
}

// ----- stepper dialogs (minutes or hours with + and -) and combos -----

// XP these entries would earn right now, warm-up boost included.
function previewXp(parts, minutes) {
  const now = Date.now();
  const temp = parts.map(p => ({ id: `preview-${p.region}`, region: p.region, action: p.action, ts: now, minutes }));
  const scores = scoreLog([...data.log, ...temp], CONFIG);
  return temp.reduce((sum, t) => sum + (scores.get(t.id) || 0), 0);
}

function openStepperDialog({ title, sub, stepper, preview, onLog }) {
  const max = stepper.max || 720;
  let minutes = stepper.start || stepper.min;
  let fresh = true; // the first chip tap replaces the default length, later ones add to it
  const show = m => (stepper.unit === 'hours' && m >= 60 ? (m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`) : `${m} min`);
  const refresh = () => {
    $('#step-value').textContent = show(minutes);
    $('#step-xp').textContent = `+${preview(minutes)} XP`;
  };
  const set = m => { minutes = Math.max(0, Math.min(max, m)); refresh(); };
  openDialog(`
    <h2 class="title">${esc(title)}</h2>
    <p class="dim">${esc(sub)}</p>
    <div class="stepper">
      <button type="button" class="action step" data-dialog="minus" aria-label="Less">-</button>
      <span class="stepper-value num" id="step-value"></span>
      <button type="button" class="action step" data-dialog="plus" aria-label="More">+</button>
    </div>
    <p class="dim num stepper-xp" id="step-xp"></p>
    ${durationChips()}
    ${timeFields()}
    <p class="error" id="dialog-error"></p>
    ${noteField('')}
    <div class="stack">
      <button type="submit" class="action" data-dialog="submit">${ARROW}LOG</button>
      ${CANCEL}
    </div>`, {
    minus() { fresh = false; set(Math.max(stepper.min, minutes - stepper.step)); },
    plus() { fresh = false; set(minutes + stepper.step); },
    ...durationHandlers(
      m => { set(fresh ? m : minutes + m); fresh = false; },
      () => { fresh = false; set(0); },
    ),
    submit() {
      const extra = noteValue();
      if (minutes < stepper.min) {
        $('#dialog-error').textContent = `Needs ${stepper.min} minutes or more.`;
        return;
      }
      const range = readStart(minutes);
      if (range && range.error) {
        $('#dialog-error').textContent = range.error;
        return;
      }
      closeDialog();
      onLog(minutes, range ? { ...extra, ts: range.ts } : extra);
    },
    cancel: closeDialog,
  });
  refresh();
}

function openActionStepper(regionId, action) {
  openStepperDialog({
    title: action.label,
    sub: `${action.perHour} XP an hour`,
    stepper: action.stepper,
    preview: m => previewXp([{ region: regionId, action: action.id }], m),
    onLog: (minutes, extra) => logEntry(regionId, action.id, { minutes, ...extra }),
  });
}

function openComboDialog(combo) {
  openStepperDialog({
    title: combo.label,
    sub: combo.sub,
    stepper: combo.stepper,
    preview: m => previewXp(combo.writes, m),
    onLog: (minutes, extra) => logCombo(combo, minutes, extra),
  });
}

// One entry per skill, sharing a `link` so undo and delete take them together.
function logCombo(combo, minutes, extra) {
  const ts = stampDaysAgo(Date.now(), backdate);
  const link = uid();
  const entries = combo.writes.map(w => ({ id: uid(), region: w.region, action: w.action, ts, minutes, link, ...extra }));
  logGroup(entries, combo.label, ts);
}

// Logs linked entries as one change: one toast, one undo.
function logGroup(entries, label, ts) {
  const regions = entries.map(e => e.region);
  const before = regionStats(data.log, CONFIG, ts);
  if (!commit(d => { d.log.push(...entries); return d; })) return;
  const after = render();
  const scores = scoreLog(data.log, CONFIG);
  const earned = entries.reduce((sum, e) => sum + scores.get(e.id), 0);
  toast(`+${earned} XP: ${label}`, entries[0].id);
  const up = regions.find(r => after[r].level > before[r].level);
  if (up) showLevelUp(up, after[up].level);
  else regions.forEach(r => animateBar(r, (before[r].into / before[r].needed) * 100));
}

// ----- the sky: time of day (CONFIG.SKY) -----

function showSky() {
  if (!WINTER || !CONFIG.SKY || document.hidden) return;
  const root = document.documentElement;
  root.dataset.sky = skyPhase(Date.now(), CONFIG.SKY);
  const color = getComputedStyle(root).getPropertyValue('--sky').trim();
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.content = color;
}

if (WINTER && CONFIG.SKY) {
  document.body.insertAdjacentHTML('afterbegin', `<div id="sky" aria-hidden="true"><i class="orb">${
    iconSvg('sun').replace('class="', 'class="sun ')}${iconSvg('moon').replace('class="', 'class="moon ')}</i><i class="clouds"></i></div>`);
  setInterval(showSky, 60000);
}

// ----- cloud sync -----

// When the page runs as a Claude artifact it has a shared database, and anywhere else
// it can be connected to a private Google Sheet (js/sync.js), so the phone and the
// computer see the same log. With neither, everything lives in localStorage.
// The shared copy is the source of truth once on:
// each entry is one document in `log`, claimed rewards and backup time are in
// `meta/state`, and a running timer is in `meta/timer`.
let cloud = null;
let syncState = 'loading';   // loading | on | device | waiting
let writeQueue = Promise.resolve();
let syncError = '';

const SYNC_KEY = KEY('sync');
function loadSyncConfig() {
  try { return JSON.parse(localStorage.getItem(SYNC_KEY)) || null; } catch (err) { return null; }
}
// Set after the first successful connect. Only then are offline changes to claimed rewards,
// the roster and the timer pushed, so a fresh device never overwrites them with its blanks.
const SYNCED_KEY = KEY('synced');
const hasSynced = () => { try { return !!localStorage.getItem(SYNCED_KEY); } catch (err) { return false; } };

// Changes made while the cloud is out of reach wait here (in localStorage, so they survive
// a closed app) and go up on the next connect or app resume. { set: {id: entry}, del: [id] }
const QUEUE_KEY = KEY('pending');
function readQueue() {
  try { return JSON.parse(localStorage.getItem(QUEUE_KEY)) || { set: {}, del: [] }; } catch (err) { return { set: {}, del: [] }; }
}
function writeQueueStore(q) {
  try { localStorage.setItem(QUEUE_KEY, JSON.stringify(q)); } catch (err) { /* memory only */ }
}
let pending = readQueue();
const pendingCount = () => Object.keys(pending.set).length + pending.del.length + (pending.meta ? 1 : 0) + (pending.timer ? 1 : 0) + Object.keys(pending.songs || {}).length;
// A change to meta/state or the timer that could not be sent: the current value goes up later.
function enqueueFlag(name) {
  if (!hasSynced()) return;
  pending[name] = true;
  writeQueueStore(pending);
  syncState = 'waiting';
  updateSyncLine();
}
function enqueue(kind, e) {
  if (kind === 'set') { pending.set[e.id] = e; pending.del = pending.del.filter(id => id !== e.id); }
  else { delete pending.set[e]; if (!pending.del.includes(e)) pending.del.push(e); }
  writeQueueStore(pending);
  syncState = 'waiting';
  updateSyncLine();
}

// A song waiting to go up: its current version is sent later, or its removal when it is gone.
function enqueueSong(id) {
  pending.songs = { ...pending.songs, [id]: true };
  writeQueueStore(pending);
  syncState = 'waiting';
  updateSyncLine();
}
const songWrite = id => ({ path: `songs/${id}`, data: data.songs?.[id] ?? null });
const sendWrite = (db, w) => (db.batch ? db.batch([w]) : w.data ? db.doc(w.path).set(w.data) : db.doc(w.path).delete());

function syncLabel() {
  if (syncState === 'loading') return 'LOADING';
  if (pendingCount()) return `${pendingCount()} WAITING TO SYNC`;
  return syncState === 'on' ? 'SYNCED' : 'THIS DEVICE ONLY';
}
function updateSyncLine() {
  const el = document.getElementById('sync-line');
  if (el) el.textContent = `${CONFIG.APP_NAME} v${CONFIG.VERSION} · ${syncLabel()}`;
}

function cloudWrite(job, onFail = () => {}) {
  writeQueue = writeQueue.then(() => job(cloud)).catch(() => {
    onFail();
    toast('Saved on this device. It syncs when the connection is back.');
  });
}

function syncOut(before, after) {
  const had = new Set(before.log.map(e => e.id));
  const has = new Set(after.log.map(e => e.id));
  const added = after.log.filter(e => !had.has(e.id));
  const removed = before.log.filter(e => !has.has(e.id)).map(e => e.id);
  const meta = JSON.stringify(before.claimed) !== JSON.stringify(after.claimed) || before.lastBackupAt !== after.lastBackupAt
    || JSON.stringify(before.scholars) !== JSON.stringify(after.scholars)
    || JSON.stringify(before.unlocked) !== JSON.stringify(after.unlocked) || before.workingOn !== after.workingOn;
  const keep = () => {
    for (const e of added) enqueue('set', e);
    for (const id of removed) enqueue('del', id);
  };
  const songs = changedSongs(before.songs, after.songs);
  if (!cloud) {
    keep();
    songs.forEach(enqueueSong);
    if (meta) enqueueFlag('meta');
    return;
  }
  if (cloud.batch) {   // one request for the whole change, so linked entries travel together
    const writes = [...added.map(e => ({ path: `log/${e.id}`, data: e })), ...removed.map(id => ({ path: `log/${id}`, data: null }))];
    if (writes.length) cloudWrite(c => c.batch(writes), keep);
  } else {
    for (const e of added) cloudWrite(c => c.doc(`log/${e.id}`).set(e), () => enqueue('set', e));
    for (const id of removed) cloudWrite(c => c.doc(`log/${id}`).delete(), () => enqueue('del', id));
  }
  for (const id of songs) { const w = songWrite(id); cloudWrite(c => sendWrite(c, w), () => enqueueSong(id)); }
  if (meta) cloudWrite(c => c.doc('meta/state').set(metaDoc(after)), () => enqueueFlag('meta'));
}

// Sends everything waiting in the queue. Throws if the cloud refuses, keeping the rest queued.
async function flushQueue(db) {
  if (db.batch) {
    const sets = Object.values(pending.set);
    const dels = [...pending.del];
    await db.batch([...sets.map(e => ({ path: `log/${e.id}`, data: e })), ...dels.map(id => ({ path: `log/${id}`, data: null }))]);
    for (const e of sets) if (pending.set[e.id] === e) delete pending.set[e.id];
    pending.del = pending.del.filter(id => !dels.includes(id));
    writeQueueStore(pending);
  }
  for (const id of Object.keys(pending.set)) {
    await db.doc(`log/${id}`).set(pending.set[id]);
    delete pending.set[id];
    writeQueueStore(pending);
  }
  while (pending.del.length) {
    await db.doc(`log/${pending.del[0]}`).delete();
    pending.del.shift();
    writeQueueStore(pending);
  }
  for (const id of Object.keys(pending.songs || {})) {
    const w = songWrite(id);
    await sendWrite(db, w);
    if (JSON.stringify(songWrite(id)) === JSON.stringify(w)) delete pending.songs[id];
    writeQueueStore(pending);
  }
  if (pending.meta) {
    await db.doc('meta/state').set(metaDoc(data));
    delete pending.meta;
    writeQueueStore(pending);
  }
  if (pending.timer) {
    await db.doc('meta/timer').set({ timer });
    delete pending.timer;
    writeQueueStore(pending);
  }
}

// Cloud copy wins, plus anything still queued on this device.
function adoptCloudLog(docs) {
  const log = docs.filter(e => !pending.del.includes(e.id));
  const ids = new Set(log.map(e => e.id));
  for (const e of Object.values(pending.set)) if (!ids.has(e.id)) log.push(e);
  data = { ...data, log };
  store.save(data);
}

const hasUnlocks = Object.values(CONFIG.REGIONS).some(r => r.unlockable);
const hasIdeas = Object.values(CONFIG.REGIONS).some(r => r.ideas);
const metaDoc = d => ({
  seeded: true, claimed: d.claimed, lastBackupAt: d.lastBackupAt || null,
  ...(CONFIG.ROSTER_REGION ? { scholars: Array.isArray(d.scholars) ? d.scholars : CONFIG.SCHOLARS } : {}),
  ...(hasUnlocks ? { unlocked: d.unlocked || [] } : {}),
  ...(hasIdeas ? { workingOn: d.workingOn || null } : {}),
});

let subscribed = false;
let connecting = false;
let unsubscribe = [];

async function openDb() {
  const fromClaude = await window.claude?.use?.('db');
  if (fromClaude) return fromClaude;
  const config = loadSyncConfig();
  return config ? sheetDb(config) : null;
}

async function startSync() {
  if (connecting) return;
  connecting = true;
  try {
    const db = cloud || await openDb();
    if (!db) {
      syncState = 'device';
      return;
    }
    // First run on the cloud: upload what this device already has, once.
    const meta = await db.doc('meta/state').get();
    if (!meta.exists) {
      const writes = [...data.log.map(e => ({ path: `log/${e.id}`, data: e })), ...Object.keys(data.songs || {}).map(songWrite)];
      if (db.batch) await db.batch(writes);
      else for (const w of writes) await db.doc(w.path).set(w.data);
      await db.doc('meta/state').set(metaDoc(data));
      delete pending.meta;
    }
    await flushQueue(db);
    cloud = db;
    syncState = 'on';
    syncError = '';
    try { localStorage.setItem(SYNCED_KEY, '1'); } catch (err) { /* memory only */ }
    if (!subscribed) {
      subscribed = true;
      unsubscribe = [
        db.collection('log').onSnapshot(snap => {
          if (snap.metadata?.fromCache && snap.empty) return;
          adoptCloudLog(snap.docs.map(d => d.data()));
          render();
        }, () => { syncState = 'device'; subscribed = false; updateSyncLine(); }),
        ...(songbook ? [db.collection('songs').onSnapshot(snap => {
          if (snap.metadata?.fromCache && snap.empty) return;
          data = { ...data, songs: adoptSongs(data.songs, snap.docs.map(d => d.data()), pending.songs) };
          store.save(data);
          render();
        })] : []),
        db.doc('meta/state').onSnapshot(snap => {
          const m = snap.data();
          if (!m || pending.meta) return;
          data = { ...data, claimed: m.claimed || {} };
          if (Array.isArray(m.scholars)) data.scholars = m.scholars;
          if (Array.isArray(m.unlocked)) data.unlocked = m.unlocked;
          if (typeof m.workingOn === 'string') data.workingOn = m.workingOn; else delete data.workingOn;
          if (Number.isFinite(m.lastBackupAt)) data.lastBackupAt = m.lastBackupAt; else delete data.lastBackupAt;
          store.save(data);
          render();
        }),
        db.doc('meta/timer').onSnapshot(snap => {
          if (pending.timer) return;
          keepTimer(snap.data()?.timer || null);
          render();
        }),
      ];
    }
  } catch (err) {
    syncState = pendingCount() ? 'waiting' : 'device';
    syncError = err.message || 'Sync failed.';
  } finally {
    connecting = false;
    render();
  }
}

// Coming back to the app: send what waited, then pull the cloud log in case a listener slept.
async function resync() {
  if (!cloud) return startSync();
  try {
    await flushQueue(cloud);
    const snap = await cloud.collection('log').get();
    adoptCloudLog(snap.docs.map(d => d.data()));
    syncState = 'on';
    syncError = '';
  } catch (err) {
    syncState = 'device';
    syncError = err.message || 'Sync failed.';
  }
  if (!$('#modal').open) render(); else updateSyncLine();
}

function disconnectSync() {
  for (const stop of unsubscribe) if (typeof stop === 'function') stop();
  unsubscribe = [];
  subscribed = false;
  cloud = null;
  syncState = 'device';
  syncError = '';
  pending = { set: {}, del: [] };
  writeQueueStore(pending);
  try {
    localStorage.removeItem(SYNC_KEY);
    localStorage.removeItem(SYNCED_KEY);
  } catch (err) { /* nothing stored */ }
}

function openSyncDialog(url = '', key = '') {
  openDialog(`
    <h2 class="title">Connect sync</h2>
    <p class="dim">Paste the two lines from your Google script.</p>
    <label>Web app address <input id="sync-url" type="url" inputmode="url" autocapitalize="off" autocorrect="off" autocomplete="off" value="${esc(url)}"></label>
    <label>Key <input id="sync-key" autocapitalize="off" autocorrect="off" autocomplete="off" value="${esc(key)}"></label>
    <p class="error" id="dialog-error"></p>
    <div class="stack">
      <button type="submit" class="action" data-dialog="submit">${ARROW}CONNECT</button>
      ${CANCEL}
    </div>`, {
    async submit() {
      const form = $('#modal form');
      if (form.dataset.busy) return;
      try {
        const config = readSyncConfig($('#sync-url').value, $('#sync-key').value);
        form.dataset.busy = '1';
        $('#dialog-error').textContent = '';
        toast('Connecting…');
        await sheetDb(config).doc('meta/state').get();   // fails on a wrong address or key
        if (!$('#modal').open) return;                   // cancelled while it was checking
        localStorage.setItem(SYNC_KEY, JSON.stringify(config));
        closeDialog();
        await startSync();
        toast(syncState === 'on' ? 'Synced.' : syncError);
      } catch (err) {
        delete form.dataset.busy;
        const error = $('#dialog-error');
        if (error) error.textContent = err.message === 'Failed to fetch' || err.message === 'Load failed'
          ? 'Could not reach that address. Check it, and that access is set to Anyone.' : err.message;
      }
    },
    cancel: closeDialog,
  });
}

// ----- backup -----

async function exportBackup() {
  const stamp = new Date().toLocaleDateString('en-CA');
  const name = `${CONFIG.APP_NAME.toLowerCase()}-backup-${stamp}.json`;
  const lastBackupAt = Date.now();
  const file = new File([toBackupJson({ ...data, lastBackupAt })], name, { type: 'application/json' });
  const markDone = message => {
    commit(d => { d.lastBackupAt = lastBackupAt; return d; });
    render();
    toast(message);
  };
  // On iPhone the share sheet is the dependable way out of a home screen app.
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      markDone('Backup shared.');
    } catch (err) {
      if (err.name !== 'AbortError') toast('Could not share the backup.');
    }
    return;
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  markDone('Backup saved.');
}

async function importBackup(file) {
  let imported;
  try {
    imported = parseBackup(await file.text());
  } catch (err) {
    toast(`Import failed. ${err.message}`);
    return;
  }
  const n = imported.log.length;
  openConfirm('Replace data?',
    `This replaces the ${data.log.length} entries on this device with the ${n} in the backup.`,
    'YES, REPLACE',
    () => {
      // A backup from before the songs keeps the songs on this device.
      if (commit(d => (imported.songs || !d.songs ? imported : { ...imported, songs: d.songs }))) {
        render();
        toast(`Imported ${n} ${n === 1 ? 'entry' : 'entries'}.`);
      }
    });
}

// ----- songs (js/songs.js) -----

const songbook = CONFIG.SONGBOOK ? createSongbook({
  config: CONFIG, $, esc, pick, backButton, ARROW, uid, commit, render, toast,
  openDialog, closeDialog, openConfirm, dialogButton, CANCEL,
  data: () => data,
  songId: () => location.hash.split('/')[1],
  go: to => { cursor = null; location.hash = to; window.scrollTo(0, 0); },
  isMastered: (skill, title) => techniqueTaken(data.log, CONFIG, title, skill, CONFIG.SONGBOOK.master),
  practiceRate: skill => findAction(CONFIG, skill, CONFIG.SONGBOOK.practice).perHour,
  masterXp: skill => findAction(CONFIG, skill, CONFIG.SONGBOOK.master).xp,
  practice: (skill, song) => openTimedDialog(skill, findAction(CONFIG, skill, CONFIG.SONGBOOK.practice), song),
  master: (skill, technique) => logEntry(skill, CONFIG.SONGBOOK.master, { technique }),
}) : null;

// ----- events -----

const actions = {
  sit: openSitDialog,
  go(el) {
    privOpen = false;
    calMonth = null;
    cursor = null;
    backdate = 0;
    if (CONFIG.GROUPS[el.dataset.to]) openFolds.clear();
    location.hash = el.dataset.to === 'home' ? '' : el.dataset.to;
    window.scrollTo(0, 0);
  },
  log(el) {
    const regionId = el.dataset.regionId;
    const action = findAction(CONFIG, regionId, el.dataset.action);
    if (action.session) {
      openSessionDialog(regionId, action);
    } else if (action.idea) {
      openIdeaDialog(regionId, action);
    } else if (action.feature) {
      openFeatureDialog(regionId, action);
    } else if (action.when) {
      openWhenDialog(regionId, action);
    } else if (action.choices) {
      openChoiceDialog(regionId, action);
    } else if (action.stepper) {
      openActionStepper(regionId, action);
    } else if (action.minutes || action.timed) {
      openTimedDialog(regionId, action);
    } else if (action.technique) {
      openTechniqueDialog(regionId, action);
    } else if (action.checklist) {
      openChecklistDialog({ id: `${regionId}.${action.id}`, title: action.label, xp: action.xp, checklist: action.checklist,
        log: () => logEntry(regionId, action.id) });
    } else if (action.note) {
      openNoteDialog(regionId, action);
    } else {
      // A fast double tap should not become two entries.
      if (performance.now() - lastLogAt < 400) return;
      lastLogAt = performance.now();
      logEntry(regionId, action.id);
    }
  },
  part(el) {
    const quest = CONFIG.QUESTS.find(q => q.id === el.dataset.quest);
    const part = questProgress(quest, data.log, CONFIG, Date.now()).stages.flatMap(s => s.parts).find(p => p.id === el.dataset.part);
    openConfirm(`${part.label} finished?`, `${quest.title}. +${part.xp} XP.`, 'YES, FINISHED', () => {
      logEntry(quest.region, CONFIG.REGIONS[quest.region].actions.find(a => a.part).id, { quest: quest.id, part: part.id });
    });
  },
  privToggle() {
    privOpen = !privOpen;
    render();
  },
  privLog(el) {
    logPrivate(el.dataset.tier);
  },
  privUndo(el) {
    dropPrivate(el.dataset.id);
    toast('Undone.');
  },
  privDay(el) {
    openDayDialog(Number(el.dataset.day));
  },
  calMove(el) {
    const now = new Date(gameDay(Date.now(), CONFIG) * 86400000);
    const { y, m } = calMonth || { y: now.getUTCFullYear(), m: now.getUTCMonth() };
    const next = new Date(Date.UTC(y, m + Number(el.dataset.step), 1));
    calMonth = { y: next.getUTCFullYear(), m: next.getUTCMonth() };
    render();
  },
  replay() {
    const onward = () => { location.hash = 'progress'; window.scrollTo(0, 0); };
    if (priv.pack.warning) sayWarning(onward);
    else onward();
  },
  privSetup: openSetupDialog,
  privExport: exportPrivate,
  privRemove() {
    openConfirm('Remove from this phone?', `${priv.pack.label} and its ${priv.log.length} logged entries are erased. Export first to keep them.`, 'YES, ERASE', () => {
      if (keepStored(PRIVATE_KEY, null)) { priv = null; render(); }
    });
  },
  spriteAdd(el) {
    pickSprite(el.dataset.state);
  },
  spriteRemove(el) {
    const next = { ...sprites };
    delete next[el.dataset.state];
    if (keepStored(SPRITE_KEY, next)) { sprites = next; render(); }
  },
  timerStop() {
    if (!timer) return;
    const { region, action, song } = timer;
    const minutes = Math.round((Date.now() - timer.start) / 60000);
    saveTimer(null);
    letSleep();
    const min = (findAction(CONFIG, region, action) || {}).minMinutes || 1;
    if (minutes < min) {
      render();
      toast(min > 1 ? `Needs ${min} min or more, not logged.` : 'Under a minute, not logged.');
      return;
    }
    logEntry(region, action, { minutes, ts: Date.now(), ...(song ? { song } : {}) });   // a timer ran just now, whatever day is picked
  },
  timerCancel() {
    openConfirm('Cancel timer?', 'The time so far will not be logged.', 'YES, CANCEL', () => {
      saveTimer(null);
      letSleep();
      render();
    });
  },
  undo(el) {
    if (commit(d => dropEntry(d, el.dataset.id))) {
      $('#levelup').hidden = true;
      render();
      toast('Undone.');
    }
  },
  delete(el) {
    const entry = data.log.find(e => e.id === el.dataset.id);
    if (!entry) return;
    openConfirm('Delete entry?', `${entryLabel(entry)}, ${formatWhen(entry.ts)}. XP will be recalculated.${entry.link ? ` ${CONFIG.LINKED_NOTE}` : ''}`, 'YES, DELETE', () => {
      if (commit(d => dropEntry(d, entry.id))) {
        render();
        toast('Entry deleted.');
      }
    });
  },
  claim(el) {
    const reward = CONFIG.REWARDS.find(r => r.id === el.dataset.id);
    openConfirm('Claim reward?', reward.title, 'YES, CLAIMED', () => {
      if (commit(d => { d.claimed[reward.id] = Date.now(); return d; })) render();
    });
  },
  fold(el) {
    const k = el.dataset.id;
    if (openFolds.has(k)) openFolds.delete(k); else openFolds.add(k);
    render();
  },
  recruitDialog() {
    const action = findAction(CONFIG, CONFIG.ROSTER_REGION, 'recruit');
    openDialog(`
      <h2 class="title">Recruit new Scholar</h2>
      <p class="dim num">+${action.xp} XP</p>
      <label>Name <input id="sch-name" maxlength="40" autocomplete="off" autofocus></label>
      <p class="error" id="dialog-error"></p>
      <div class="stack">
        <button type="submit" class="action" data-dialog="submit">${ARROW}RECRUIT</button>
        ${CANCEL}
      </div>`, {
      submit() {
        const name = $('#sch-name').value.trim().replace(/\s+/g, ' ');
        if (!name) { $('#dialog-error').textContent = 'Enter a name.'; return; }
        if (scholars().some(s => s.toLowerCase() === name.toLowerCase())) {
          $('#dialog-error').textContent = `${name} is already on the roster.`;
          return;
        }
        closeDialog();
        const list = [...scholars(), name];
        commit(d => { d.scholars = list; return d; });
        logEntry(CONFIG.ROSTER_REGION, 'recruit', { note: name });
      },
      cancel: closeDialog,
    });
  },
  unenroll(el) {
    const i = Number(el.dataset.id);
    const name = scholars()[i];
    openConfirm('Remove Scholar?', `${name} leaves the roster. XP already earned stays.`, 'YES, REMOVE', () => {
      if (commit(d => { d.scholars = scholars().filter((_, j) => j !== i); return d; })) render();
    });
  },
  unlock(el) {
    const k = el.dataset.id;
    const name = CONFIG.REGIONS[k].name;
    openConfirm(`Unlock ${name}?`, `${name} opens for good, with its own level.`, 'YES, UNLOCK', () => {
      if (commit(d => { d.unlocked = [...(d.unlocked || []), k]; return d; })) render();
    });
  },
  chooseIdea(el) {
    openChooseIdeaDialog(el.dataset.id);
  },
  toggleFulfilled() {
    showFulfilled = !showFulfilled;
    render();
  },
  combo(el) {
    const combo = CONFIG.COMBOS.find(c => c.id === el.dataset.id);
    if (!combo.checklist) { openComboDialog(combo); return; }
    openChecklistDialog({ id: combo.id, title: combo.label, xp: comboXp(combo), checklist: combo.checklist, log: () => {
      const ts = stampDaysAgo(Date.now(), backdate);
      logGroup(combo.writes.map(w => ({ id: uid(), region: w.region, action: w.action, ts })), combo.label, ts);
    } });
  },
  syncDialog() {
    openSyncDialog();
  },
  async syncNow() {
    await resync();
    toast(syncState === 'on' ? 'Synced.' : syncError || 'Not synced yet.');
  },
  syncOff() {
    openConfirm('Disconnect sync?', 'This device keeps its entries. Changes still waiting will not be sent.', 'YES, DISCONNECT', () => {
      disconnectSync();
      render();
    });
  },
  ...songbook?.actions,
  export: exportBackup,
  import() {
    $('#import-file').click();
  },
};

// Winter buttons go down before they act: a tap is over too fast to see, and the action often redraws the screen.
const PRESS_MS = 110;
let pressing = false;
function press(el, run, now = false) {
  if (!WINTER) { run(); return; }
  if (now) {   // + and -, chips and tags: tapped in quick succession, and they stay on screen
    run();
    el.classList.add('pressed');
    setTimeout(() => el.classList.remove('pressed'), PRESS_MS);
    return;
  }
  if (pressing) return;
  pressing = true;
  el.classList.add('pressed');
  setTimeout(() => {
    pressing = false;
    el.classList.remove('pressed');
    run();
  }, PRESS_MS);
}

document.addEventListener('click', event => {
  const dialogButtonEl = event.target.closest('[data-dialog]');
  if (dialogButtonEl) {
    event.preventDefault();
    const name = dialogButtonEl.dataset.dialog;
    const run = dialogActions[name];
    if ('audio' in dialogButtonEl.dataset) openAudio();   // sound only opens straight from a tap
    if (run) press(dialogButtonEl, () => { if (dialogActions[name] === run) run(); }, dialogButtonEl.matches('.step, .dur-chip, .tag-btn, .check-row, .quick-kind'));
    return;
  }
  const el = event.target.closest('[data-act]');
  if (!el) return;
  if (el.dataset.key) cursor = el.dataset.key;
  const { act } = el.dataset;
  // Sound, the share sheet and the file picker only open straight from a tap.
  press(el, () => actions[act](el), ['export', 'import', 'privExport', 'spriteAdd'].includes(act));
});

// Enter in a text field acts like the dialog's main button.
document.addEventListener('submit', event => {
  event.preventDefault();
  dialogActions.submit?.();
});

// Esc closes the dialog natively, so keep the actions in step with it.
// The event arrives late: another dialog may have opened by then, and keeps its own.
$('#modal').addEventListener('close', () => { if (!$('#modal').open) dialogActions = {}; });

$('#levelup').addEventListener('click', () => { $('#levelup').hidden = true; });

$('#import-file').addEventListener('change', event => {
  const [file] = event.target.files;
  event.target.value = '';
  if (file) importBackup(file);
});

window.addEventListener('hashchange', () => { backdate = 0; render(); });
document.addEventListener('change', event => {
  if (event.target.id !== 'day-pick') return;
  backdate = Number(event.target.value) || 0;
  render();
});
// Redraw when the app comes back, so "today" is right after midnight.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (!$('#modal').open) render();
  tickTimer();
  keepAwake();
  showSky();
  resync();
});
window.addEventListener('online', () => { resync(); });
// Makes :active styles work on iOS.
document.addEventListener('touchstart', () => {}, { passive: true });

render();
tickTimer();
showSky();
startSync();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
navigator.storage?.persist?.().catch(() => {});
