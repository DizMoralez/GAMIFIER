// Runs in the browser (tests/index.html) and in macOS JavaScriptCore (tests/run-jsc.js).
import { CONFIG } from '../js/config.js';
import {
  levelCost, levelFromXp, xpToReach, dayNumber, questDays, currentStreak, longestStreak,
  questWeek, scoreLog, regionStats, techniqueTaken, rewardStates, backupStatus, questProgress,
  streakInfo, streakCells, longestRun, streakDays, stampDaysAgo, gameDay, ideaList, ideaTitleTaken, rubricList,
  questStages, regionHours,
} from '../js/engine.js';
import { activeTier, avatarState, privateStats, readPrivate } from '../js/tracker.js';
import { CONFIG as M } from '../players/mariam/config.js';
import { spriteSvg as mariamPortrait } from '../players/mariam/sprite.js';
import { createStore, parseBackup, toBackupJson } from '../js/storage.js';
import { readSyncConfig } from '../js/sync.js';
import { adoptSongs, changedSongs, cleanSongs, songList, songReady, songSide } from '../js/songs.js';
import { skyPhase } from '../js/sky.js';

const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const eq = (actual, expected) => {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`expected ${b}, got ${a}`);
};

const L = CONFIG.LEVELS;
// Day n of the test calendar: n = 0 is Sun 1 Nov 2026, local time.
const at = (n, hour = 20) => new Date(2026, 10, 1 + n, hour).getTime();
const dayOf = n => dayNumber(at(n));
let nextId = 0;
const entry = (region, action, ts, extra = {}) => ({ id: `e${nextId++}`, region, action, ts, ...extra });
const run = (n, hour) => entry('guitar', 'setlist', at(n, hour));
const runsOn = (...ns) => ns.map(n => run(n));
const daysOf = log => questDays(log, CONFIG);
const withBonus = xp => ({ ...CONFIG, STREAK_BONUS_XP: xp });
const totalXp = (log, cfg = CONFIG) => [...scoreLog(log, cfg).values()].reduce((a, b) => a + b, 0);

// ----- levels -----

test('levels: milestones from the spec', () => {
  for (const [level, xp] of [[2, 1000], [5, 4000], [10, 10250], [20, 25250], [30, 42750]]) {
    eq(xpToReach(level, L), xp);
    eq(levelFromXp(xp, L).level, level);
    eq(levelFromXp(xp - 1, L).level, level - 1);
  }
});

test('levels: cost per bracket, then +250 every 10 levels', () => {
  eq([1, 4, 5, 9, 10, 19, 20, 29, 30, 39, 40, 49, 50].map(l => levelCost(l, L)),
    [1000, 1000, 1250, 1250, 1500, 1500, 1750, 1750, 2000, 2000, 2250, 2250, 2500]);
});

test('levels: progress inside a level', () => {
  eq(levelFromXp(0, L), { level: 1, into: 0, needed: 1000, total: 0 });
  eq(levelFromXp(4100, L), { level: 5, into: 100, needed: 1250, total: 4100 });
  eq(levelFromXp(-50, L).level, 1);
});

// ----- XP from the log -----

test('xp: every action pays its flat amount', () => {
  const cases = [['fortune', 'recruit', 500], ['fortune', 'trial', 100], ['fortune', 'lesson', 50],
    ['fortune', 'retained', 100], ['spirit', 'guided', 50], ['spirit', 'unguided', 100],
    ['guitar', 'setlist', 90], ['guitar', 'riff', 75], ['guitar', 'song', 150],
    ['bass', 'riff', 75], ['bass', 'song', 150],
    ['vocals', 'warmup', 25], ['vocals', 'setlist', 90], ['vocals', 'song', 150]];
  for (const [region, action, xp] of cases) eq(totalXp([entry(region, action, at(0))]), xp);
});

test('xp: deleting an entry recalculates level and total', () => {
  const log = Array.from({ length: 4 }, (_, i) => entry('spirit', 'unguided', at(i), { minutes: 30 }));
  eq(regionStats(log, CONFIG, at(3)).spirit.level, 2);
  eq(regionStats(log.slice(1), CONFIG, at(3)).spirit.total, 900);
  eq(regionStats(log.slice(1), CONFIG, at(3)).spirit.level, 1);
});

test('class quests: Tutor 3, Teacher 5, Headmaster 10, counted from the active roster', () => {
  const q = id => CONFIG.QUESTS.find(x => x.id === id);
  const names = n => Array.from({ length: n }, (_, i) => 'S' + i);
  eq(questProgress(q('classPart1'), [], CONFIG, at(0), names(2)), { done: 2, target: 3, complete: false });
  eq(questProgress(q('classPart1'), [], CONFIG, at(0), names(3)).complete, true);
  eq(questProgress(q('classPart2'), [], CONFIG, at(0), names(4)).complete, false);
  eq(questProgress(q('classPart2'), [], CONFIG, at(0), names(5)).complete, true);
  eq(questProgress(q('classPart3'), [], CONFIG, at(0), names(12)), { done: 10, target: 10, complete: true });
  eq(questProgress(q('classPart3'), [], CONFIG, at(0), names(9)).complete, false);
});

test('class rewards follow the roster: removing a Scholar locks the title again', () => {
  const names = n => Array.from({ length: n }, (_, i) => 'S' + i);
  const st = n => Object.fromEntries(rewardStates([], {}, CONFIG, names(n)).map(r => [r.id, r.state]));
  eq([st(3).teacher, st(3).seniorTeacher, st(3).headmaster], ['unlocked', 'locked', 'locked']);
  eq([st(5).seniorTeacher, st(5).headmaster], ['unlocked', 'locked']);
  eq(st(10).headmaster, 'unlocked');
  eq(st(4).seniorTeacher, 'locked');
});

test('lesson and trial are hidden actions that still score', () => {
  eq(CONFIG.REGIONS.fortune.actions.filter(a => a.hidden).map(a => a.id).sort(), ['lesson', 'recruit', 'retained', 'trial']);
  eq(totalXp([entry('fortune', 'lesson', at(0)), entry('fortune', 'trial', at(0))]), 150);
});

test('xp: entries unknown to the config score 0 and do not crash', () => {
  eq(totalXp([entry('spirit', 'removed', at(0)), entry('gone', 'x', at(0))]), 0);
});

test('stats: today count is per region and per calendar day', () => {
  const log = [entry('spirit', 'guided', at(0, 9)), entry('spirit', 'guided', at(0, 23)),
    entry('spirit', 'guided', at(-1, 23)), run(0)];
  const stats = regionStats(log, CONFIG, at(0, 23));
  eq([stats.spirit.today, stats.guitar.today], [2, 1]);
});

test('fortune: banked XP carries over and entries add to it', () => {
  const start = regionStats([], CONFIG, at(0)).fortune;
  eq([start.level, start.into, start.needed], [3, 840, 1000]);
  const after = regionStats([entry('fortune', 'recruit', at(0))], CONFIG, at(0)).fortune;
  eq([after.level, after.into, after.total], [4, 340, 3340]);
});

// ----- day rollover -----

