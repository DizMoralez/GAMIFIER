// Everything tweakable lives here. XP is derived from the log using these
// values, so changing an XP number also re-scores past entries.
// Master a song: +150 XP, once per song name in each skill (the dialog asks for the name).
// technique + noun: asks for a name and pays once per name in this skill. info: shown in the dialog.
// Old guitar and bass entries logged as "Complete a song" (no name) keep scoring 150.
import { BAND_ACTION, bandCombo } from '../shared/band.js';

const SONG = {
  id: 'song', label: 'Master a song', sub: 'Once per song', xp: 150, technique: true, noun: 'song',
  info: 'Mastered = you played it back-to-back 3 times with little to no mistakes.',
};

export const CONFIG = {
  VERSION: '1.13',
  CHARACTER: 'YANCHI',
  // Player identity: app name (footer, backup file name, page title), home screen description,
  // and the prefix of every key this app keeps on the device (each player has their own).
  APP_NAME: 'GAMIFIER',
  DESCRIPTION: "YANCHI's real-life RPG habit logger",
  STORAGE_PREFIX: 'gamifier.v1',

  // Colour of each region, group and streak (cards, bars, quest rows, level-up glow).
  COLORS: {
    fortune: '#eec42f',
    spirit: '#3fae5a',
    mastery: '#ee8a2a',
    guitar: '#ee8a2a',
    vocals: '#ec5f9c',
    bass: '#9b6bd6',
  },

  // Hour a new game day starts. Until then, sessions count for the previous day.
  // 0 means midnight.
  DAY_ROLLOVER_HOUR: 4,

  // Home screen nudge when unsaved entries have gone this long without a backup.
  BACKUP_NUDGE_DAYS: 7,

  REGIONS: {
    fortune: {
      name: 'FORTUNE',
      skill: 'School',
      startXp: 2840, // banked before v1, carried over from v0.2
      actions: [
        // recruit and retained are hidden: recruits are logged from the Scholars screen,
        // retention is logged by the monthly scheduled task (1st of the month).
        { id: 'recruit', label: 'Recruit new Scholar', xp: 500, hidden: true },
        // trial and lesson are logged by the nightly calendar sync (a lesson that is not red = delivered).
        { id: 'trial', label: 'Trial lesson', xp: 100, hidden: true },
        { id: 'lesson', label: 'Lesson delivered', xp: 50, hidden: true },
        { id: 'retained', label: 'Scholar retained 1 month', xp: 100, hidden: true },
      ],
    },
    spirit: {
      name: 'SPIRIT',
      skill: 'Meditation Practice',
      actions: [
        // choices: no timer, you pick the length. perHour 300 = 5 XP a minute, so 5 / 10 / 15 / 20 / 30 min = 25 / 50 / 75 / 100 / 150.
        // xp: what the old flat entries (logged before 1.11, without minutes) still earn.
        { id: 'guided', label: 'Guided session', sub: 'Balance app, 5 XP a minute', perHour: 300, choices: [5, 10, 15, 20, 30], xp: 50 },
        // 10 XP a minute: 5 / 10 / 15 / 20 / 30 min = 50 / 100 / 150 / 200 / 300.
        { id: 'unguided', label: 'Unguided sit', sub: '10 XP a minute', perHour: 600, choices: [5, 10, 15, 20, 30], xp: 100 },
      ],
    },
    // Mastery (see GROUPS) has no level of its own.
    // Each skill below is a region with its own XP and level.
    guitar: {
      name: 'GUITAR',
      skill: 'Guitar',
      actions: [
        // xp: what an old Setlist Run without minutes earns: counted as one hour (they were flat before 1.02, then re-scored to 90 in 1.12).
        { id: 'setlist', label: 'Setlist Run', sub: 'BLACK OPIUM and more, 90 XP an hour', perHour: 90, minutes: true, xp: 90 },
        // perHour: XP is prorated by the minutes logged (manual or from the timer).
        { id: 'practice', label: 'Practice guitar', sub: '60 XP an hour', perHour: 60, minutes: true },
        BAND_ACTION,
        { id: 'riff', label: 'Learn new riff', xp: 75 },
        SONG,
      ],
    },
    bass: {
      name: 'BASS',
      skill: 'Bass',
      actions: [
        { id: 'practice', label: 'Practice bass', sub: '60 XP an hour', perHour: 60, minutes: true },
        { id: 'riff', label: 'Learn new riff', xp: 75 },
        SONG,
      ],
    },
    vocals: {
      name: 'VOCALS',
      skill: 'Vocals',
      actions: [
        // boost: logging this first in a game day multiplies the XP of the actions in `on`
        // for the rest of that day, in this skill only.
        // A fixed 25 XP, no timer: the 15 min exercise you always do before practice. It does not count
        // as a music day for the streak (STREAKS.mastery.skip).
        { id: 'warmup', label: 'Warm-up', sub: '+20% on practice, setlist and band practice today', xp: 25,
          boost: { multiplier: 1.2, on: ['setlist', 'practice', 'band'] } },
        // stepper: asks for the minutes with "+" and "-" buttons (from min, in steps). xp: old entries without minutes.
        { id: 'setlist', label: 'Setlist Run', sub: '90 XP an hour, 15 min steps from 30 min', perHour: 90, minutes: true, xp: 90,
          stepper: { min: 30, step: 15 } },
        { id: 'practice', label: 'Practice', sub: '60 XP an hour', perHour: 60, minutes: true },
        SONG,
        // hidden: not in the skill's list; logged only through a combo (see COMBOS).
        BAND_ACTION,
      ],
    },
    // Unbuilt ideas (Production, ...) stay out of this file and out of the UI.
    // They live in the IDEAS LOG in GAMIFIER_master.md until promoted.
  },

  // Groups: one card and one screen showing several skills, each with its own level.
  // Locked skills stay hidden until `locked` is removed.
  GROUPS: {
    mastery: { name: 'MASTERY', skills: ['guitar', 'vocals', 'bass'] },
  },

  // The roster on the Scholars screen starts with these (edit there, not here).
  // ROSTER_REGION: the region whose screen links to the Scholars roster. Leave both out to turn the roster off.
  SCHOLARS: [],   // real names stay out of this public repo: the roster lives in your synced data
  ROSTER_REGION: 'fortune',

  // Combos: one button on a group screen that logs one entry per skill at once. The entries are
  // linked, so undo and delete take both. stepper: hours or minutes with "+" and "-" buttons.
  COMBOS: [
    bandCombo({ home: 'mastery', regions: ['guitar', 'vocals'], sub: 'Guitar + Vocals together, 150 XP an hour each' }),
  ],
  // Added to the delete dialog of an entry logged with others (a combo).
  LINKED_NOTE: 'The matching guitar/vocals entry goes too.',

  // Streaks, one per category. Any entry in `regions` (minus `skip` actions) makes that game day a practice day.
  // status: shown on the home screen while the current streak is at least `at` practice days. It goes when the streak breaks.
  // icon: a key of js/icons.js.
  STREAKS: {
    mastery: {
      name: 'MUSIC', regions: ['guitar', 'bass', 'vocals'], skip: ['warmup'],
      status: { name: 'IN THE POCKET', icon: 'note', at: 7 },
    },
    spirit: {
      name: 'MEDITATION', regions: ['spirit'],
      status: { name: 'FLOW STATE', icon: 'flower', at: 7 },
    },
  },

  // One rest day (a shield) per category, used automatically: the first missed day is covered
  // when the shield was not used in the last SHIELD_DAYS days. It comes back SHIELD_DAYS after it was used.
  SHIELD_DAYS: 7,

  // Old actions that no longer exist: History still names their entries (they score 0 XP).
  RETIRED: {
    'spirit.book': 'Book exercise (retired)',
    'spirit.book_new': 'Book exercise: new technique (retired)',
  },

  // Cards on the home screen, in order. A group id opens that group's screen.
  HOME: ['fortune', 'spirit', 'mastery'],

  // XP to go from one level to the next. `below: 5` covers Lv 1 to Lv 5.
  // Past the last bracket, every `bracketSize` levels costs `step` more XP.
  LEVELS: {
    brackets: [
      { below: 5, xp: 1000 },
      { below: 10, xp: 1250 },
      { below: 20, xp: 1500 },
      { below: 30, xp: 1750 },
    ],
    bracketSize: 10,
    step: 250,
  },

  // BONUS_STREAK: the streak (a key of STREAKS) whose practice days earn the streak bonus.
  BONUS_STREAK: 'mastery',
  // TODO: amount not decided yet. Added once per day to the first quest entry,
  // from day STREAK_BONUS_FROM_DAY of a streak. The UI hides the bonus line at 0.
  STREAK_BONUS_XP: 0,
  STREAK_BONUS_FROM_DAY: 2,

  // Quests, shown on the home screen and on the screen named by `home`. Finished ones move to the Quest Log. Types:
  //   done:   finished for good (done before the app tracked it).
  //   streak: `days` practice days in a row on CONFIG.STREAKS[streak]. rewardXp: paid once to `region` when it finishes.
  //   count:  counts entries of `actions` in `region` (from `since`, if set) up to `target`,
  //           on top of `startCount` already done before the app tracked it.
  //   roster: see below.
  QUESTS: [
    {
      // One-time, finished: 7 days of music in a row. The streak itself goes on (see STREAKS).
      id: 'backOnTrack',
      type: 'done',
      home: 'mastery',
      title: 'Back on Track',
      goal: 'Invite music into daily',
      rewardLine: 'Reward: Palworld for me and Mariam',
    },
    {
      id: 'inTouchWithin',
      type: 'streak',
      streak: 'spirit',
      home: 'spirit',
      title: 'In Touch Within',
      goal: 'Meditate 7 days straight',
      days: 7,
      region: 'spirit',
      rewardXp: 500,
      rewardLine: 'Reward: +500 XP and FLOW STATE',
    },
    {
      // roster: counts the ACTIVE roster (CONFIG.SCHOLARS / Scholars screen), so removing a Scholar lowers it.
      id: 'classPart1',
      grantsTitle: 'Teacher',   // shown under the name on the home screen once the quest is done
      type: 'roster',
      home: 'fortune',
      title: 'Class in Session: Part I',
      goal: 'Reach 3 Scholars',
      target: 3,
      unit: 'Scholars',
      rewardLine: 'Reward: title "Teacher"',
    },
    {
      // after: stays hidden until that quest is complete (gradual unlock).
      id: 'classPart2',
      grantsTitle: 'Senior Teacher',   // shown under the name on the home screen once the quest is done
      type: 'roster',
      home: 'fortune',
      after: 'classPart1',
      title: 'Class in Session: Part II',
      goal: 'Reach 7 Scholars',
      target: 7,
      unit: 'Scholars',
      rewardLine: 'Reward: title "Senior Teacher"',
    },
    {
      id: 'classPart3',
      grantsTitle: 'Headmaster',   // shown under the name on the home screen once the quest is done
      type: 'roster',
      home: 'fortune',
      after: 'classPart2',
      title: 'Class in Session: Part III',
      goal: 'Reach 10 Scholars',
      target: 10,
      unit: 'Scholars',
      rewardLine: 'Reward: title "Headmaster"',
    },
  ],

  // Add rewards here. unlock is one of:
  //   { type: 'quest', quest: 'backOnTrack' }   (any quest id from QUESTS)
  //   { type: 'level', region: 'spirit', level: 5 }
  REWARDS: [
    {
      id: 'palworld',
      title: 'Palworld for Yannis and Mariam',
      requirement: 'Complete "Back on Track" (7 days of music)',
      unlock: { type: 'quest', quest: 'backOnTrack' },
    },
    {
      id: 'claudePro',
      title: 'Claude Pro',
      requirement: 'Reach Fortune Lv 4 (redeem on payday)',
      unlock: { type: 'level', region: 'fortune', level: 4 },
    },
    {
      id: 'teacher',
      title: 'Title: Teacher',
      requirement: 'Complete "Class in Session: Part I" (3 Scholars)',
      unlock: { type: 'quest', quest: 'classPart1' },
    },
    {
      id: 'seniorTeacher',
      title: 'Title: Senior Teacher',
      requirement: 'Complete "Class in Session: Part II" (7 Scholars)',
      unlock: { type: 'quest', quest: 'classPart2' },
    },
    {
      // Shown in the vault only once Part III is visible.
      id: 'headmaster',
      title: 'Title: Headmaster',
      requirement: 'Complete "Class in Session: Part III" (10 Scholars)',
      unlock: { type: 'quest', quest: 'classPart3' },
    },
  ],
};
