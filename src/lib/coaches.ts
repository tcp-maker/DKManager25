export const COACH_LEVELS = [0, 1, 2, 3, 4, 5] as const;
export type CoachLevel = typeof COACH_LEVELS[number];

export const isCoachLevel = (value: unknown): value is CoachLevel =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 5;

export const normalizeCoachLevel = (value: unknown): CoachLevel => isCoachLevel(value) ? value : 0;

export const getCoachSalary = (level: CoachLevel): number => normalizeCoachLevel(level) * 10000;
export const COACH_BOOST_PERCENT_PER_STAR = 2;
export const getCoachBoostPercent = (level: CoachLevel): number => normalizeCoachLevel(level) * COACH_BOOST_PERCENT_PER_STAR;
export const getCoachBoostRate = (level: CoachLevel): number => getCoachBoostPercent(level) / 100;

/** Input is the neutral performance rating of the active lineup, excluding home and facility bonuses. */
export const getCoachMatchBonus = (neutralLineupRating: number, level: CoachLevel): number =>
  Number.isFinite(neutralLineupRating) ? Math.max(0, neutralLineupRating) * getCoachBoostRate(level) : 0;