test('rollover: before 4 am counts for the previous day', () => {
  eq(CONFIG.DAY_ROLLOVER_HOUR, 4);
  eq(dayNumber(at(1, 3), 4), dayOf(0));
  eq(dayNumber(at(1, 4), 4), dayOf(1));
  eq(dayNumber(at(1, 3)), dayOf(1));
});

test('rollover: an after-midnight run keeps the streak and the today count', () => {
  const log = [run(0, 20), run(2, 1)]; // Sunday evening, then Monday night at 01:00 Tuesday
  eq(currentStreak(daysOf(log), dayNumber(at(2, 1), 4)).length, 2);
  eq(regionStats(log, CONFIG, at(2, 3)).guitar.today, 1);
  eq(regionStats(log, CONFIG, at(2, 4)).guitar.today, 0);
});

test('rollover: two sessions either side of midnight are one day', () => {
  eq(daysOf([run(0, 23), run(1, 1)]).size, 1);
});

// ----- streak -----

test('streak: none, then one day', () => {
  eq(currentStreak(new Set(), dayOf(0)).length, 0);
  eq(currentStreak(daysOf(runsOn(0)), dayOf(0)).length, 1);
});

test('streak: several runs in one day count once', () => {
  eq(currentStreak(daysOf([run(0, 9), run(0, 21)]), dayOf(0)).length, 1);
});

test('streak: survives today until logged, dies after a missed day', () => {
  const days = daysOf(runsOn(0, 1, 2));
  eq(currentStreak(days, dayOf(2)).length, 3);
  eq(currentStreak(days, dayOf(3)).length, 3);
  eq(currentStreak(days, dayOf(4)).length, 0);
});

test('streak: a gap restarts the count', () => {
  eq(currentStreak(daysOf(runsOn(0, 1, 3, 4)), dayOf(4)).length, 2);
  eq(longestStreak(daysOf(runsOn(0, 1, 2, 4, 5))), 3);
});

test('streak: crosses month and year ends', () => {
  const log = [new Date(2026, 11, 31, 20), new Date(2027, 0, 1, 8)]
    .map(d => entry('guitar', 'setlist', d.getTime()));
  eq(currentStreak(daysOf(log), dayNumber(new Date(2027, 0, 1, 9).getTime())).length, 2);
});

test('days: boundaries are local midnight, including DST change days', () => {
  // 8 Mar and 1 Nov 2026 are US DST changes; 29 Mar and 25 Oct are EU ones.
  for (const [m, d] of [[2, 8], [2, 29], [9, 25], [10, 1]]) {
    const morning = new Date(2026, m, d, 0, 30).getTime();
    const night = new Date(2026, m, d, 23, 30).getTime();
    const next = new Date(2026, m, d + 1, 0, 30).getTime();
    eq(dayNumber(night) - dayNumber(morning), 0);
    eq(dayNumber(next) - dayNumber(morning), 1);
  }
  eq(dayNumber(new Date(2026, 10, 2, 0, 30).getTime()) - dayNumber(new Date(2026, 9, 31, 23, 30).getTime()), 2);
});

// ----- streak bonus -----

test('bonus: at 0 nothing changes', () => {
  eq(totalXp(runsOn(0, 1, 2)), 270);
});

test('bonus: pays from day 2, once per day, resets after a gap', () => {
  const cfg = withBonus(10);
  eq(totalXp(runsOn(0), cfg), 90);
  eq(totalXp(runsOn(0, 1), cfg), 190);
  eq(totalXp(runsOn(0, 1, 2), cfg), 290);
  eq(totalXp([...runsOn(0), run(1, 9), run(1, 21)], cfg), 280);
  eq(totalXp(runsOn(0, 1, 3), cfg), 280);
});

test('bonus: only quest entries get it', () => {
  const log = [entry('spirit', 'guided', at(0)), entry('spirit', 'guided', at(1))];
  eq(totalXp(log, withBonus(10)), 100);
});

test('quest: any guitar or bass entry counts as a day', () => {
  const log = [entry('guitar', 'riff', at(0)), entry('bass', 'practice', at(1), { minutes: 30 }),
    entry('guitar', 'song', at(2)), entry('spirit', 'guided', at(3))];
  eq(daysOf(log).size, 3);
  eq(currentStreak(daysOf(log), dayOf(2)).length, 3);
});

test('setlist: 90 XP an hour with minutes, old entries without minutes count as one hour', () => {
  const xp = minutes => totalXp([entry('guitar', 'setlist', at(0), { minutes })]);
  eq([xp(60), xp(30), xp(20)], [90, 45, 30]);
  eq(totalXp([entry('guitar', 'setlist', at(0))]), 90);
});

test('practice: 60 XP an hour, prorated by minutes', () => {
  const xp = minutes => totalXp([entry('guitar', 'practice', at(0), { minutes })]);
  eq([xp(60), xp(30), xp(120), xp(0)], [60, 30, 120, 0]);
  eq(totalXp([entry('bass', 'practice', at(0), { minutes: 45 })]), 45);
});

test('skills: each has its own XP, and old mastery entries become guitar', () => {
  const log = [entry('guitar', 'song', at(0)), entry('bass', 'riff', at(0))];
  const stats = regionStats(log, CONFIG, at(0));
  eq([stats.guitar.total, stats.bass.total], [150, 75]);
  const old = JSON.stringify({ version: 1, log: [{ id: 'a', region: 'mastery', action: 'setlist', ts: at(0) }], claimed: {} });
  eq(parseBackup(old).log[0].region, 'guitar');
});

test('vocals: practice pays 60 XP an hour', () => {
  eq(totalXp([entry('vocals', 'practice', at(0), { minutes: 45 })]), 45);
});

test('warm-up: later setlist and practice that day pay x1.2, rounded', () => {
  const warm = entry('vocals', 'warmup', at(0, 18), { minutes: 15 });
  const setlist = entry('vocals', 'setlist', at(0, 19));
  const practice = entry('vocals', 'practice', at(0, 20), { minutes: 45 });
  const s = scoreLog([practice, setlist, warm], CONFIG);
  eq([s.get(warm.id), s.get(setlist.id), s.get(practice.id)], [25, 108, 54]);
});

test('warm-up: covers the whole game day, even logged after practice; not the next day, on songs, or for other skills', () => {
  const xp = (log, i) => scoreLog(log, CONFIG).get(log[i].id);
  eq(xp([entry('vocals', 'setlist', at(0, 17)), entry('vocals', 'warmup', at(0, 18))], 0), 108);
  // practice 22:00, warm-up 00:56 the next calendar day: still the same game day (4:00 rollover)
  eq(xp([entry('vocals', 'setlist', at(0, 22)), entry('vocals', 'warmup', at(1, 0))], 0), 108);
  eq(xp([entry('vocals', 'warmup', at(0)), entry('vocals', 'setlist', at(1))], 1), 90);
  eq(xp([entry('vocals', 'warmup', at(0)), entry('vocals', 'song', at(0, 21), { technique: 'a' })], 1), 150);
  eq(xp([entry('vocals', 'warmup', at(0)), entry('guitar', 'setlist', at(0, 21), { minutes: 60 })], 1), 90);
  eq(xp([entry('vocals', 'warmup', at(0, 23)), entry('vocals', 'setlist', at(1, 1))], 1), 108);
});

