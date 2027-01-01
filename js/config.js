// Everything tweakable lives here. XP is derived from the log using these
// values, so changing an XP number also re-scores past entries.
// Master a song: +150 XP, once per song name in each skill (the dialog asks for the name).
// technique + noun: asks for a name and pays once per name in this skill. info: shown in the dialog.
// Old guitar and bass entries logged as "Complete a song" (no name) keep scoring 150.
import { BAND_ACTION, bandCombo } from '../shared/band.js';

// Hours taken from the calendar, from before the app. Never logged by hand.
const PAST = { id: 'past', label: 'Past hours (calendar)', hidden: true, perHour: 50, minutes: true };
const PAST_BAND = { id: 'past_band', label: 'Past rehearsal (calendar)', hidden: true, perHour: 100, minutes: true };

const SONG = {
  id: 'song', label: 'Master a song', sub: 'Once per song', xp: 150, technique: true, noun: 'song',
  info: 'Mastered = you played it back-to-back 3 times with little to no mistakes.',
};

export const CONFIG = {
  VERSION: '1.20',
  CHARACTER: 'YANCHI',
  // Player identity: app name (footer, backup file name, page title), home screen description,
  // and the prefix of every key this app keeps on the device (each player has their own).
  APP_NAME: 'GAMIFIER',
  DESCRIPTION: "YANCHI's real-life RPG habit logger",
  STORAGE_PREFIX: 'gamifier.v1',

  // Colour of each region, group and streak (cards, bars, quest rows, level-up glow).
  COLORS: {
    fortune: '#eec42f',
    spirit: '#1aa597',
    mastery: '#ee8a2a',
    guitar: '#ee8a2a',
    vocals: '#ec5f9c',
    production: '#9b6bd6',
    bass: '#a3a3a3',   // only old History entries, see REGIONS.bass
  },

  // Hour a new game day starts. Until then, sessions count for the previous day.
  // 0 means midnight.
  DAY_ROLLOVER_HOUR: 4,

  // The cards count the entries of this many days, today included. 1 shows "Today".
  CARD_DAYS: 7,
  // The home screen cards show only names, levels and bars. The numbers are one tap in.
  HOME_LEAN: true,
  // Dark mode follows the phone's setting. The switch itself is class="auto-dark" on <html> in index.html,
  // so the first paint is already right; tools/build.py takes it out for a player without this line.
  AUTO_DARK: true,
  // 'winter': the GBA-style look in css/winter.css, with the mountain scene and the home screen laid out for it.
  // The switch is class="winter" on <html> in index.html; tools/build.py takes it out for a player without this line.
  THEME: 'winter',
  // The home screen's sky follows the sun over this point (js/sky.js). Leave out for none.
  SKY: { lat: 43.24, lon: 76.95 },
  // The big MEDITATE button on the home screen (winter only). actions: what it offers. minutes: timer lengths.
  QUICK_SIT: { region: 'spirit', label: 'MEDITATE', actions: ['guided', 'unguided'], minutes: [5, 10, 15, 20, 30] },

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
      skill: 'Spirit',
      // The card shows this region's streak and status instead of a description, and its screen starts with them.
      cardStreak: true,
      // Actions with `set: <id>` are listed under that heading, the others below it.
      sets: [{ id: 'meditation', label: 'MEDITATION', icon: 'lotus' }],
      actions: [
        // choices: no timer, you pick the length. perHour 300 = 5 XP a minute, so 5 / 10 / 15 / 20 / 30 min = 25 / 50 / 75 / 100 / 150.
        // xp: what the old flat entries (logged before 1.11, without minutes) still earn.
        { id: 'guided', set: 'meditation', label: 'Guided sesh', sub: 'Balance app', perHour: 300, choices: [5, 10, 15, 20, 30], xp: 50 },
        // 10 XP a minute: 5 / 10 / 15 / 20 / 30 min = 50 / 100 / 150 / 200 / 300.
        { id: 'unguided', set: 'meditation', label: 'Unguided sesh', perHour: 600, choices: [5, 10, 15, 20, 30], xp: 100 },
        // Flat per session, however long it was. when: a dialog that can set an earlier start time.
        { id: 'banya', label: 'Banya', sub: 'Per session, any length', xp: 100, when: true },
        { id: 'yoga', label: 'Yoga', sub: 'Per session, any length', xp: 150, when: true },
        // Retired: nothing logs these now. Kept so old rows keep their names; they pay no XP and History leaves them out.
        { id: 'sleep', label: 'Sleep', xp: 0, hidden: true, status: true },
        { id: 'feel', label: 'Sanity check', xp: 0, hidden: true, status: true },
        { id: 'routine', label: 'Morning routine', xp: 0, hidden: true, status: true },
      ],
    },
    // Mastery (see GROUPS) has no level of its own.
    // Each skill below is a region with its own XP and level.
    guitar: {
      name: 'GUITAR',
      icon: 'img/skill-guitar.png',
      skill: 'Guitar',
      actions: [
        // xp: what an old Setlist Run without minutes earns: counted as one hour (they were flat before 1.02, then re-scored to 90 in 1.12).
        { id: 'setlist', label: 'Setlist Run', sub: 'BLACK OPIUM and more', perHour: 90, minutes: true, xp: 90 },
        // perHour: XP is prorated by the minutes logged (manual or from the timer).
        { id: 'practice', label: 'Practice guitar', perHour: 60, minutes: true },
        BAND_ACTION,
        // hidden: logged through the Pre-heat button (see COMBOS).
        { id: 'preheat', label: 'Pre-heat Neck Warm-up', xp: 25, hidden: true },
        PAST,
        PAST_BAND,
        { id: 'riff', label: 'Learn new riff', xp: 75 },
        SONG,
      ],
    },
    production: {
      name: 'PRODUCTION',
      icon: 'img/skill-production.png',
      skill: 'Music production',
      // Hours pay no XP, they are a counter. `hours` were counted from the calendar up to and including `until`;
      // sessions logged for later days add to them.
      hoursBase: { hours: 351, until: '2026-12-24' },
      actions: [
        // logged: what the entry is called in History. session: asks for a tag, hours, a song and how it went. A session pays xp, a success xp + bonus.
        { id: 'session', label: 'Log session', logged: 'Studio session', sub: 'Any session pays, a success pays more', session: true, xp: 25, bonus: 50,
          tags: ['REC', 'MIX', 'EDIT', 'CREATE'] },
        // part: a finished part of a song, ticked on its quest (type 'parts'), which also sets the XP.
        { id: 'part', label: 'Song part finished', hidden: true, part: true },
        PAST,
      ],
    },
    // Not in GROUPS, so it shows nowhere. It stays here so its old entries keep their name and their streak days.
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
      icon: 'img/skill-vocals.png',
      skill: 'Vocals',
      actions: [
        // boost: logging this first in a game day multiplies the XP of the actions in `on`
        // for the rest of that day, in this skill only.
        // A fixed 25 XP, no timer: the 15 min exercise you always do before practice. It does not count
        // as a music day for the streak (STREAKS.mastery.skip).
        { id: 'warmup', label: 'Warm-up', sub: '+20% on practice, setlist and band practice today', xp: 25,
          boost: { multiplier: 1.2, on: ['setlist', 'practice', 'band'] },
          // checklist: tapping the action opens these as tickable steps, with LOG underneath.
          checklist: [
            { title: 'Диафрагма', items: ['шипение (Ш-ш-ш / С-с-с)', 'опора (ХА! / ФУХ! / ПФ!)'] },
            { title: 'Артикуляция', items: ['иголка', 'покусывание языка', 'круговые вращения (пока язык свободный)'] },
            { title: 'Интонация', items: ['M-m-m (мычание по гамме)', 'Мам (открытый слог «мам»)', 'lip roll', 'глиссандо вверх-вниз', 'прыжки по октавам (I-i-i)'] },
            { title: 'Расщеп', items: ['штробас (vocal fry)', 'капризный ребёнок', 'зов на улице (Хэй! Оу!)'] },
          ] },
        // stepper: asks for the minutes with "+" and "-" buttons (from min, in steps). xp: old entries without minutes.
        { id: 'setlist', label: 'Setlist Run', sub: '15 min steps from 30 min', perHour: 90, minutes: true, xp: 90,
          stepper: { min: 30, step: 15 } },
        { id: 'practice', label: 'Practice', perHour: 60, minutes: true },
        SONG,
        // hidden: not in the skill's list; logged only through a combo (see COMBOS).
        BAND_ACTION,
        PAST,
        PAST_BAND,
      ],
    },
    // Unbuilt ideas stay out of this file and out of the UI.
    // They live in the IDEAS LOG in GAMIFIER_master.md until promoted.
  },

  // Groups: one card and one screen showing several skills, each with its own level.
  // Locked skills stay hidden until `locked` is removed.
  GROUPS: {
    mastery: { name: 'MASTERY', skills: ['guitar', 'vocals', 'production'] },
  },

  // The roster on the Scholars screen starts with these (edit there, not here).
  // ROSTER_REGION: the region whose screen links to the Scholars roster. Leave both out to turn the roster off.
  SCHOLARS: [],   // real names stay out of this public repo: the roster lives in your synced data
  ROSTER_REGION: 'fortune',

  // Songs: a mastery checklist per song (js/songs.js), opened from the screen named by `home`. The songs themselves
  // are added in the app and stay in the synced data, never here. cleanRuns: how many in a row make a skill ready.
  SONGBOOK: { home: 'mastery', skills: ['guitar', 'vocals'], practice: 'practice', master: 'song', cleanRuns: 3 },

  // Combos: one button on a group screen that logs one entry per skill at once. The entries are
  // linked, so undo and delete take both. stepper: hours or minutes with "+" and "-" buttons.
  COMBOS: [
    // checklist: a flat habit with steps to tick, not a timed session.
    { id: 'preheat', home: 'mastery', label: 'Pre-heat Neck Warm-up', sub: 'Before every rehearsal and concert',
      writes: [{ region: 'guitar', action: 'preheat' }],
      checklist: [{ items: ['1 min of light jumping to get warm', '1 min shoulder rolls and arm circles', '1 min slow nods and head turns',
        '1 min gentle side tilts and upper-back rotations', '1 min headbang ramp: small to medium, from knees and upper back'] }] },
    bandCombo({ home: 'mastery', regions: ['guitar', 'vocals'], sub: 'Guitar + Vocals together' }),
  ],
  // Added to the delete dialog of an entry logged with others (a combo).
  LINKED_NOTE: 'The matching guitar/vocals entry goes too.',

  // Streaks, one per category. Any entry in `regions` (minus `skip` actions) makes that game day a practice day.
  // status: shown on the home screen while the current streak is at least `at` practice days. It goes when the streak breaks.
  // icon: a key of js/icons.js. title: the panel's heading, "<name> STREAK" when not set.
  STREAKS: {
    mastery: {
      name: 'MUSIC', regions: ['guitar', 'bass', 'vocals', 'production'], skip: ['warmup', 'preheat', 'part', 'past', 'past_band'],
      status: { name: 'IN THE POCKET', icon: 'notes', at: 7 },
    },
    spirit: {
      name: 'FLOW STATE', title: 'FLOW STATE', regions: ['spirit'], skip: ['sleep', 'feel', 'routine'],
      status: { name: 'FLOW STATE', icon: 'lotus', at: 7 },
    },
  },

  // The private tracker: a button, a calendar and a warning after some days in a row. What it counts comes from a
  // setup code pasted in Settings and stays on the device (js/tracker.js).
  PRIVATE: true,

  // The character changes with what you do (js/tracker.js, avatarState). Each state shows your own sprite from
  // Settings, or the everyday one. kinds: what puts you in a state, and for how many minutes after logging it.
  // 'private' comes from the tracker.
  AVATAR: {
    states: [
      { id: 'everyday', label: 'EVERYDAY' }, { id: 'private', label: '' }, { id: 'meditating', label: 'MEDITATING' },
      { id: 'music', label: 'GUITAR + MUSIC' }, { id: 'teaching', label: 'TEACHING' },
    ],
    kinds: [
      { id: 'meditating', minutes: 30, regions: ['spirit'], actions: ['guided', 'unguided'] },
      { id: 'music', minutes: 60, regions: ['guitar', 'vocals', 'production'], skip: ['past', 'past_band', 'part'] },
      { id: 'teaching', minutes: 60, regions: ['fortune'], actions: ['lesson', 'trial'] },
    ],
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
  //   parts:  a song in stages. A stage opens once every part of the one before it is finished. A part pays `partXp`
  //           (or its own `xp`) once, to the region's `part` action. done: finished before the app tracked it, pays nothing.
  // color: a key of COLORS, when it should differ from `home`.
  QUESTS: [
    {
      id: 'songSheIsTheDevil', type: 'done', home: 'mastery', color: 'production',
      title: 'She Is the Devil', goal: 'Release the song', rewardLine: 'Released 13.06.25',
    },
    {
      id: 'songHuman', type: 'done', home: 'mastery', color: 'production',
      title: 'Human', goal: 'Release the song', rewardLine: 'Released 21.05.26',
    },
    {
      id: 'songCrybaby', type: 'done', home: 'mastery', color: 'production',
      title: 'Crybaby', goal: 'Release the song', rewardLine: 'Released 18.08.26',
    },
    {
      id: 'songNeverAgain', type: 'parts', home: 'mastery', color: 'production', region: 'production',
      title: 'NEVER AGAIN',
      goal: 'Record, mix, master, release',
      partXp: 100,
      stages: [
        { label: 'Recording', parts: [
          { id: 'drums', label: 'Drums', done: true },
          { id: 'guitar', label: 'Guitar', done: true },
          { id: 'bass', label: 'Bass', done: true },
          { id: 'vocals', label: 'Vocals' },
        ] },
        { label: 'Mix', parts: [{ id: 'mix', label: 'Mix' }] },
        { label: 'Master', parts: [{ id: 'master', label: 'Master' }] },
        { label: 'Release', parts: [{ id: 'release', label: 'Release', xp: 300 }] },
      ],
      rewardLine: 'Reward: +100 XP a part, +300 XP on release',
    },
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
      grantsTitle: 'Tutor',   // shown under the name on the home screen once the quest is done
      type: 'roster',
      home: 'fortune',
      title: 'Class in Session: Part I',
      goal: 'Reach 3 Scholars',
      target: 3,
      unit: 'Scholars',
      rewardLine: 'Reward: title "Tutor"',
    },
    {
      // after: stays hidden until that quest is complete (gradual unlock).
      id: 'classPart2',
      grantsTitle: 'Teacher',   // shown under the name on the home screen once the quest is done
      type: 'roster',
      home: 'fortune',
      after: 'classPart1',
      title: 'Class in Session: Part II',
      goal: 'Reach 5 Scholars',
      target: 5,
      unit: 'Scholars',
      rewardLine: 'Reward: title "Teacher"',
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
      // The ids of the title rewards are older than their names. Claims are saved by id, so they stay.
      id: 'teacher',
      title: 'Title: Tutor',
      requirement: 'Complete "Class in Session: Part I" (3 Scholars)',
      unlock: { type: 'quest', quest: 'classPart1' },
    },
    {
      id: 'seniorTeacher',
      title: 'Title: Teacher',
      requirement: 'Complete "Class in Session: Part II" (5 Scholars)',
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
