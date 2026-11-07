// Everything tweakable lives here. XP is derived from the log using these
// values, so changing an XP number also re-scores past entries.
export const CONFIG = {
  VERSION: '1.09',
  CHARACTER: 'YANCHI',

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
        { id: 'guided', label: 'Guided session', sub: 'Balance app', xp: 50, timed: true },
        { id: 'unguided', label: 'Unguided sit', xp: 100, timed: true },
        { id: 'book', label: 'Book exercise', sub: 'Mindfulness in Plain English', xp: 150, note: true },
        // technique: asks for a name, once per name. fallback: offered on a duplicate.
        { id: 'book_new', label: 'Book exercise: new technique', xp: 250, note: true, technique: true, fallback: 'book' },
      ],
    },
    // Mastery (see GROUPS) has no level of its own.
    // Each skill below is a region with its own XP and level.
    guitar: {
      name: 'GUITAR',
      skill: 'Guitar',
      actions: [
        // xp: what an old Setlist Run without minutes still earns (they were flat before 1.02).
        { id: 'setlist', label: 'Setlist Run', sub: 'BLACK OPIUM and more, 90 XP an hour', perHour: 90, minutes: true, xp: 50 },
        // perHour: XP is prorated by the minutes logged (manual or from the timer).
        { id: 'practice', label: 'Practice guitar', sub: '60 XP an hour', perHour: 60, minutes: true },
        { id: 'band', label: 'BLACK OPIUM: Band practice', perHour: 150, minutes: true, hidden: true },
        { id: 'riff', label: 'Learn new riff', xp: 75 },
        { id: 'song', label: 'Complete a song', xp: 150 },
      ],
    },
    bass: {
      name: 'BASS',
      skill: 'Bass',
      actions: [
        { id: 'practice', label: 'Practice bass', sub: '60 XP an hour', perHour: 60, minutes: true },
        { id: 'riff', label: 'Learn new riff', xp: 75 },
        { id: 'song', label: 'Complete a song', xp: 150 },
      ],
    },
    vocals: {
      name: 'VOCALS',
      skill: 'Vocals',
      actions: [
        // boost: logging this first in a game day multiplies the XP of the actions in `on`
        // for the rest of that day, in this skill only. minMinutes: shorter sessions are refused.
        { id: 'warmup', label: 'Warm-up', sub: '10 min or more. +20% on practice, setlist and band practice today', xp: 25, timed: true, minMinutes: 10,
          boost: { multiplier: 1.2, on: ['setlist', 'practice', 'band'] } },
        // stepper: asks for the minutes with "+" and "-" buttons (from min, in steps). xp: old entries without minutes.
        { id: 'setlist', label: 'Setlist Run', sub: '90 XP an hour, 15 min steps from 30 min', perHour: 90, minutes: true, xp: 50,
          stepper: { min: 30, step: 15 } },
        { id: 'practice', label: 'Practice', sub: '60 XP an hour', perHour: 60, minutes: true },
        // technique + noun: asks for a name and pays once per name in this skill. info: shown in the dialog.
        { id: 'song', label: 'Master a song', sub: 'Once per song', xp: 100, technique: true, noun: 'song',
          info: 'Mastered = you can play it at original tempo 3 times in a row.' },
        // hidden: not in the skill's list; logged only through a combo (see COMBOS).
        { id: 'band', label: 'BLACK OPIUM: Band practice', perHour: 150, minutes: true, hidden: true },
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
  SCHOLARS: ['Aruzhan', 'Shamil', 'Dmitry', 'Ariana'],

  // Combos: one button on a group screen that logs one entry per skill at once. The entries are
  // linked, so undo and delete take both. stepper: hours or minutes with "+" and "-" buttons.
  COMBOS: [
    {
      id: 'bandPractice',
      label: 'BLACK OPIUM: BAND PRACTICE',
      sub: 'Guitar + Vocals together, 150 XP an hour each',
      home: 'mastery',
      stepper: { min: 60, step: 60, unit: 'hours' },
      writes: [{ region: 'guitar', action: 'band' }, { region: 'vocals', action: 'band' }],
    },
  ],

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

  // TODO: amount not decided yet. Added once per day to the first quest entry,
  // from day STREAK_BONUS_FROM_DAY of a streak. The UI hides the bonus line at 0.
  STREAK_BONUS_XP: 0,
  STREAK_BONUS_FROM_DAY: 2,

  // Quests, shown on the home screen and on the screen named by `home`. Two types:
  //   streak: any entry in `regions` counts as a day; complete after `days` days in a row.
  //   count:  counts entries of `actions` in `region` (from `since`, if set) up to `target`,
  //           on top of `startCount` already done before the app tracked it.
  // Only the first streak quest drives the streak bonus.
  QUESTS: [
    {
      id: 'backOnTrack',
      type: 'streak',
      home: 'mastery',
      title: 'Back on Track',
      regions: ['guitar', 'bass', 'vocals'],
      goal: 'Invite music into daily',
      days: 7,
      rewardLine: 'Reward: Palworld for me and Mariam',
    },
    {
      // roster: counts the ACTIVE roster (CONFIG.SCHOLARS / Scholars screen), so removing a Scholar lowers it.
      id: 'classPart1',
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
      requirement: 'Complete the "Back on Track" week',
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