test('warm-up: deleting it removes the boost, a second one changes nothing', () => {
  const warm = entry('vocals', 'warmup', at(0, 18));
  const setlist = entry('vocals', 'setlist', at(0, 20));
  eq(totalXp([setlist]), 90);
  eq(totalXp([warm, setlist]), 133);
  eq(totalXp([warm, entry('vocals', 'warmup', at(0, 19)), setlist]), 158);
});

test('vocals setlist: 90 XP an hour in 15 min steps', () => {
  const xp = minutes => totalXp([entry('vocals', 'setlist', at(0), { minutes })]);
  eq([xp(30), xp(45), xp(60), xp(90)], [45, 68, 90, 135]);
});

test('band practice: 150 XP an hour to guitar and to vocals, warm-up boosts the vocals half', () => {
  const pair = ts => [entry('guitar', 'band', ts, { minutes: 120, link: 'l' }), entry('vocals', 'band', ts, { minutes: 120, link: 'l' })];
  eq(totalXp(pair(at(0))), 600);
  const log = [entry('vocals', 'warmup', at(0, 17), { minutes: 15 }), ...pair(at(0))];
  const s = scoreLog(log, CONFIG);
  eq([s.get(log[1].id), s.get(log[2].id)], [300, 360]);
});

test('quest: any vocals entry counts as a day too', () => {
  eq(daysOf([entry('vocals', 'practice', at(0), { minutes: 30 })]).size, 1);
  eq(daysOf([entry('vocals', 'warmup', at(0), { minutes: 15 }), entry('bass', 'riff', at(0))]).size, 1);
});

// ----- quest week -----

test('week: empty before any run, starting today', () => {
  const week = questWeek(new Set(), dayOf(0), 7);
  eq([week.done, week.complete, week.cells[0].today, week.cells[0].letter], [0, false, true, 'S']);
});

test('week: starts on the first streak day and shows weekdays in order', () => {
  const week = questWeek(daysOf(runsOn(0, 1)), dayOf(1), 7);
  eq(week.done, 2);
  eq(week.cells.map(c => c.letter).join(''), 'SMTWTFS');
  eq(week.cells.map(c => c.today), [false, true, false, false, false, false, false]);
});

test('week: 6 of 7 is not complete, 7 of 7 is', () => {
  eq(questWeek(daysOf(runsOn(0, 1, 2, 3, 4, 5)), dayOf(5), 7).complete, false);
  eq(questWeek(daysOf(runsOn(0, 1, 2, 3, 4, 5, 6)), dayOf(6), 7).complete, true);
});

test('week: stays 7/7 next morning, rolls to 1/7 on the next run', () => {
  const seven = [0, 1, 2, 3, 4, 5, 6];
  eq(questWeek(daysOf(runsOn(...seven)), dayOf(7), 7).done, 7);
  eq(questWeek(daysOf(runsOn(...seven, 7)), dayOf(7), 7).done, 1);
});

test('week: a missed day resets progress', () => {
  eq(questWeek(daysOf(runsOn(0, 1, 2)), dayOf(4), 7).done, 0);
  eq(questWeek(daysOf(runsOn(0, 1, 2, 5)), dayOf(5), 7).done, 1);
});

// ----- count quest type (engine feature, not used by the live config) -----

const countQuest = { id: 'c', type: 'count', region: 'fortune', actions: ['recruit'], target: 7, startCount: 0 };
const recruits = n => Array.from({ length: n }, (_, i) => entry('fortune', 'recruit', at(i)));

test('count quest: counts its actions only, capped at target', () => {
  const other = [entry('fortune', 'lesson', at(0)), entry('guitar', 'song', at(0))];
  eq(questProgress(countQuest, [...recruits(6), ...other], CONFIG, at(9)), { done: 6, target: 7, complete: false });
  eq(questProgress(countQuest, recruits(9), CONFIG, at(9)).done, 7);
});

test('count quest: since + startCount', () => {
  const q = { ...countQuest, startCount: 4, since: '2026-11-03' };
  eq(questProgress(q, [], CONFIG, at(9)), { done: 4, target: 7, complete: false });
  eq(questProgress(q, recruits(4), CONFIG, at(9)).done, 6);
});

test('streak quest progress: In Touch Within counts meditation days', () => {
  const q = CONFIG.QUESTS.find(x => x.id === 'inTouchWithin');
  const p = questProgress(q, meds(0, 1, 2), CONFIG, at(2));
  eq([p.done, p.target, p.streak, p.complete, p.cleared], [3, 7, 3, false, false]);
});

// ----- 1.11: meditation, songs, warm-up -----

test('meditation: guided 5 XP a minute, unguided 10, in the five lengths', () => {
  const xp = (action, minutes) => totalXp([entry('spirit', action, at(0), { minutes })]);
  eq([5, 10, 15, 20, 30].map(m => xp('guided', m)), [25, 50, 75, 100, 150]);
  eq([5, 10, 15, 20, 30].map(m => xp('unguided', m)), [50, 100, 150, 200, 300]);
});

test('meditation: old flat entries keep 50 and 100, retired book entries score 0', () => {
  eq(totalXp([entry('spirit', 'guided', at(0))]), 50);
  eq(totalXp([entry('spirit', 'unguided', at(0))]), 100);
  eq(totalXp([entry('spirit', 'book', at(0)), entry('spirit', 'book_new', at(1), { technique: 'x' })]), 0);
});

test('songs: +150 on guitar, bass and vocals, once per song name in each skill', () => {
  for (const region of ['guitar', 'bass', 'vocals']) {
    eq(totalXp([entry(region, 'song', at(0), { technique: 'Black Opium' })]), 150);
    eq(techniqueTaken([entry(region, 'song', at(0), { technique: 'Black Opium' })], CONFIG, 'black opium', region), true);
  }
  eq(techniqueTaken([entry('guitar', 'song', at(0))], CONFIG, 'Black Opium', 'guitar'), false);   // old unnamed entry
});

test('warm-up: a fixed 25 XP with or without minutes, and not a music day', () => {
  eq(totalXp([entry('vocals', 'warmup', at(0))]), 25);
  eq(totalXp([entry('vocals', 'warmup', at(0), { minutes: 15 })]), 25);
  eq(daysOf([entry('vocals', 'warmup', at(0))]).size, 0);
  eq(daysOf([entry('vocals', 'warmup', at(0)), entry('vocals', 'practice', at(1), { minutes: 30 })]).size, 1);
});

// ----- 1.11: streaks, shields, statuses -----

const meds = (...ns) => ns.map(n => entry('spirit', 'guided', at(n), { minutes: 10 }));
const music = (...ns) => ns.map(n => entry('guitar', 'practice', at(n), { minutes: 30 }));
const info = (log, n, id = 'spirit') => streakInfo(log, CONFIG, id, at(n));

test('shield: one missed day is covered, it bridges and does not count as a practice day', () => {
  const i = info(meds(0, 1, 2, 4, 5, 6, 7), 7);
  eq([i.run, i.alive, [...i.covered].map(d => d - dayOf(0))], [7, true, [3]]);
  eq(i.statusActive, true);
});

