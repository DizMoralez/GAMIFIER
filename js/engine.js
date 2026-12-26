// Pure game rules: no DOM, no storage, and the clock is always passed in.
// Everything here is derived from the log, which is the source of truth.

const DAY_MS = 86400000;
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

// ----- levels -----

// XP needed to go from `level` to `level + 1`.
export function levelCost(level, levels) {
  const bracket = levels.brackets.find(b => level < b.below);
  if (bracket) return bracket.xp;
  const last = levels.brackets[levels.brackets.length - 1];
  const past = Math.floor((level - last.below) / levels.bracketSize) + 1;
  return last.xp + past * levels.step;
}

export function xpToReach(level, levels) {
  let total = 0;
  for (let l = 1; l < level; l++) total += levelCost(l, levels);
  return total;
}

export function levelFromXp(totalXp, levels) {
  const total = Math.max(0, totalXp);
  let level = 1;
  let into = total;
  while (into >= levelCost(level, levels)) {
    into -= levelCost(level, levels);
    level++;
  }
  return { level, into, needed: levelCost(level, levels), total };
}

// ----- calendar days -----

// Local calendar day as an integer, so a 23 or 25 hour DST day still counts as one.
// Before rolloverHour, a timestamp still belongs to the previous day.
export function dayNumber(ts, rolloverHour = 0) {
  const d = new Date(ts);
  const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);
  return d.getHours() < rolloverHour ? day - 1 : day;
}

export const gameDay = (ts, cfg) => dayNumber(ts, cfg.DAY_ROLLOVER_HOUR);

// The same clock time `n` calendar days earlier (a DST change day does not shift it). Used to log a past day:
// keeping the time of day keeps the order of entries, so a warm-up still comes before practice.
export function stampDaysAgo(now, n) {
  if (!n) return now;
  const d = new Date(now);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - n, d.getHours(), d.getMinutes(), d.getSeconds(), d.getMilliseconds()).getTime();
}

const weekdayLetter = day => WEEKDAYS[new Date(day * DAY_MS).getUTCDay()];

// ----- streak and quest -----

// A streak (see CONFIG.STREAKS) counts the entries of its skills, minus its `skip` actions
// (the vocal warm-up is a must before practice, not a practice day) and sessions that didn't happen.
export const countsFor = (cfg, id, e) => {
  const def = cfg.STREAKS[id];
  return !!def && def.regions.includes(e.region) && !(def.skip || []).includes(e.action) && e.result !== 'no';
};

// 'YYYY-MM-DD' as a calendar day.
const dateDay = s => { const [y, m, d] = s.split('-').map(Number); return dayNumber(new Date(y, m - 1, d, 12).getTime()); };

// carry: { from, to } ('YYYY-MM-DD', both included) are practice days done before the app existed.
// They count for the streak (its row, shield and status) but pay no XP and never count for a quest.
function carriedDays(def) {
  if (!def || !def.carry) return [];
  const out = [];
  for (let d = dateDay(def.carry.from); d <= dateDay(def.carry.to); d++) out.push(d);
  return out;
}

export function streakDays(log, cfg, id, carry = true) {
  const days = new Set(carry ? carriedDays(cfg.STREAKS[id]) : []);
  for (const e of log) {
    if (countsFor(cfg, id, e)) days.add(gameDay(e.ts, cfg));
  }
  return days;
}

// The streak named by BONUS_STREAK (music) drives the (unused for now) streak bonus.
export const questDays = (log, cfg) => streakDays(log, cfg, cfg.BONUS_STREAK);
const inStreak = (cfg, e) => countsFor(cfg, cfg.BONUS_STREAK, e);

function runEndingAt(days, day) {
  let length = 0;
  while (days.has(day - length)) length++;
  return length;
}

// A streak stays alive through today until today is over: yesterday's run still counts.
export function currentStreak(days, today) {
  const end = days.has(today) ? today : today - 1;
  const length = runEndingAt(days, end);
  return { length, start: length ? end - length + 1 : null };
}

