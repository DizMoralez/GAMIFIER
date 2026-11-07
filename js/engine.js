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

const weekdayLetter = day => WEEKDAYS[new Date(day * DAY_MS).getUTCDay()];

// ----- streak and quest -----

// The streak quest drives quest days and the streak bonus.
export const streakQuest = cfg => cfg.QUESTS.find(q => q.type === 'streak');
const inStreak = (cfg, region) => !!streakQuest(cfg)?.regions.includes(region);

export function questDays(log, cfg) {
  const days = new Set();
  for (const e of log) {
    if (inStreak(cfg, e.region)) days.add(gameDay(e.ts, cfg));
  }
  return days;
}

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

// Entries a count quest counts: its actions in its region, from `since` if set.
// `since` is 'YYYY-MM-DD', counted from local midnight that day.
export function questCount(quest, log) {
  const [y, m, d] = (quest.since || '').split('-').map(Number);
  const since = quest.since ? new Date(y, m - 1, d).getTime() : -Infinity;
  const logged = log.filter(e => e.region === quest.region && quest.actions.includes(e.action) && e.ts >= since).length;
  return (quest.startCount || 0) + logged;
}

// One shape for every quest type, for the UI.
//   streak: done/target is this quest week; complete once any run reached `days`.
//   count:  done is capped at target.
export function questProgress(quest, log, cfg, now, roster = cfg.SCHOLARS) {
  if (quest.type === 'roster') {
    const n = roster.length;
    return { done: Math.min(n, quest.target), target: quest.target, complete: n >= quest.target };
  }
  if (quest.type === 'count') {
    const count = questCount(quest, log);
    return { done: Math.min(count, quest.target), target: quest.target, complete: count >= quest.target };
  }
  const days = questDays(log, cfg);
  const today = gameDay(now, cfg);
  const week = questWeek(days, today, quest.days);
  return {
    done: week.done,
    target: quest.days,
    complete: week.complete,
    cleared: longestStreak(days) >= quest.days,
    streak: currentStreak(days, today).length,
    week,
  };
}

// ----- XP -----

export function findAction(cfg, regionId, actionId) {
  const region = cfg.REGIONS[regionId];
  return region ? region.actions.find(a => a.id === actionId) : undefined;
}

// Flat XP, or for perHour actions XP prorated by the minutes on the entry.
// A perHour action that also has `xp` pays that to old entries logged without minutes.
export function entryXp(action, entry) {
  if (!action.perHour) return action.xp;
  if (!Number.isFinite(entry.minutes) && action.xp) return action.xp;
  return Math.round(action.perHour * Math.max(0, entry.minutes || 0) / 60);
}

// Returns Map(entry id -> XP). Entries the config no longer knows score 0.
export function scoreLog(log, cfg) {
  const days = questDays(log, cfg);
  const bonusPaid = new Set();
  const warmed = new Set();
  const scores = new Map();
  for (const e of [...log].sort((a, b) => a.ts - b.ts)) {
    const action = findAction(cfg, e.region, e.action);
    let xp = action ? entryXp(action, e) : 0;
    // Warm-up boost: a skill's boost action, logged earlier the same game day, multiplies later XP.
    const warmKey = `${e.region}|${gameDay(e.ts, cfg)}`;
    const boost = (cfg.REGIONS[e.region]?.actions.find(a => a.boost) || {}).boost;
    if (action && boost && boost.on.includes(action.id) && warmed.has(warmKey)) xp = Math.round(xp * boost.multiplier);
    if (action && action.boost) warmed.add(warmKey);
    if (cfg.STREAK_BONUS_XP > 0 && inStreak(cfg, e.region)) {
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

export function regionStats(log, cfg, now) {
  const scores = scoreLog(log, cfg);
  const today = gameDay(now, cfg);
  const stats = {};
  for (const id of Object.keys(cfg.REGIONS)) {
    const entries = log.filter(e => e.region === id);
    const xp = entries.reduce((sum, e) => sum + scores.get(e.id), cfg.REGIONS[id].startXp || 0);
    stats[id] = {
      ...levelFromXp(xp, cfg.LEVELS),
      today: entries.filter(e => gameDay(e.ts, cfg) === today).length,
    };
  }
  return stats;
}

// ----- techniques -----

export const techniqueKey = name => String(name).trim().replace(/\s+/g, ' ').toLowerCase();

// Only entries that earned the "new technique" XP claim a name, so deleting one frees it.
// With `region`, only names claimed in that skill count (a song and a meditation technique can share a name).
export function techniqueTaken(log, cfg, name, region) {
  const key = techniqueKey(name);
  return log.some(e => {
    if (region && e.region !== region) return false;
    const action = findAction(cfg, e.region, e.action);
    return action && action.technique && techniqueKey(e.technique || '') === key;
  });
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
    return quest.type === 'roster'
      ? roster.length >= quest.target
      : quest.type === 'count'
      ? questCount(quest, log) >= quest.target
      : longestStreak(questDays(log, cfg)) >= quest.days;
  }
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