test('shield: a second miss inside 7 days breaks the streak', () => {
  eq(info(meds(0, 1, 4), 4).run, 1);                 // 2 covered, 3 breaks it
  eq(info(meds(0, 1, 3, 4, 5, 6, 7, 9), 9).run, 1); // 2 covered, 8 is only 6 days later
});

test('shield: comes back 7 days after it was used', () => {
  eq(info(meds(0, 1, 3, 4, 5, 6, 7, 8, 10), 10).run, 9);   // 2 covered, 9 covered (7 days later)
  eq([info(meds(0, 1, 3), 5).shieldReady, info(meds(0, 1, 3), 5).shieldBackIn], [false, 4]);
  eq([info(meds(0, 1, 3), 9).shieldReady, info(meds(0, 1, 3), 9).shieldBackIn], [true, 0]);
});

test('shield: today stays open, yesterday is covered, then the streak ends', () => {
  eq(info(meds(0, 1, 2, 3, 4, 5), 6).run, 6);       // today not logged yet
  eq(info(meds(0, 1, 2, 3, 4, 5), 7).run, 6);       // yesterday covered, today open
  eq(info(meds(0, 1, 2, 3, 4, 5), 8).run, 0);       // two days in a row missed
});

test('shield: nothing to protect before a streak starts', () => {
  const i = info(meds(5), 5);
  eq([i.run, i.covered.size, i.shieldReady], [1, 0, true]);
  eq(info([], 5).run, 0);
});

test('shield: each category has its own', () => {
  const log = [...meds(0, 1, 3, 4), ...music(0, 1, 2, 3, 4)];
  eq([info(log, 4).shieldReady, info(log, 4, 'mastery').shieldReady], [false, true]);
});

test('status: IN THE POCKET at 7 music days, gone when the streak breaks, warm-up does not count', () => {
  eq(info(music(0, 1, 2, 3, 4, 5), 5, 'mastery').statusActive, false);
  eq(info(music(0, 1, 2, 3, 4, 5, 6), 6, 'mastery').statusActive, true);
  eq(info(music(0, 1, 2, 3, 4, 5, 6), 9, 'mastery').statusActive, false);
  const warm = [0, 1, 2, 3, 4, 5, 6].map(n => entry('vocals', 'warmup', at(n)));
  eq(info(warm, 6, 'mastery').run, 0);
});

test('status: FLOW STATE follows the meditation streak, and the quest finishes once', () => {
  const q = CONFIG.QUESTS.find(x => x.id === 'inTouchWithin');
  const seven = meds(0, 1, 2, 3, 4, 5, 6);
  eq([info(seven, 6).statusActive, questProgress(q, seven, CONFIG, at(6)).complete], [true, true]);
  eq([info(seven, 12).statusActive, questProgress(q, seven, CONFIG, at(12)).complete], [false, true]);   // status gone, quest stays done
  eq(longestRun(seven, CONFIG, 'spirit'), 7);
});

test('quest XP: In Touch Within pays +500 to Spirit once, and loses it if a day is deleted', () => {
  const seven = meds(0, 1, 2, 3, 4, 5, 6);
  eq(regionStats(seven, CONFIG, at(6)).spirit.total, 7 * 50 + 500);
  eq(regionStats(seven.slice(1), CONFIG, at(6)).spirit.total, 6 * 50);
  eq(regionStats([...seven, ...meds(7, 8)], CONFIG, at(8)).spirit.total, 9 * 50 + 500);
});

test('streak row: rest cells sit between practice cells, 7 practice slots; 7+ shows the last 7 days', () => {
  const cells = streakCells(info(meds(0, 1, 2, 4), 4));
  eq(cells.length, 8);
  eq(cells.map(c => (c.rest ? 'R' : c.done ? 'X' : '.')).join(''), 'XXXRX...');
  const long = streakCells(info(meds(0, 1, 2, 3, 4, 5, 6, 8), 8));   // 7 is a rest day
  eq([long.length, long[6].today, long.filter(c => c.rest).length], [7, true, 1]);
  eq(streakCells(info([], 3)).length, 7);
});

test('past day: the stamp keeps the time of day and lands on the right game day, even just after midnight', () => {
  for (const now of [new Date(2026, 10, 8, 20, 15).getTime(), new Date(2026, 10, 8, 2, 30).getTime(), new Date(2026, 2, 9, 3, 0).getTime()]) {
    for (const n of [0, 1, 2, 7]) {
      eq(gameDay(stampDaysAgo(now, n), CONFIG), gameDay(now, CONFIG) - n);
      eq(new Date(stampDaysAgo(now, n)).getHours(), new Date(now).getHours());
    }
  }
});

test('past day: an entry stamped for an earlier day fills the gap in the streak', () => {
  const gap = meds(0, 1, 3, 4);                                  // day 2 missed (covered by the shield)
  eq(info(gap, 4).run, 4);
  eq(info([...gap, entry('spirit', 'guided', stampDaysAgo(at(4), 2), { minutes: 10 })], 4).run, 5);   // day 2 filled in
});

// ----- techniques -----

test('technique: duplicates ignore case and extra spaces', () => {
  const log = [entry('vocals', 'song', at(0), { technique: 'Breath Counting' })];
  eq(techniqueTaken(log, CONFIG, 'breath  counting '), true);
  eq(techniqueTaken(log, CONFIG, 'Body scan'), false);
});

test('technique: deleting the entry frees the name; a regular exercise never claims it', () => {
  eq(techniqueTaken([], CONFIG, 'Breath Counting'), false);
  const regular = [entry('guitar', 'riff', at(0), { technique: 'Breath Counting' })];
  eq(techniqueTaken(regular, CONFIG, 'Breath Counting'), false);
});

test('technique: names are claimed per skill', () => {
  const song = [entry('vocals', 'song', at(0), { technique: 'Black Opium' })];
  eq(techniqueTaken(song, CONFIG, 'black  opium', 'vocals'), true);
  eq(techniqueTaken(song, CONFIG, 'Black Opium', 'guitar'), false);
  eq(techniqueTaken(song, CONFIG, 'Another song', 'vocals'), false);
});

// ----- rewards -----

const palworld = (log, claimed = {}) => rewardStates(log, claimed, CONFIG)[0].state;

test('reward: Back on Track is finished for good, so Palworld is unlocked, then claimed', () => {
  eq(palworld([]), 'unlocked');
  eq(palworld([], { palworld: 123 }), 'claimed');
});

test('reward: a streak quest unlocks at 7 practice days, a rest day does not count', () => {
  const cfg = { ...CONFIG, REWARDS: [{ id: 'r', unlock: { type: 'quest', quest: 'inTouchWithin' } }] };
  eq(rewardStates(meds(0, 1, 2, 3, 4, 5), {}, cfg)[0].state, 'locked');
  eq(rewardStates(meds(0, 1, 2, 4, 5, 6), {}, cfg)[0].state, 'locked');     // 6 practice days + 1 rest day
  eq(rewardStates(meds(0, 1, 2, 3, 4, 5, 6), {}, cfg)[0].state, 'unlocked');
  eq(rewardStates(meds(0, 1, 2, 3, 4, 5, 6, 20), {}, cfg)[0].state, 'unlocked');   // stays after the streak ends
});