export function longestStreak(days) {
  let best = 0;
  for (const day of days) best = Math.max(best, runEndingAt(days, day));
  return best;
}

// The quest week starts on the first day of the current streak, then repeats
// every `length` days. A missed day ends the streak, so the next run starts a new week.
export function questWeek(days, today, length) {
  const streak = currentStreak(days, today);
  const start = streak.length
    ? streak.start + Math.floor((streak.length - 1) / length) * length
    : today;
  const cells = [];
  for (let i = 0; i < length; i++) {
    const day = start + i;
    cells.push({ day, letter: weekdayLetter(day), done: days.has(day), today: day === today });
  }
  const done = cells.filter(c => c.done).length;
  return { cells, done, length, complete: done === length };
}

// ----- shields -----
// One rest day per `shieldDays`, used automatically: the first missed day is covered when the shield
// was not used in the last `shieldDays` days. A covered day keeps the streak alive but is not a practice day.
// A second miss inside that window breaks the streak. Today stays open until it is over.
export function walkStreak(days, endDay, shieldDays) {
  const covered = new Set();
  let run = 0;
  let start = null;
  let longest = 0;
  let lastShield = -Infinity;
  if (days.size) {
    for (let d = Math.min(...days); d <= endDay; d++) {
      if (days.has(d)) {
        if (run === 0) start = d;
        run++;
        longest = Math.max(longest, run);
      } else if (d === endDay) {
        // today is not over yet
      } else if (run > 0 && d - lastShield >= shieldDays) {
        covered.add(d);
        lastShield = d;
      } else {
        run = 0;
        start = null;
      }
    }
  }
  return { run, start, longest, covered, lastShield };
}

// Everything the UI needs about one streak (a key of CONFIG.STREAKS) at time `now`.
// carry = false leaves out the days carried over from before the app (quests count logged days only).
export function streakInfo(log, cfg, id, now, carry = true) {
  const def = cfg.STREAKS[id];
  const days = streakDays(log, cfg, id, carry);
  const today = gameDay(now, cfg);
  const w = walkStreak(days, today, cfg.SHIELD_DAYS);
  return {
    id, days, today, run: w.run, start: w.start, longest: w.longest, covered: w.covered,
    alive: w.run > 0,
    shieldReady: today - w.lastShield >= cfg.SHIELD_DAYS,
    shieldBackIn: Math.max(0, w.lastShield + cfg.SHIELD_DAYS - today),
    statusActive: !!def.status && w.run >= def.status.at,
  };
}

// Longest run ever, independent of the clock (rewards use it).
export function longestRun(log, cfg, id, carry = true) {
  const days = streakDays(log, cfg, id, carry);
  return days.size ? walkStreak(days, Math.max(...days), cfg.SHIELD_DAYS).longest : 0;
}

// Cells for the streak row. Under `target` days: from the start of the run, `target` practice slots,
// with rest cells between them. At or over it: the last 7 calendar days.
export function streakCells(info, target = 7) {
  const cell = d => ({ day: d, letter: weekdayLetter(d), done: info.days.has(d), rest: info.covered.has(d), today: d === info.today });
  if (info.run >= target) return Array.from({ length: 7 }, (_, i) => cell(info.today - 6 + i));
  const cells = [];
  let slots = 0;
  for (let d = info.run ? info.start : info.today; slots < target; d++) {
    const c = cell(d);
    cells.push(c);
    if (!c.rest) slots++;
  }
  return cells;
}

// Entries a count quest counts: its actions in its region, from `since` if set.
// `since` is 'YYYY-MM-DD', counted from local midnight that day.
export function questCount(quest, log) {
  const [y, m, d] = (quest.since || '').split('-').map(Number);
  const since = quest.since ? new Date(y, m - 1, d).getTime() : -Infinity;
  const logged = log.filter(e => e.region === quest.region && quest.actions.includes(e.action) && e.ts >= since).length;
  return (quest.startCount || 0) + logged;
}

