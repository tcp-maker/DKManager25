export const FORMATIONS = ['4-4-2','5-3-2','3-5-2','4-1-2-1-2','4-3-3','4-2-3-1'] as const;
export type Formation = typeof FORMATIONS[number];
export const DEFAULT_FORMATION: Formation = '4-4-2';
export const isFormation = (value:unknown):value is Formation => FORMATIONS.some(formation=>formation===value);
export const normalizeFormation = (value:unknown):Formation => isFormation(value)?value:DEFAULT_FORMATION;

export const MAX_FORMATION_RATING_BONUS=2;
export const MIN_FORMATION_RATING_BONUS=-12;
