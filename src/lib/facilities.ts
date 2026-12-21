export const MAX_FACILITY_LEVEL = 5;

export const TRAINING_FACILITY_COSTS = [750000, 900000, 1200000, 1500000] as const;
export const MEDICAL_FACILITY_COSTS = [600000, 750000, 950000, 1200000] as const;

export const clampFacilityLevel = (level: unknown): number =>
  typeof level === 'number' && Number.isFinite(level)
    ? Math.max(1, Math.min(MAX_FACILITY_LEVEL, Math.round(level)))
    : 1;

export const getFacilityUpgradeCost = (
  level: number,
  costs: readonly number[],
): number | null => {
  const safeLevel = clampFacilityLevel(level);
  if (safeLevel >= MAX_FACILITY_LEVEL) return null;
  return costs[safeLevel - 1] ?? null;
};

export const getTrainingMatchBonus = (level: number): number =>
  (clampFacilityLevel(level) - 1) * 1.5;

export const getMedicalMatchBonus = (level: number): number =>
  (clampFacilityLevel(level) - 1) * 1;

/** Level 1 is covered by ordinary club/stadium operating costs. */
export const getTrainingWeeklyMaintenance = (level: unknown): number =>
  (clampFacilityLevel(level) - 1) * 3000;

export const getMedicalWeeklyMaintenance = (level: unknown): number =>
  (clampFacilityLevel(level) - 1) * 2000;