// The stages of a parts quest. A part's state is 'done', 'open' or 'locked' (its stage waits for the one before).
export function questStages(quest, log) {
  const logged = new Set(log.filter(e => e.region === quest.region && e.quest === quest.id).map(e => e.part));
  let open = true;
  return quest.stages.map(stage => {
    const parts = stage.parts.map(p => {
      const done = !!p.done || logged.has(p.id);
      return { id: p.id, label: p.label, xp: partXp(quest, p), state: done ? 'done' : open ? 'open' : 'locked' };
    });
    const complete = parts.every(p => p.state === 'done');
    const result = { label: stage.label, parts, open, complete };
    open = open && complete;
    return result;
  });
}

const partXp = (quest, part) => (part.done ? 0 : part.xp ?? quest.partXp);

// One shape for every quest type, for the UI.
//   done:   finished for good (completed before the app tracked it).
//   streak: `days` practice days in a row on CONFIG.STREAKS[quest.streak]; complete once any run got there.
//   count:  done is capped at target.
export function questProgress(quest, log, cfg, now, roster = cfg.SCHOLARS) {
  if (quest.type === 'done') return { done: 1, target: 1, complete: true };
  if (quest.type === 'roster') {
    const n = roster.length;
    return { done: Math.min(n, quest.target), target: quest.target, complete: n >= quest.target };
  }
  if (quest.type === 'count') {
    const count = questCount(quest, log);
    return { done: Math.min(count, quest.target), target: quest.target, complete: count >= quest.target };
  }
  if (quest.type === 'parts') {
    const stages = questStages(quest, log);
    const parts = stages.flatMap(s => s.parts);
    const done = parts.filter(p => p.state === 'done').length;
    return { done, target: parts.length, complete: done === parts.length, stages, stage: stages.find(s => !s.complete) };
  }
  const info = streakInfo(log, cfg, quest.streak, now, false);
  const cleared = info.longest >= quest.days;
  return {
    done: cleared ? quest.days : Math.min(info.run, quest.days),
    target: quest.days,
    complete: cleared,
    cleared,
    streak: info.run,
    info,
  };
}

// ----- XP -----

export function findAction(cfg, regionId, actionId) {
  const region = cfg.REGIONS[regionId];
  return region ? region.actions.find(a => a.id === actionId) : undefined;
}

// Flat XP, or for perHour actions XP prorated by the minutes on the entry.
// A perHour action that also has `xp` pays that to old entries logged without minutes.
// A session pays by its result: 'success', 'notyet' or 'no' (didn't happen).
export function entryXp(action, entry) {
  if (action.session) return entry.result === 'no' ? 0 : action.xp + (entry.result === 'success' ? action.bonus : 0);
  if (!action.perHour) return action.xp;
  if (!Number.isFinite(entry.minutes) && action.xp) return action.xp;
  return Math.round(action.perHour * Math.max(0, entry.minutes || 0) / 60);
}

// The boost that covers a skill: a boost action (warm-up) in `source` boosts the skills in `boost.regions`
// (just its own skill when that is not set).
export function boostFor(cfg, regionId) {
  for (const [source, region] of Object.entries(cfg.REGIONS)) {
    const action = region.actions.find(a => a.boost);
    if (action && (action.boost.regions || [source]).includes(regionId)) return { ...action.boost, source };
  }
  return null;
}

