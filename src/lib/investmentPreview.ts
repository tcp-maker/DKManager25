import type { GameState } from '../context/GameContext';
import { getWeekForecast, getStadiumChangePreview, getStadiumUpgradePreview } from './economyPreview';
import { STADIUM_UPGRADE_COST, STADIUM_CAPACITY_STEPS } from './economy';
import { getFacilityUpgradeCost, TRAINING_FACILITY_COSTS, MEDICAL_FACILITY_COSTS, getTrainingWeeklyMaintenance, getMedicalWeeklyMaintenance } from './facilities';
import { getAcademyWeeklyCost } from './academyRules';

/** Side-effect-free investment comparisons. Costs and benefit rates come from existing rules. */
export const getInvestmentOptions = (state: GameState) => {
  const baseline = getWeekForecast(state);
  const trainingCost = getFacilityUpgradeCost(state.trainingFacilityLevel, TRAINING_FACILITY_COSTS);
  const medicalCost = getFacilityUpgradeCost(state.medicalFacilityLevel, MEDICAL_FACILITY_COSTS);
  const stadium = getStadiumUpgradePreview(state);
  const option = (kind: 'training' | 'medical', cost: number | null, weeklyExtraCost: number) => ({
    kind,
    available: cost !== null,
    cost,
    affordable: cost !== null && state.budget >= cost,
    weeklyExtraCost,
    projectedWeeklyNet: baseline.averageWeekNet - weeklyExtraCost,
    projectedCashAfterPurchase: cost === null ? null : state.budget - cost,
    // These upgrades have sporting effects not monetized in the economic model.
    paybackWeeks: null as number | null,
  });
  const trainingWeeklyExtraCost = getTrainingWeeklyMaintenance(state.trainingFacilityLevel + 1)
    - getTrainingWeeklyMaintenance(state.trainingFacilityLevel);
  const medicalWeeklyExtraCost = getMedicalWeeklyMaintenance(state.medicalFacilityLevel + 1)
    - getMedicalWeeklyMaintenance(state.medicalFacilityLevel);
  return {
    baseline,
    stadiumOptions: (['expand', 'reduce'] as const).flatMap(direction => STADIUM_CAPACITY_STEPS.flatMap(seats => {
      const preview = getStadiumChangePreview(state, direction, seats);
      return preview ? [{ kind: 'stadium' as const, direction, seats, cost: preview.change.cost,
        affordable: preview.cash >= 0, weeklyNetChange: preview.netChange,
        paybackWeeks: preview.paybackWeeks, projectedCashAfterPurchase: preview.cash }] : [];
    })),
    stadium: {
      kind: 'stadium' as const,
      cost: STADIUM_UPGRADE_COST,
      affordable: state.budget >= STADIUM_UPGRADE_COST,
      weeklyNetChange: stadium.netChange,
      paybackWeeks: stadium.paybackWeeks,
      projectedCashAfterPurchase: stadium.cash,
    },
    training: option('training', trainingCost, trainingCost === null ? 0 : trainingWeeklyExtraCost),
    medical: option('medical', medicalCost, medicalCost === null ? 0 : medicalWeeklyExtraCost),
    academy: {
      kind: 'academy' as const,
      currentWeeklyCost: getAcademyWeeklyCost(state.academy.level),
      // Academy has recurring costs rather than a one-time capital price.
      nextWeeklyCost: state.academy.level < 5 ? getAcademyWeeklyCost(state.academy.level + 1) : null,
    },
  };
};
