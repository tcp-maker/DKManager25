import { getCurrentFixture, getWeeklyMatchResult, getUnsettledCupRecord, type GameState } from '../context/GameContext';
import { getRepaymentPlan } from './loans';
import { calculateOperatingForecast, calculateStadiumChange, calculateStadiumBookValueAfterChange, STADIUM_UPGRADE_SEATS, type StadiumChangeDirection } from './economy';

// These projections only read committed match records. A pending simulation never supplies its result.
export const getWeekForecast = (state: GameState, overrides: Partial<Parameters<typeof calculateOperatingForecast>[0]> = {}) =>
  calculateOperatingForecast({
    selectedClub: state.selectedClub,
    fanCount: state.fanCount,
    fanMood: state.fanMood,
    stadiumCapacity: state.stadiumCapacity,
    players: state.squad.players,
    coachLevel: state.coachLevel,
    academyLevel: state.academy.level,
    trainingFacilityLevel: state.trainingFacilityLevel,
    medicalFacilityLevel: state.medicalFacilityLevel,
    cash: state.budget,
    debt: state.economy.debt,
    stadiumBookValue: state.economy.stadiumBookValue,
    matchResult: getWeeklyMatchResult(state),
    isHome: getCurrentFixture(state)?.isHome ?? false,
    cupRecord: getUnsettledCupRecord(state),
    principalRepayment: getRepaymentPlan(state.economy).amount,
    ...overrides,
  });

/** Shared variable-capacity forecast using precisely the actual transaction valuation. */
export const getStadiumChangePreview = (state: GameState, direction: StadiumChangeDirection, seats: number) => {
  const change = calculateStadiumChange(state.stadiumCapacity, direction, seats);
  if (!change) return null;
  const before = getWeekForecast(state);
  const capacity = change.nextCapacity;
  const cash = state.budget - change.cost;
  const stadiumBookValue = calculateStadiumBookValueAfterChange(state.stadiumCapacity, state.economy.stadiumBookValue, change);
  const after = getWeekForecast(state, { cash, stadiumCapacity: capacity, stadiumBookValue });
  const netChange = after.averageWeekNet - before.averageWeekNet;
  return { before, after, change, capacity, cash, stadiumBookValue, netChange,
    ticketChange: after.averageTicketRevenue - before.averageTicketRevenue,
    sponsorChange: after.sponsorIncome - before.sponsorIncome,
    operationsChange: after.operationsCost - before.operationsCost,
    interestChange: after.interestCost - before.interestCost,
    paybackWeeks: netChange > 0 ? Math.ceil(change.cost / netChange) : null };
};

// Historical AP2 consumers retain their fixed 2,500-seat API; calculations are not duplicated.
export const getStadiumUpgradePreview = (state: GameState) => {
  const preview = getStadiumChangePreview(state, 'expand', STADIUM_UPGRADE_SEATS);
  if (!preview) throw new Error('Invalid stadium capacity for legacy upgrade');
  return preview;
};

export const getLoanPreview = (state: GameState, amount: number) => {
  const debt = state.economy.debt + amount;
  const current = getRepaymentPlan(state.economy);
  const loans = amount > 0
    ? [...current.loans, { id: 'preview-new-loan', principal: amount, remaining: amount }]
    : current.loans;
  const repayment = getRepaymentPlan({ ...state.economy, debt, loanBalances: loans });
  const cash = state.budget + amount;
  return { cash, debt, repayment, forecast: getWeekForecast(state, { cash, debt, principalRepayment: repayment.amount }) };
};