// Returns Map(entry id -> XP). Entries the config no longer knows score 0.
export function scoreLog(log, cfg) {
  const days = questDays(log, cfg);
  const bonusPaid = new Set();
  // Warm-up days: the boost covers the whole game day, whichever order the entries were logged in.
  const warmed = new Set();
  for (const e of log) {
    const a = findAction(cfg, e.region, e.action);
    if (a && a.boost) warmed.add(`${e.region}|${gameDay(e.ts, cfg)}`);
  }
  const onceDone = new Set();
  const scores = new Map();
  for (const e of [...log].sort((a, b) => a.ts - b.ts)) {
    const action = findAction(cfg, e.region, e.action);
    let xp = action && !action.part ? entryXp(action, e) : 0;
    const day = gameDay(e.ts, cfg);
    // A song part pays what its quest says, the first time it is finished.
    if (action && action.part) {
      const quest = cfg.QUESTS.find(q => q.type === 'parts' && q.id === e.quest);
      const part = quest && quest.stages.flatMap(s => s.parts).find(p => p.id === e.part);
      const key = `${e.quest}|${e.part}`;
      if (part && !onceDone.has(key)) xp = partXp(quest, part);
      onceDone.add(key);
    }
    // oncePerDay: only the first one of a game day pays.
    if (action && action.oncePerDay) {
      const key = `${e.region}|${e.action}|${day}`;
      if (onceDone.has(key)) xp = 0;
      onceDone.add(key);
    }
    // Warm-up boost: a boost action logged the same game day multiplies the XP in the skills it covers.
    const boost = boostFor(cfg, e.region);
    if (action && boost && boost.on.includes(action.id) && warmed.has(`${boost.source}|${day}`)) xp = Math.round(xp * boost.multiplier);
    if (cfg.STREAK_BONUS_XP > 0 && inStreak(cfg, e)) {
      const day = gameDay(e.ts, cfg);
      if (!bonusPaid.has(day)) {
        bonusPaid.add(day);
        if (runEndingAt(days, day) >= cfg.STREAK_BONUS_FROM_DAY) xp += cfg.STREAK_BONUS_XP;
      }
    }
    scores.set(e.id, xp);
  }
  return scores;
}

// XP paid by finished quests that have a `rewardXp` for this skill. Derived like everything else,
// so it is paid once, and it goes away if deleting entries un-finishes the quest.
export function questBonusXp(log, cfg, regionId, now) {
  return cfg.QUESTS.reduce((sum, q) => (
    q.rewardXp && q.region === regionId && questProgress(q, log, cfg, now).complete ? sum + q.rewardXp : sum), 0);
}

export function regionStats(log, cfg, now) {
  const scores = scoreLog(log, cfg);
  const today = gameDay(now, cfg);
  const stats = {};
  for (const id of Object.keys(cfg.REGIONS)) {
    const entries = log.filter(e => e.region === id);
    const xp = entries.reduce((sum, e) => sum + scores.get(e.id), cfg.REGIONS[id].startXp || 0)
      + questBonusXp(log, cfg, id, now);
    stats[id] = {
      ...levelFromXp(xp, cfg.LEVELS),
      today: entries.filter(e => gameDay(e.ts, cfg) === today && !(findAction(cfg, id, e.action) || {}).status).length,
    };
  }
  return stats;
}

// ----- hours and sanity -----

// Hours of a region with `hoursBase`: what was counted up to `until`, plus the sessions logged for later days.
export function regionHours(log, cfg, regionId) {
  const base = cfg.REGIONS[regionId].hoursBase;
  if (!base) return null;
  const until = dateDay(base.until);
  const minutes = log.filter(e => e.region === regionId && e.result !== 'no' && gameDay(e.ts, cfg) > until)
    .reduce((sum, e) => sum + (e.minutes || 0), 0);
  return base.hours + Math.round(minutes / 6) / 10;
}

// Today's sanity: { value, base }, or null until hours slept or a feeling is logged that day. The latest of those
// is the base. Hours slept take every top-up of the day; a feeling already includes what came before it.
export function sanityInfo(log, cfg, now) {
  const def = cfg.SANITY;
  if (!def) return null;
  const today = gameDay(now, cfg);
  const day = log.filter(e => e.region === def.region && gameDay(e.ts, cfg) === today).sort((a, b) => a.ts - b.ts);
  const base = day.filter(e => Number.isFinite(e.hours) || Number.isFinite(e.sanity)).pop();
  if (!base) return null;
  const felt = Number.isFinite(base.sanity);
  const start = felt ? base.sanity : def.sleep.find(s => base.hours >= s.hours).value;
  const extra = day.filter(e => !felt || e.ts > base.ts).reduce((sum, e) => sum + (def.topUps[e.action] || 0), 0);
  return { value: Math.max(0, Math.min(100, start + extra)), base };
}

// ----- techniques -----

