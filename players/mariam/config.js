// MARIAM's game. Same engine and screens as GAMIFIER; only this content differs.
// Everything tweakable lives here. XP is derived from the log using these values,
// so changing an XP number also re-scores past entries.
// Design notes and open items: MARIAM_master.md (next to the GAMIFIER folder).
import { BAND_ACTION, bandCombo } from '../../shared/band.js';

const MUSIC_BOOSTED = ['setlist', 'practice', 'band'];

// time: 15 min steps, 30 min to start with, 8 hours at most per entry.
const TIME = { min: 15, step: 15, start: 30, max: 480 };

const SETLIST = { id: 'setlist', label: 'Setlist Run', sub: '+20% on a warm-up day', xp: 50 };
const PRACTICE = { id: 'practice', label: 'Practice', sub: '60 XP an hour', perHour: 60, minutes: true, stepper: TIME };
// technique + noun: asks for a name and pays once per name (per skill and per action).
const song = xp => ({
  id: 'song', label: 'Master a song', sub: 'Once per song', xp, technique: true, noun: 'song',
  info: 'Mastered means you play it at the original tempo 3 times in a row.',
});

export const CONFIG = {
  VERSION: '1.0',
  CHARACTER: 'MARIAM',
  APP_NAME: 'MARIAM',
  DESCRIPTION: "MARIAM's real-life RPG habit logger",
  STORAGE_PREFIX: 'mariam.v1',

  // Red is kept for "not held" in GAMIFIER, so none of these is red.
  COLORS: {
    music: '#ee8a2a',
    vocals: '#ec5f9c',
    violin: '#2bb3a3',
    bass: '#4f8fe0',
    studio: '#9b6bd6',
  },

  DAY_ROLLOVER_HOUR: 4,
  BACKUP_NUDGE_DAYS: 7,

  REGIONS: {
    vocals: {
      name: 'VOCALS',
      skill: 'Vocals',
      actions: [
        // oncePerDay: the button is done for the game day after one entry (a second one would pay 0).
        // boost: logged first in a game day, it multiplies `on` actions in every skill of `regions` for the rest of that day.
        { id: 'warmup', label: 'Warm-up', sub: '10 min or more. +20% on practice and setlist today', doneSub: 'Done today. +20% is active',
          xp: 25, oncePerDay: true, boost: { multiplier: 1.2, on: MUSIC_BOOSTED, regions: ['vocals', 'violin', 'bass'] } },
        SETLIST,
        PRACTICE,
        song(100),
        // hidden: logged through the band combo (see COMBOS) and the "featured in a video" bonus (TikTok Studio).
        BAND_ACTION,
        { id: 'featured', label: 'Featured in a video', xp: 50, hidden: true },
      ],
    },
    violin: {
      name: 'VIOLIN',
      skill: 'Violin',
      actions: [
        SETLIST,
        PRACTICE,
        { id: 'riff', label: 'Master a riff', sub: 'Once per riff', xp: 75, technique: true, noun: 'riff' },
        song(150),
        { id: 'featured', label: 'Featured in a video', xp: 50, hidden: true },
      ],
    },
    bass: {
      name: 'BASS',
      skill: 'Bass',
      // locked + unlockable: fogged with an UNLOCK button until she unlocks it, then open for good.
      locked: true,
      unlockable: true,
      actions: [
        SETLIST,
        PRACTICE,
        song(100),
      ],
    },
    studio: {
      name: 'TIKTOK STUDIO',
      skill: 'Ideas, record, edit, post',
      // ideas: the screen shows the idea pipeline (see engine ideaList).
      ideas: true,
      actions: [
        { id: 'idea', label: 'New idea', sub: 'A title, and a rubric if you like', xp: 10, idea: true },
        // stage: marks that pip on the idea being worked on. feature: asks which skill the video features;
        // that skill also gets its `action` (+50), logged with the record entry as one undoable group.
        { id: 'record', label: 'Record a video', sub: 'Featuring a skill pays it +50 too', xp: 50, stage: 'R',
          feature: { regions: ['vocals', 'violin'], action: 'featured' } },
        { id: 'edit', label: 'Edit a video', sub: '120 XP an hour', perHour: 120, minutes: true, stage: 'E', stepper: TIME },
        // fulfils: posting moves the idea to Fulfilled and clears the selection. The only action the TikTok streak counts.
        { id: 'post', label: 'Post a video', sub: 'Keeps the TikTok streak going', xp: 100, stage: 'P', fulfils: true },
      ],
    },
  },

  // A group card has no level of its own: each skill shows its own level and bar.
  GROUPS: {
    music: { name: 'MUSIC', skills: ['vocals', 'violin', 'bass'] },
  },

  COMBOS: [
    bandCombo({ home: 'music', regions: ['vocals'], sub: 'Vocals, 150 XP an hour' }),
  ],
  LINKED_NOTE: 'The entry logged with it goes too.',

  // Streak keys match the screen they show on (the MUSIC group, the TIKTOK STUDIO region).
  STREAKS: {
    music: {
      name: 'MUSIC', regions: ['vocals', 'violin', 'bass'], skip: ['warmup'],
      status: { name: 'IN THE POCKET', icon: 'note', at: 7 },
    },
    // Only "Post a video" counts. No status chip yet (IDEAS_LOG.md).
    // carry: she posted Nov 6-12 before the app existed (Back Online). Those days keep her streak going
    // but pay no XP and do not count for Ride the Wave.
    studio: { name: 'TIKTOK', regions: ['studio'], skip: ['idea', 'record', 'edit'], carry: { from: '2026-11-06', to: '2026-11-12' } },
  },
  SHIELD_DAYS: 7,

  RETIRED: {},

  HOME: ['music', 'studio'],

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

  // Not decided yet (same as GAMIFIER). The UI hides the bonus at 0.
  BONUS_STREAK: 'music',
  STREAK_BONUS_XP: 0,
  STREAK_BONUS_FROM_DAY: 2,

  QUESTS: [
    {
      // Done before the app existed: 7 days of posting in a row. Grants her permanent title.
      id: 'backOnline',
      type: 'done',
      home: 'studio',
      title: 'Back Online',
      goal: 'Post 7 days in a row',
      grantsTitle: 'Prime Time',
      rewardLine: 'Reward: title "Prime Time"',
    },
    {
      // Counts posts logged in the app only (not the carried week). A shield-covered day does not break it.
      id: 'rideTheWave',
      type: 'streak',
      streak: 'studio',
      home: 'studio',
      title: 'Ride the Wave',
      goal: 'Post 7 days in a row',
      days: 7,
      region: 'studio',
      rewardXp: 500,
      rewardLine: 'Reward: +500 XP to TikTok Studio',
    },
  ],

  // No rewards yet: the Reward Vault stays hidden while this is empty.
  REWARDS: [],
};
