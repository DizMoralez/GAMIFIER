// Runs in the browser (tests/index.html) and in macOS JavaScriptCore (tests/run-jsc.js).
import { CONFIG } from '../js/config.js';
import {
  levelCost, levelFromXp, xpToReach, dayNumber, questDays, currentStreak, longestStreak,
  questWeek, scoreLog, regionStats, techniqueTaken, rewardStates, backupStatus, questProgress,
} from '../js/engine.js';
import { createStore, parseBackup, toBackupJson } from '../js/storage.js';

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
    ['fortune', 'retained', 100], ['spirit', 'guided', 50], ['spirit', 'unguided', 100], ['spirit', 'book', 150],
    ['spirit', 'book_new', 250], ['guitar', 'setlist', 50], ['guitar', 'riff', 75], ['guitar', 'song', 150],
    ['bass', 'riff', 75], ['bass', 'song', 150],
    ['vocals', 'warmup', 25], ['vocals', 'setlist', 50], ['vocals', 'song', 100]];
  for (const [region, action, xp] of cases) eq(totalXp([entry(region, action, at(0))]), xp);
});

test('xp: deleting an entry recalculates level and total', () => {
  const log = Array.from({ length: 4 }, (_, i) => entry('spirit', 'book_new', at(i)));
  eq(regionStats(log, CONFIG, at(3)).spirit.level, 2);
  eq(regionStats(log.slice(1), CONFIG, at(3)).spirit.total, 750);
  eq(regionStats(log.slice(1), CONFIG, at(3)).spirit.level, 1);
});

test('class quests: Teacher 3, Senior Teacher 7, Headmaster 10, counted from the active roster', () => {
  const q = id => CONFIG.QUESTS.find(x => x.id === id);
  const names = n => Array.from({ length: n }, (_, i) => 'S' + i);
  eq(questProgress(q('classPart1'), [], CONFIG, at(0), names(2)), { done: 2, target: 3, complete: false });
  eq(questProgress(q('classPart1'), [], CONFIG, at(0), names(3)).complete, true);
  eq(questProgress(q('classPart2'), [], CONFIG, at(0), names(6)).complete, false);
  eq(questProgress(q('classPart2'), [], CONFIG, at(0), names(7)).complete, true);
  eq(questProgress(q('classPart3'), [], CONFIG, at(0), names(12)), { done: 10, target: 10, complete: true });
  eq(questProgress(q('classPart3'), [], CONFIG, at(0), names(9)).complete, false);
});

test('class rewards follow the roster: removing a Scholar locks the title again', () => {
  const names = n => Array.from({ length: n }, (_, i) => 'S' + i);
  const st = n => Object.fromEntries(rewardStates([], {}, CONFIG, names(n)).map(r => [r.id, r.state]));
  eq([st(3).teacher, st(3).seniorTeacher, st(3).headmaster], ['unlocked', 'locked', 'locked']);
  eq([st(7).seniorTeacher, st(7).headmaster], ['unlocked', 'locked']);
  eq(st(10).headmaster, 'unlocked');
  eq(st(6).seniorTeacher, 'locked');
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
  eq(totalXp(runsOn(0, 1, 2)), 150);
});