export const techniqueKey = name => String(name).trim().replace(/\s+/g, ' ').toLowerCase();

// Only entries that earned the "new technique" XP claim a name, so deleting one frees it.
// With `region`, only names claimed in that skill count (a song and a meditation technique can share a name).
// With `actionId` too, only that action's names (a riff and a song can share a name).
export function techniqueTaken(log, cfg, name, region, actionId) {
  const key = techniqueKey(name);
  return log.some(e => {
    if (region && e.region !== region) return false;
    if (actionId && e.action !== actionId) return false;
    const action = findAction(cfg, e.region, e.action);
    return action && action.technique && techniqueKey(e.technique || '') === key;
  });
}

// ----- ideas (a pipeline of stages tied to an idea: record, edit, post) -----
// The idea action has `idea: true` and stores `title` (and an optional `rubric`) on its entry.
// Stage actions have `stage` (a letter for the pips) and store the idea's entry id as `ideaId`.
// An idea is fulfilled once an entry of a `fulfils` action points at it.

export function ideaList(log, cfg, regionId) {
  const actions = cfg.REGIONS[regionId].actions;
  const ideaIds = new Set(actions.filter(a => a.idea).map(a => a.id));
  const stages = actions.filter(a => a.stage);
  return log.filter(e => e.region === regionId && ideaIds.has(e.action) && e.title)
    .sort((a, b) => a.ts - b.ts)
    .map(idea => {
      const linked = log.filter(e => e.ideaId === idea.id);
      const has = a => linked.some(e => e.action === a.id);
      return {
        id: idea.id, title: idea.title, rubric: idea.rubric || '', ts: idea.ts,
        pips: stages.map(a => ({ letter: a.stage, done: has(a) })),
        fulfilled: stages.some(a => a.fulfils && has(a)),
      };
    });
}

export const ideaTitleTaken = (log, cfg, regionId, title) => ideaList(log, cfg, regionId)
  .some(i => techniqueKey(i.title) === techniqueKey(title));

// Rubrics used before, for autocomplete. Case-insensitive, first spelling wins.
export function rubricList(log) {
  const seen = new Map();
  for (const e of log) if (e.rubric && !seen.has(techniqueKey(e.rubric))) seen.set(techniqueKey(e.rubric), e.rubric);
  return [...seen.values()];
}

// ----- backup -----

// due: some entries are not in a backup, and have been waiting BACKUP_NUDGE_DAYS or more.
export function backupStatus(data, now, cfg) {
  const last = data.lastBackupAt;
  const unsaved = data.log.filter(e => !last || e.ts > last);
  const since = last || Math.min(...unsaved.map(e => e.ts));
  return {
    daysAgo: last ? Math.floor((now - last) / DAY_MS) : null,
    due: unsaved.length > 0 && now - since >= cfg.BACKUP_NUDGE_DAYS * DAY_MS,
  };
}

// ----- rewards -----

function isUnlocked(unlock, log, cfg, roster) {
  const quest = unlock.type === 'quest' && cfg.QUESTS.find(q => q.id === unlock.quest);
  if (quest) {
    if (quest.type === 'done') return true;
    if (quest.type === 'roster') return roster.length >= quest.target;
    if (quest.type === 'count') return questCount(quest, log) >= quest.target;
    if (quest.type === 'parts') return questStages(quest, log).every(s => s.complete);
    return longestRun(log, cfg, quest.streak, false) >= quest.days;
  }
  if (unlock.type === 'streak') return longestRun(log, cfg, unlock.streak, false) >= unlock.days;
  if (unlock.type === 'level') {
    return regionStats(log, cfg, 0)[unlock.region].level >= unlock.level;
  }
  return false;
}

// Returns each reward with state 'locked' | 'unlocked' | 'claimed'.
export function rewardStates(log, claimed, cfg, roster = cfg.SCHOLARS) {
  return cfg.REWARDS.map(reward => {
    const open = isUnlocked(reward.unlock, log, cfg, roster);
    return { ...reward, state: !open ? 'locked' : claimed[reward.id] ? 'claimed' : 'unlocked' };
  });
}