test('reward: level condition works for rewards added to the config', () => {
  const cfg = { ...CONFIG, REWARDS: [{ id: 'r', unlock: { type: 'level', region: 'spirit', level: 2 } }] };
  const log = Array.from({ length: 4 }, (_, i) => entry('spirit', 'unguided', at(i), { minutes: 30 }));
  eq(rewardStates(log.slice(1), {}, cfg)[0].state, 'locked');
  eq(rewardStates(log, {}, cfg)[0].state, 'unlocked');
});

test('reward: streak condition unlocks at N practice days and stays unlocked (MARIAM gear)', () => {
  const streak = CONFIG.QUESTS.find(q => q.id === 'inTouchWithin').streak;
  const cfg = { ...CONFIG, REWARDS: [{ id: 'r', unlock: { type: 'streak', streak, days: 7 } }] };
  eq(rewardStates(meds(0, 1, 2, 3, 4, 5), {}, cfg)[0].state, 'locked');
  eq(rewardStates(meds(0, 1, 2, 3, 4, 5, 6), {}, cfg)[0].state, 'unlocked');
  eq(rewardStates(meds(0, 1, 2, 3, 4, 5, 6, 20), {}, cfg)[0].state, 'unlocked');
});

// ----- storage -----

const fakeBackend = (initial = {}) => {
  const items = { ...initial };
  return { items, getItem: k => (k in items ? items[k] : null), setItem: (k, v) => { items[k] = v; } };
};
const sample = () => ({ version: 1, log: [{ id: 'a', region: 'spirit', action: 'book', ts: 5, note: 'calm' }], claimed: {} });

test('storage: empty start and save/load round trip', () => {
  const store = createStore(fakeBackend());
  eq(store.load(), { version: 1, log: [], claimed: {} });
  eq(store.save(sample()), true);
  eq(store.load(), sample());
});

test('storage: unreadable data starts empty but is kept', () => {
  const backend = fakeBackend({ k: '{broken' });
  eq(createStore(backend, 'k').load().log, []);
  eq(backend.items['k.corrupt'], '{broken');
});

test('storage: a failed write reports false', () => {
  const store = createStore({ getItem: () => null, setItem: () => { throw new Error('quota'); } });
  eq(store.save(sample()), false);
});

test('backup: export and import match', () => {
  eq(parseBackup(toBackupJson(sample())), sample());
});

test('backup: bad files are rejected', () => {
  const bad = ['nope', '{}', '{"version":1}', '{"version":2,"log":[]}',
    '{"version":1,"log":[{"id":"a"}]}',
    '{"version":1,"log":[{"id":"a","region":"s","action":"b","ts":1},{"id":"a","region":"s","action":"b","ts":1}]}'];
  for (const text of bad) {
    let threw = false;
    try { parseBackup(text); } catch (err) { threw = true; }
    eq([text, threw], [text, true]);
  }
});

test('backup: a combo link survives export and import', () => {
  const log = [{ id: 'a', region: 'guitar', action: 'band', ts: at(0), minutes: 60, link: 'k' }];
  eq(parseBackup(toBackupJson({ version: 1, log, claimed: {} })).log[0].link, 'k');
});

test('backup: lastBackupAt survives export and import', () => {
  const data = { ...sample(), lastBackupAt: 99 };
  eq(parseBackup(toBackupJson(data)).lastBackupAt, 99);
});

// ----- backup nudge -----

const DAY = 86400000;
const status = (log, lastBackupAt, now) => backupStatus({ log, lastBackupAt }, now, CONFIG);

test('nudge: quiet with nothing logged or a new log', () => {
  eq(status([], undefined, at(30)), { daysAgo: null, due: false });
  eq(status(runsOn(0), undefined, at(6)).due, false);
});

test('nudge: due 7 days after the first unsaved entry when never backed up', () => {
  eq(status(runsOn(0), undefined, at(7)).due, true);
});

test('nudge: due only with entries newer than an old backup', () => {
  eq(status(runsOn(0), at(1), at(20)), { daysAgo: 19, due: false });
  eq(status(runsOn(0, 5), at(1), at(7)).due, false);
  eq(status(runsOn(0, 5), at(1), at(8)).due, true);
  eq(status(runsOn(0, 5), at(1), at(1) + 7 * DAY).daysAgo, 7);
});

// ===== MARIAM (players/mariam/config.js) =====

// SHA-256 of an ASCII string, so the portrait guard runs in jsc and the browser alike.
function sha256(text) {
  const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const bytes = [...text].map(c => c.charCodeAt(0));
  const bits = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push(i > 3 ? 0 : (bits >>> (i * 8)) & 0xff);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < bytes.length; o += 64) {
    const w = [];
    for (let i = 0; i < 16; i++) w[i] = (bytes[o + i * 4] << 24) | (bytes[o + i * 4 + 1] << 16) | (bytes[o + i * 4 + 2] << 8) | bytes[o + i * 4 + 3];
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      [h, g, f, e, d, c, b, a] = [g, f, e, (d + t1) | 0, c, b, a, (t1 + t2) | 0];
    }
    [a, b, c, d, e, f, g, h].forEach((v, i) => { H[i] = (H[i] + v) | 0; });
  }
  return H.map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
}

const mXp = log => [...scoreLog(log, M).values()];
const mTotal = log => mXp(log).reduce((a, b) => a + b, 0);
const posts = (...ns) => ns.map(n => entry('studio', 'post', at(n)));

