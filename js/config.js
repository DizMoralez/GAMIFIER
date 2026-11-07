// Everything tweakable lives here. XP is derived from the log using these
// values, so changing an XP number also re-scores past entries.
export const CONFIG = {
  VERSION: '1.02',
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
        { id: 'recruit', label: 'Recruit new Scholar', xp: 500 },
        { id: 'trial', label: 'Trial lesson', xp: 75 },
        { id: 'lesson', label: 'Lesson delivered', xp: 50 },
        { id: 'retained', label: 'Scholar retained 1 month', xp: 100 },
        { id: 'founding', label: 'Founding Roster', xp: 15 },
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
    production: { name: 'PRODUCTION', skill: 'Production', locked: true, actions: [] },
    vocals: { name: 'VOCALS', skill: 'Vocals', locked: true, actions: [] },
  },

  // Groups: one card and one screen showing several skills, each with its own level.
  // Locked skills stay hidden until `locked` is removed.
  GROUPS: {
    mastery: { name: 'MASTERY', skills: ['guitar', 'bass', 'production', 'vocals'] },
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
      regions: ['guitar', 'bass'],
      goal: 'Invite music into daily',
      days: 7,
      rewardLine: 'Reward: Palworld for me and Mariam',
    },
    {
      id: 'backToClass',
      type: 'count',
      home: 'fortune',
      title: 'Back to Class',
      region: 'fortune',
      actions: ['recruit'],
      goal: 'Gain 7 students',
      target: 7,
      startCount: 4,       // students already gained before 7 Nov 2026
      since: '2026-11-07', // recruits logged from this day add to startCount
      unit: 'Students',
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
  ],
};
