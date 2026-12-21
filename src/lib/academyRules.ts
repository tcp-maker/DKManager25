export const ACADEMY_LEVELS = [0,1,2,3,4,5] as const;
export type AcademyLevel = typeof ACADEMY_LEVELS[number];
export const ACADEMY_CYCLE_WEEKS = 22;
export const RETIREMENT_AGE = 40;
export const ACADEMY_RULES = [
  {cost:0,talents:0,minAsi:0,maxAsi:0},
  {cost:10000,talents:1,minAsi:40,maxAsi:45},
  {cost:15000,talents:1,minAsi:43,maxAsi:48},
  {cost:25000,talents:2,minAsi:46,maxAsi:51},
  {cost:35000,talents:2,minAsi:49,maxAsi:54},
  {cost:50000,talents:3,minAsi:52,maxAsi:57},
] as const;
export const isAcademyLevel = (value:unknown):value is AcademyLevel =>
  ACADEMY_LEVELS.some(level=>level===value);
export const normalizeAcademyLevel = (value:unknown):AcademyLevel => isAcademyLevel(value)?value:0;
export const getAcademyWeeklyCost = (level:unknown):number => ACADEMY_RULES[normalizeAcademyLevel(level)].cost;
/** Number of settled weeks before the current week in the 22-round career. */
export const getCareerWeekIndex = (season:number,week:number):number =>
  Math.max(0,(season-1)*ACADEMY_CYCLE_WEEKS+week-1);
