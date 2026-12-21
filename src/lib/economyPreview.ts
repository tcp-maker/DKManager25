import { getCurrentFixture, getWeeklyMatchResult, getUnsettledCupRecord, type GameState } from '../context/GameContext';
import { getRepaymentPlan } from './loans';
import { calculateOperatingForecast, STADIUM_UPGRADE_COST, STADIUM_UPGRADE_SEATS } from './economy';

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

export const getStadiumUpgradePreview = (state: GameState) => {
  const before = getWeekForecast(state);
  const capacity = state.stadiumCapacity + STADIUM_UPGRADE_SEATS;
  const cash = state.budget - STADIUM_UPGRADE_COST;
  const stadiumBookValue = state.economy.stadiumBookValue + STADIUM_UPGRADE_COST;
  const after = getWeekForecast(state, { cash, stadiumCapacity: capacity, stadiumBookValue });
  const netChange = after.averageWeekNet - before.averageWeekNet;
  return { before, after, capacity, cash, netChange,
    ticketChange: after.averageTicketRevenue - before.averageTicketRevenue,
    sponsorChange: after.sponsorIncome - before.sponsorIncome,
    operationsChange: after.operationsCost - before.operationsCost,
    interestChange: after.interestCost - before.interestCost,
    paybackWeeks: netChange > 0 ? Math.ceil(STADIUM_UPGRADE_COST / netChange) : null };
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
