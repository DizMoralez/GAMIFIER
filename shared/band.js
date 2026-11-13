// BLACK OPIUM band practice, defined once for every player config that has it.
// Each player logs their own band practice: there is no shared log between players.

// hidden: not in a skill's list; logged only through the band combo below.
export const BAND_ACTION = { id: 'band', label: 'BLACK OPIUM: Band practice', perHour: 150, minutes: true, hidden: true };

// One button on a group screen that logs one band entry per skill in `regions`, linked so undo and delete take them all.
export const bandCombo = ({ home, regions, sub }) => ({
  id: 'bandPractice',
  label: 'BLACK OPIUM: BAND PRACTICE',
  sub,
  home,
  stepper: { min: 60, step: 60, unit: 'hours' },
  writes: regions.map(region => ({ region, action: BAND_ACTION.id })),
});