test('bonus: pays from day 2, once per day, resets after a gap', () => {
  const cfg = withBonus(10);
  eq(totalXp(runsOn(0), cfg), 50);
  eq(totalXp(runsOn(0, 1), cfg), 110);
  eq(totalXp(runsOn(0, 1, 2), cfg), 170);
  eq(totalXp([...runsOn(0), run(1, 9), run(1, 21)], cfg), 160);
  eq(totalXp(runsOn(0, 1, 3), cfg), 160);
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

test('setlist: 90 XP an hour with minutes, old entries without minutes keep 50', () => {
  const xp = minutes => totalXp([entry('guitar', 'setlist', at(0), { minutes })]);
  eq([xp(60), xp(30), xp(20)], [90, 45, 30]);
  eq(totalXp([entry('guitar', 'setlist', at(0))]), 50);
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
  eq([s.get(warm.id), s.get(setlist.id), s.get(practice.id)], [25, 60, 54]);
});

test('warm-up: no boost before it, the next day, on songs, or for other skills', () => {
  const xp = (log, i) => scoreLog(log, CONFIG).get(log[i].id);
  eq(xp([entry('vocals', 'setlist', at(0, 17)), entry('vocals', 'warmup', at(0, 18))], 0), 50);
  eq(xp([entry('vocals', 'warmup', at(0)), entry('vocals', 'setlist', at(1))], 1), 50);
  eq(xp([entry('vocals', 'warmup', at(0)), entry('vocals', 'song', at(0, 21), { technique: 'a' })], 1), 100);
  eq(xp([entry('vocals', 'warmup', at(0)), entry('guitar', 'setlist', at(0, 21), { minutes: 60 })], 1), 90);
  eq(xp([entry('vocals', 'warmup', at(0, 23)), entry('vocals', 'setlist', at(1, 1))], 1), 60);
});

test('warm-up: deleting it removes the boost, a second one changes nothing', () => {
  const warm = entry('vocals', 'warmup', at(0, 18));
  const setlist = entry('vocals', 'setlist', at(0, 20));
  eq(totalXp([setlist]), 50);
  eq(totalXp([warm, setlist]), 85);
  eq(totalXp([warm, entry('vocals', 'warmup', at(0, 19)), setlist]), 110);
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

test('streak quest progress matches the week and streak', () => {
  const q = CONFIG.QUESTS.find(x => x.type === 'streak');
  const p = questProgress(q, runsOn(0, 1, 2), CONFIG, at(2));
  eq([p.done, p.target, p.streak, p.complete, p.cleared], [3, 7, 3, false, false]);
});

// ----- techniques -----

test('technique: duplicates ignore case and extra spaces', () => {
  const log = [entry('spirit', 'book_new', at(0), { technique: 'Breath Counting' })];
  eq(techniqueTaken(log, CONFIG, 'breath  counting '), true);
  eq(techniqueTaken(log, CONFIG, 'Body scan'), false);
});

test('technique: deleting the entry frees the name; a regular exercise never claims it', () => {
  eq(techniqueTaken([], CONFIG, 'Breath Counting'), false);
  const regular = [entry('spirit', 'book', at(0), { technique: 'Breath Counting' })];
  eq(techniqueTaken(regular, CONFIG, 'Breath Counting'), false);
});

test('technique: names are claimed per skill', () => {
  const song = [entry('vocals', 'song', at(0), { technique: 'Black Opium' })];
  eq(techniqueTaken(song, CONFIG, 'black  opium', 'vocals'), true);
  eq(techniqueTaken(song, CONFIG, 'Black Opium', 'spirit'), false);
  eq(techniqueTaken(song, CONFIG, 'Another song', 'vocals'), false);
});

// ----- rewards -----

const palworld = (log, claimed = {}) => rewardStates(log, claimed, CONFIG)[0].state;

test('reward: locked at 6 days, unlocked at 7', () => {
  eq(palworld(runsOn(0, 1, 2, 3, 4, 5)), 'locked');
  eq(palworld(runsOn(0, 1, 2, 3, 4, 5, 6)), 'unlocked');
});

test('reward: stays unlocked after the streak ends, relocks if the log loses a day', () => {
  eq(palworld(runsOn(0, 1, 2, 3, 4, 5, 6, 20)), 'unlocked');
  eq(palworld(runsOn(0, 1, 2, 4, 5, 6)), 'locked');
});

test('reward: claimed only applies once unlocked', () => {
  eq(palworld(runsOn(0, 1, 2, 3, 4, 5, 6), { palworld: 123 }), 'claimed');
  eq(palworld(runsOn(0), { palworld: 123 }), 'locked');
});

test('reward: level condition works for rewards added to the config', () => {
  const cfg = { ...CONFIG, REWARDS: [{ id: 'r', unlock: { type: 'level', region: 'spirit', level: 2 } }] };
  const log = Array.from({ length: 4 }, (_, i) => entry('spirit', 'book_new', at(i)));
  eq(rewardStates(log.slice(1), {}, cfg)[0].state, 'locked');
  eq(rewardStates(log, {}, cfg)[0].state, 'unlocked');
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