test('mariam portrait: byte-identical to the approved reference/mariam_avatar.svg (only Yannis can change it)', () => {
  eq(sha256('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  eq(sha256(mariamPortrait()), 'cc9863ae4a8cf3081664836acb0a4542e01cd9917bf4e701c308bca33a589d13');
  eq((mariamPortrait().match(/<rect /g) || []).length, 213);
});

test('mariam xp: every action pays its amount', () => {
  const cases = [['vocals', 'warmup', 25], ['vocals', 'setlist', 90], ['vocals', 'song', 100], ['vocals', 'featured', 50],
    ['violin', 'setlist', 90], ['violin', 'riff', 75], ['violin', 'song', 150], ['violin', 'featured', 50],
    ['bass', 'setlist', 90], ['bass', 'song', 100],
    ['studio', 'idea', 10], ['studio', 'record', 50], ['studio', 'post', 100]];
  for (const [region, action, xp] of cases) eq([region, action, mTotal([entry(region, action, at(0))])], [region, action, xp]);
  for (const r of ['vocals', 'violin', 'bass']) eq(mTotal([entry(r, 'practice', at(0), { minutes: 45 })]), 45);
  eq(mTotal([entry('studio', 'edit', at(0), { minutes: 45 })]), 90);
  eq(mTotal([entry('vocals', 'band', at(0), { minutes: 120 })]), 300);
  eq(M.REGIONS.studio.actions.find(a => a.id === 'edit').dailyCapMin, undefined);   // no daily edit cap (Yannis, Nov 13)
});

test('mariam boost: a vocal warm-up gives x1.2 to practice, setlist and band in vocals, violin and bass that day', () => {
  const log = [entry('vocals', 'warmup', at(0, 9)), entry('violin', 'practice', at(0, 10), { minutes: 60 }),
    entry('bass', 'setlist', at(0, 11)), entry('vocals', 'setlist', at(0, 12)), entry('vocals', 'band', at(0, 13), { minutes: 60 })];
  eq(mXp(log), [25, 72, 108, 108, 180]);
});

test('mariam boost: covers the whole day even when logged after, not the next day, not on songs, riffs, featured or studio; no stacking', () => {
  eq(mXp([entry('violin', 'practice', at(0, 8), { minutes: 60 }), entry('vocals', 'warmup', at(0, 9))]), [72, 25]);
  eq(mXp([entry('vocals', 'warmup', at(0, 9)), entry('violin', 'setlist', at(1, 9))]), [25, 90]);
  eq(mXp([entry('vocals', 'warmup', at(0, 9)), entry('violin', 'song', at(0, 10), { technique: 'A' }),
    entry('violin', 'riff', at(0, 11), { technique: 'B' }), entry('violin', 'featured', at(0, 12)), entry('studio', 'edit', at(0, 13), { minutes: 60 })]),
  [25, 150, 75, 50, 120]);
  eq(mXp([entry('vocals', 'warmup', at(0, 9)), entry('vocals', 'warmup', at(0, 10)), entry('violin', 'setlist', at(0, 11))]), [25, 0, 108]);
});

test('mariam boost: GAMIFIER keeps its vocals-only warm-up', () => {
  eq(totalXp([entry('vocals', 'warmup', at(0, 9)), entry('guitar', 'practice', at(0, 10), { minutes: 60 })]), 85);
});

test('mariam mastery: once per name, riffs and songs apart, per skill', () => {
  const log = [entry('violin', 'riff', at(0), { technique: 'Intro' })];
  eq(techniqueTaken(log, M, 'intro ', 'violin', 'riff'), true);
  eq(techniqueTaken(log, M, 'Intro', 'violin', 'song'), false);
  eq(techniqueTaken(log, M, 'Intro', 'vocals', 'riff'), false);
});

test('mariam ideas: pips R/E/P follow the linked entries, posting fulfils', () => {
  const idea = entry('studio', 'idea', at(0), { title: 'Duet', rubric: 'Covers' });
  const log = [idea, entry('studio', 'idea', at(0), { title: 'Vlog' }), entry('studio', 'record', at(1), { ideaId: idea.id })];
  const pipsOf = l => ideaList(l, M, 'studio').map(i => [i.title, i.pips.map(p => p.letter + (p.done ? '+' : '-')).join(''), i.fulfilled]);
  eq(pipsOf(log), [['Duet', 'R+E-P-', false], ['Vlog', 'R-E-P-', false]]);
  const posted = [...log, entry('studio', 'edit', at(1), { minutes: 30, ideaId: idea.id }), entry('studio', 'post', at(2), { ideaId: idea.id })];
  eq(pipsOf(posted)[0], ['Duet', 'R+E+P+', true]);
  eq(ideaTitleTaken(log, M, 'studio', ' duet'), true);
  eq(ideaTitleTaken(log, M, 'studio', 'Dance'), false);
  eq(rubricList([...log, entry('studio', 'idea', at(3), { title: 'X', rubric: 'covers' })]), ['Covers']);
  eq(mTotal(posted.slice(2)), 50 + 60 + 100);   // a post with or without an idea pays the same
});

test('mariam streaks: music skips the warm-up, counts violin and bass; TikTok counts only posts', () => {
  const music = log => [...streakDays(log, M, 'music')].length;
  eq(music([entry('vocals', 'warmup', at(0))]), 0);
  eq(music([entry('violin', 'setlist', at(0)), entry('bass', 'setlist', at(1))]), 2);
  const tiktok = log => streakInfo(log, M, 'studio', at(2)).run;
  eq(tiktok([entry('studio', 'idea', at(0), { title: 'a' }), entry('studio', 'record', at(1)), entry('studio', 'edit', at(2), { minutes: 15 })]), 0);
  eq(tiktok(posts(0, 1, 2)), 3);
});

test('mariam gear: Bow and Rosin Lv 2 are violin gear, locked until a 7-day MUSIC streak, warm-ups do not count', () => {
  const states = log => rewardStates(log, {}, M).map(r => `${r.id}:${r.gear}:${r.state}`).join(' ');
  const days = (...d) => d.map(i => entry('violin', 'practice', at(i), { minutes: 30 }));
  eq(states(days(0, 1, 2, 3, 4, 5)), 'bowLv2:violin:locked rosinLv2:violin:locked');
  eq(states([...days(0, 1, 2, 3, 4, 5), entry('vocals', 'warmup', at(6))]), 'bowLv2:violin:locked rosinLv2:violin:locked');
  eq(states(days(0, 1, 2, 3, 4, 5, 6)), 'bowLv2:violin:unlocked rosinLv2:violin:unlocked');
  eq(states(days(0, 1, 2, 3, 4, 5, 6, 30)), 'bowLv2:violin:unlocked rosinLv2:violin:unlocked');
});

test('mariam shield: one missed post day is covered, a second one inside 7 days breaks it', () => {
  eq(streakInfo(posts(0, 1, 3, 4), M, 'studio', at(4)).run, 4);
  eq(streakInfo(posts(0, 1, 3, 5), M, 'studio', at(5)).run, 1);
  eq(streakInfo(posts(0, 1, 2, 3, 4, 5, 6), M, 'music', at(6)).statusActive, false);
});

test('mariam quests: Back Online is done from day one and grants PRIME TIME', () => {
  const q = M.QUESTS.find(x => x.id === 'backOnline');
  eq(questProgress(q, [], M, at(0)).complete, true);
  eq(q.grantsTitle, 'Prime Time');
});

test('mariam quests: Ride the Wave needs 7 post days, a rest day bridges, +500 XP once to Studio', () => {
  const q = M.QUESTS.find(x => x.id === 'rideTheWave');
  eq(questProgress(q, posts(0, 1, 2, 3, 4, 5), M, at(5)).complete, false);
  eq(questProgress(q, posts(0, 1, 2, 4, 5, 6, 7), M, at(7)).complete, true);   // 7 post days over 8 calendar days
  const seven = posts(0, 1, 2, 3, 4, 5, 6);
  eq(regionStats(seven, M, at(6)).studio.total, 700 + 500);
  eq(regionStats([...seven, ...posts(7, 8, 9, 10, 11, 12, 13)], M, at(13)).studio.total, 1400 + 500);
  eq(regionStats(seven.slice(1), M, at(6)).studio.total, 600);
});

test('mariam carried week: Nov 6-12 keeps the TikTok streak at 7, pays nothing, and Ride the Wave starts fresh', () => {
  const q = M.QUESTS.find(x => x.id === 'rideTheWave');
  eq(streakInfo([], M, 'studio', at(12)).run, 7);                       // Fri Nov 13, nothing logged yet
  eq(streakInfo(posts(12), M, 'studio', at(12)).run, 8);
  eq(questProgress(q, posts(12), M, at(12)).done, 1);
  eq(questProgress(q, [], M, at(12)).complete, false);
  eq(regionStats(posts(12), M, at(12)).studio.total, 100);
  eq(streakInfo([], M, 'studio', at(13)).run, 7);                       // Nov 13 missed: the shield covers it
  eq(streakInfo([], M, 'studio', at(14)).run, 0);                       // a second miss breaks it
});

test('mariam rollover: a 2 am post counts for the day before', () => {
  eq(gameDay(at(1, 2), M), dayOf(0));
  eq(gameDay(at(1, 4), M), dayOf(1));
});

test('mariam backup: ideas, idea links, unlocked skills and the working idea survive export and import', () => {
  const data = { version: 1,
    log: [{ id: 'a', region: 'studio', action: 'idea', ts: 1, title: 'Duet', rubric: 'Covers' }, { id: 'b', region: 'studio', action: 'post', ts: 2, ideaId: 'a' }],
    claimed: {}, unlocked: ['bass'], workingOn: 'a' };
  eq(parseBackup(toBackupJson(data)), data);
});

test('sync: only a Google script web app address and a full key are accepted', () => {
  const url = 'https://script.google.com/macros/s/AKfy_c-1/exec';
  eq(readSyncConfig(` ${url} `, ' 0123456789abcdef '), { url, key: '0123456789abcdef' });
  for (const [u, k] of [['https://evil.example/macros/s/x/exec', '0123456789abcdef'], [url.replace('/exec', '/dev'), '0123456789abcdef'], [url, 'short']]) {
    let threw = false;
    try { readSyncConfig(u, k); } catch (err) { threw = true; }
    eq(threw, true);
  }
});

// ----- 1.15: production, song parts, sanity -----

const session = (n, result, extra = {}) => entry('production', 'session', at(n), { tag: 'REC', minutes: 90, result, ...extra });
const songPart = (n, part) => entry('production', 'part', at(n), { quest: 'songNeverAgain', part });
const neverAgain = CONFIG.QUESTS.find(q => q.id === 'songNeverAgain');

test('production: a session pays 25, a success 75', () => {
  eq(['success', 'notyet'].map(r => totalXp([session(0, r)])), [75, 25]);
});

test('production: sessions keep the music streak, song parts do not', () => {
  const run = log => streakInfo(log, CONFIG, 'mastery', at(1)).run;
  eq(run([session(0, 'success'), session(1, 'notyet')]), 2);
  eq(run([songPart(1, 'vocals')]), 0);
});

test('production: hours start from the counted total and add later sessions only', () => {
  const on = (d, result) => entry('production', 'session', new Date(2026, 11, d, 20).getTime(), { minutes: 90, result });
  eq(regionHours([], CONFIG, 'production'), 351);
  eq(regionHours([on(24, 'success'), on(25, 'success'), on(26, 'notyet')], CONFIG, 'production'), 354);
  eq(regionHours([], CONFIG, 'guitar'), null);
});

test('song quest: a stage opens when the one before it is finished', () => {
  const states = log => questStages(neverAgain, log).map(s => s.parts.map(p => p.state).join());
  eq(states([]), ['done,done,done,open', 'locked', 'locked', 'locked']);
  eq(states([songPart(0, 'vocals')]), ['done,done,done,done', 'open', 'locked', 'locked']);
  const all = ['vocals', 'mix', 'master', 'release'].map((p, i) => songPart(i, p));
  eq(questProgress(neverAgain, all.slice(0, 3), CONFIG, at(3)).complete, false);
  eq(questProgress(neverAgain, all, CONFIG, at(3)).complete, true);
});

test('song quest: +100 a part, +300 for the release, once each, nothing for parts done before the app', () => {
  eq(totalXp([songPart(0, 'vocals'), songPart(1, 'release')]), 400);
  eq(totalXp([songPart(0, 'vocals'), songPart(1, 'vocals')]), 100);
  eq(totalXp([songPart(0, 'drums')]), 0);
});

test('spirit: banya pays 100, yoga 150, and both count for the streak, old sleep and feeling rows do neither', () => {
  eq(totalXp([entry('spirit', 'banya', at(0)), entry('spirit', 'yoga', at(1))]), 250);
  eq(streakInfo([entry('spirit', 'banya', at(0)), entry('spirit', 'yoga', at(1))], CONFIG, 'spirit', at(1)).run, 2);
  const status = [entry('spirit', 'sleep', at(1), { hours: 8 }), entry('spirit', 'feel', at(1), { sanity: 50 })];
  eq(totalXp(status), 0);
  eq(streakInfo(status, CONFIG, 'spirit', at(1)).run, 0);
  eq(regionStats(status, CONFIG, at(1)).spirit.today, 0);
});

test('cards: count the last 7 game days, today included', () => {
  eq(regionStats([run(0), run(1), run(7)], CONFIG, at(7)).guitar.recent, 2);
  eq(regionStats([run(0), run(1), run(7)], { ...CONFIG, CARD_DAYS: undefined }, at(7)).guitar.recent, 1);
});

test('past calendar hours: 50 XP an hour, rehearsals 100, no warm-up boost, streak day or double studio hours', () => {
  const past = (region, action) => entry(region, action, at(0), { minutes: 120 });
  eq(['guitar', 'vocals', 'production'].map(r => totalXp([past(r, 'past')])), [100, 100, 100]);
  eq(totalXp([entry('vocals', 'warmup', at(0)), past('vocals', 'past_band')]), 225);
  eq(totalXp([past('guitar', 'past_band')]), 200);
  eq(regionHours([past('production', 'past')], CONFIG, 'production'), 351);
  eq(streakInfo([past('guitar', 'past'), past('vocals', 'past_band')], CONFIG, 'mastery', at(0)).run, 0);
});

test('old routine rows pay no XP and keep no meditation streak', () => {
  const log = ['routine'].map(a => entry('spirit', a, at(0), { minutes: 60, part: 'coffee' }));
  eq(totalXp(log), 0);
  eq(streakInfo(log, CONFIG, 'spirit', at(0)).run, 0);
  eq(regionStats(log, CONFIG, at(0)).spirit.recent, 0);
});

// A made-up pack: the real one is never in this repo.
const PACK = { label: 'TEA', warnAt: 3, statusHours: 2, warning: 'Enough tea.', groups: [{ name: 'CUPS', tiers: [
  { id: 'small', label: 'small', level: 1, status: 'WARM' }, { id: 'big', label: 'big', level: 3, status: 'JITTERY' }] }] };
const cup = (n, tier = 'small', hour = 20) => ({ id: `c${nextId++}`, tier, ts: at(n, hour) });
const tea = (...log) => ({ ...readPrivate(JSON.stringify(PACK)), log });

test('private tracker: setup code and its backup are read, anything else is refused', () => {
  eq(readPrivate(JSON.stringify(PACK)).log, []);
  eq(readPrivate(JSON.stringify(tea(cup(0)))).log.length, 1);
  for (const text of ['hello', '{}', JSON.stringify({ label: 'X', groups: [] })]) {
    let refused = false;
    try { readPrivate(text); } catch (err) { refused = true; }
    eq(refused, true);
  }
});

test('private tracker: days in a row, clean days and the warning at three', () => {
  const stats = (now, ...log) => privateStats(tea(...log), CONFIG, now);
  eq(stats(at(1), cup(0), cup(1)).warn, false);
  const three = [cup(0), cup(1), cup(2), cup(2, 'big', 21)];
  eq([stats(at(2, 22), ...three).run, stats(at(2, 22), ...three).warn], [3, true]);
  eq(stats(at(2, 22), ...three).days.get(dayOf(2)), { count: 2, level: 3 });
  eq([stats(at(3), ...three).run, stats(at(3), ...three).warn, stats(at(3), ...three).clean], [3, true, 1]);
  eq([stats(at(4), ...three).run, stats(at(4), ...three).clean], [0, 2]);
  eq(stats(at(12), cup(0), cup(10)).best, 9);
  eq(stats(at(0)).clean, null);
  // history without a tier is level 0, and a best run from before the log still counts
  const old = privateStats({ ...tea(cup(0, 'past')), pack: { ...tea().pack, best: 37 } }, CONFIG, at(5));
  eq([old.days.get(dayOf(0)).level, old.best, old.clean], [0, 37, 5]);
});

test('private tracker: a warning start date stays quiet before it and counts from it', () => {
  const priv = { ...tea(cup(0), cup(1), cup(2), cup(3), cup(4)), pack: { ...tea().pack, warnFrom: '2026-11-03' } };   // at(2)
  const stats = n => privateStats(priv, CONFIG, at(n));
  eq([stats(1).warn, stats(3).warn, stats(4).warn], [false, false, true]);
  eq([stats(4).run, stats(4).counted], [5, 3]);
});

test('private tracker: the status lasts for the set hours', () => {
  const priv = tea(cup(0, 'big', 18));
  eq(activeTier(priv, at(0, 19)).status, 'JITTERY');
  eq(activeTier(priv, at(0, 21)), null);
});

test('character: timer, private status, recent activity, then everyday', () => {
  const state = (extra, now = at(0, 20)) => avatarState(CONFIG, { log: [], timer: null, priv: null, now, ...extra });
  eq(state({}), 'everyday');
  eq(state({ log: [entry('guitar', 'practice', at(0, 20), { minutes: 30 })] }), 'music');
  eq(state({ log: [entry('guitar', 'practice', at(0, 18), { minutes: 30 })] }), 'everyday');
  eq(state({ log: [entry('fortune', 'lesson', at(0, 20))] }), 'teaching');
  eq(state({ log: [entry('spirit', 'unguided', at(0, 20), { minutes: 10 })] }), 'meditating');
  eq(state({ priv: tea(cup(0, 'small', 20)) }), 'private');
  eq(state({ priv: tea(cup(0, 'small', 20)), timer: { region: 'spirit', action: 'guided' } }), 'meditating');
});

test('backup keeps the studio, song part and old sleep row fields', () => {
  const log = [session(0, 'success', { song: 'NEVER AGAIN' }), songPart(0, 'vocals'),
    entry('spirit', 'sleep', at(0), { hours: 7 }), entry('spirit', 'feel', at(0), { sanity: 75 })];
  const back = parseBackup(toBackupJson({ version: 1, log, claimed: {} })).log;
  const keys = o => JSON.stringify(Object.entries(o).sort());
  eq(back.map(keys), log.map(keys));
});

test('the sky follows the sun over Almaty, whatever the time zone', () => {
  const here = CONFIG.SKY;
  const utc = (month, day, h, m = 0) => Date.UTC(2026, month - 1, day, h, m);
  eq([utc(12, 29, 7), utc(12, 29, 11, 25), utc(12, 29, 13), utc(12, 29, 20), utc(12, 30, 2, 20)].map(t => skyPhase(t, here)), ['day', 'dusk', 'night', 'night', 'dusk']);
  eq([utc(6, 21, 13), utc(6, 21, 14, 40), utc(6, 21, 19)].map(t => skyPhase(t, here)), ['day', 'dusk', 'night']);
});

// ----- songs -----

const BOOK = CONFIG.SONGBOOK;
const songDoc = (extra = {}) => ({ id: 's1', title: 'Test Song', bpm: 150, ...extra });
const goodSide = { bpm: 150, clean: 3, parts: [{ id: 'p', text: 'bridge', done: true }] };

test('songs: a skill is ready with no open parts, at song speed, after enough clean runs', () => {
  eq(songSide(songDoc({ guitar: goodSide }), 'guitar', BOOK).ready, true);
  eq(songSide(songDoc({ guitar: { ...goodSide, bpm: 149 } }), 'guitar', BOOK).checks, [true, false, true]);
  eq(songSide(songDoc({ guitar: { ...goodSide, clean: 2 } }), 'guitar', BOOK).checks, [true, true, false]);
  eq(songSide(songDoc({ guitar: { ...goodSide, parts: [{ id: 'p', text: 'x', done: false }] } }), 'guitar', BOOK).checks, [false, true, true]);
});

test('songs: an untouched skill has passed nothing, and a song needs all its skills', () => {
  eq(songSide(songDoc(), 'vocals', BOOK).checks, [false, false, false]);
  eq(songReady(songDoc({ guitar: goodSide }), BOOK), false);
  eq(songReady(songDoc({ guitar: goodSide, vocals: goodSide }), BOOK), true);
  eq(songReady(songDoc({ guitar: goodSide, skills: ['guitar'] }), BOOK), true);
});

test('songs: survive a backup, damaged ones are dropped', () => {
  const songs = { s1: songDoc({ guitar: goodSide, order: 2 }) };
  eq(cleanSongs({ ...songs, bad: { id: 'bad' }, worse: null }).bad, undefined);
  eq(songSide(parseBackup(toBackupJson({ version: 1, log: [], claimed: {}, songs })).songs.s1, 'guitar', BOOK).ready, true);
  eq(parseBackup(toBackupJson({ version: 1, log: [], claimed: {} })).songs, undefined);
});

test('songs: only changed ones are sent, and waiting ones beat the shared copy', () => {
  const a = songDoc();
  const b = songDoc({ id: 's2', title: 'Another' });
  eq(changedSongs({ s1: a, s2: b }, { s1: { ...a, bpm: 151 }, s2: b }), ['s1']);
  eq(changedSongs(undefined, { s1: a }), ['s1']);
  eq(changedSongs({ s1: a }, {}), ['s1']);
  const mine = { ...a, bpm: 160 };
  eq(adoptSongs({ s1: mine }, [a, b], { s1: true }).s1.bpm, 160);
  eq(adoptSongs({ s1: mine }, [a, b]).s1.bpm, 150);
  eq(Object.keys(adoptSongs({}, [a, b], { s1: true })), ['s2']);
});

test('songs: sorted by order, then by title', () => {
  eq(songList({ a: { id: 'a', title: 'B' }, b: { id: 'b', title: 'A' }, c: { id: 'c', title: 'Z', order: 1 } }).map(s => s.id), ['c', 'b', 'a']);
});

export function runTests() {
  return tests.map(([name, fn]) => {
    try {
      fn();
      return { name, ok: true };
    } catch (err) {
      return { name, ok: false, error: err.message };
    }
  });
}
