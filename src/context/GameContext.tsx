import { allocateStartRoster, createCareerMarket, type StartMode } from '../lib/startChoice';
import {bankCreditPosition, normalizeBankWarningHistory, updateBankWarningHistory} from '../lib/bankCredit';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  createInitialLeagueMembership,
  normalizeLeagueMembership,
  type LeagueMembership,
  buildRoundMatchRecords,
  getLeagueSeasonSchedule,
  getMatchProbabilities,
  type MatchFacilityModifiers,
  getSeasonFixtures,
  getTeamById,
  normalizeLeagueMatchRecords,
  normalizeLeagueMatchRecord,
  simulateDetailedMatch,
  MATCH_TIMELINE,
  normalizeSeasonHistory,
  type LeagueMatchRecord,
  type MatchDetails,
  type ScheduledMatch,
  type SeasonArchiveEntry,
} from '../data/leagues';
import {
  canonicalizePlayerId,
  calculateSquadStrength,
  getCalibratedMatchPerformanceRating,
  getMatchPerformanceRating,
  getTeamSquad,
  getCurrentTeamSquad,
  selectMatchSquad,
  getTeamSquadRecord,
  MATCH_FORMATION_POSITIONS,
  normalizePlayerRecord,
  normalizeTransferMarket,
  SKILL_KEYS,
} from '../data/players';
import {
  calculateBoardStatus,
  WEEKLY_INTEREST_RATE,
  calculateEquity,
  calculateClubSolvency,
  calculateLoanOffer,
  calculateOperatingForecast,
  calculatePeriodSummary,
  calculateSquadValue,
  calculateStadiumBookValue,
  createDefaultEconomyState,
  createEconomyTransaction,
  getTransactionSequence,
  STADIUM_UPGRADE_SEATS,
  STADIUM_MIN_CAPACITY,
  calculateStadiumChange,
  calculateStadiumBookValueAfterChange,
  getStartingStadiumCapacity,
  type StadiumChangeDirection,
} from '../lib/economy';
import type { EconomyPeriodSummary, EconomyState, EconomyTransaction } from '../types/economy';
import type { Player } from '../types/player';
import type { Club } from '../types/clubs';
import { MAX_SQUAD_SIZE, hasPlayableFormationLineup, type SquadState } from '../types/squads';
import { isFiniteNumber } from '../lib/numbers';
import { clampFacilityLevel, getFacilityUpgradeCost, getMedicalMatchBonus, getTrainingMatchBonus, MEDICAL_FACILITY_COSTS, TRAINING_FACILITY_COSTS } from '../lib/facilities';
import { compactEconomyJournal, getAccountingEntries, getArchivedTransactionCount, getIncompleteHistoryThroughSeason, normalizeArchivedWeeks } from '../lib/economyHistory';
import { isCompletedCupHomeMatch } from '../lib/cupEconomy';
import { applyLoanRepayment, getRepaymentPlan, normalizeLoanBalances } from '../lib/loans';
import { getCoachMatchBonus, isCoachLevel, normalizeCoachLevel, type CoachLevel } from '../lib/coaches';
import { completeLeagueSeason } from '../data/promotion';
import { CUP_ROUND_NAMES, buildCupRoundRecords, createCupSeason, getCupFixture, normalizeCupRound, normalizeCupSeasons, roundForWeek, type CupRecord, type CupSeason } from '../data/cup';
import { getShootoutScore, isPenaltyZone, isLegacyPenaltyZone, penaltyKey, replayShootout, type PenaltyZone } from '../lib/penalties';
import { isCareerComplete, isGameOver, MAX_CAREER_SEASONS } from '../lib/career';
import { makeManagerArchiveEntry, addManagerArchiveEntry, normalizeManagerArchive, type ManagerArchiveEntry } from '../lib/managerArchive';
import { DEFAULT_FORMATION, getFormationSlots, getFormationRatingEffect, getFormationAttackDefenseShift, isFormation, normalizeFormation, recommendLineup, type Formation } from '../lib/formations';
import { DEFAULT_TACTICS, getStyleRatingBonus, getInstructionRatingBonus, isTactics, normalizeTactics, type Tactics, type MatchTactics } from '../lib/tactics';
import { changePlaybackSpeed, DEFAULT_MATCH_SPEED, getElapsedMatchMs, isMatchSpeed,
  MATCH_CLOCK_POLL_MS, MATCH_TICK_DURATION_MS, normalizeMatchPlayback, normalizeMatchSpeed,
  type MatchPlayback, type MatchSpeed } from '../lib/matchClock';
import { ACADEMY_CYCLE_WEEKS, getCareerWeekIndex, isAcademyLevel, type AcademyLevel } from '../lib/academyRules';
import { createAcademyState, normalizeAcademyState, getAcademySaleWeeksRemaining, settleAcademyWeek, retireAndRenewPlayers, type AcademyState } from '../lib/academy';
import { developPlayerPool } from '../lib/playerDevelopment';
import { AI_MIN_SQUAD_SIZE, hasAiNaturalXI, projectAiSquad } from '../lib/aiSquadDevelopment';
import type { MatchDevelopmentContext } from '../lib/developmentRules';
import { loadStoredGameState, saveStoredGameState } from '../platform/storage';

export interface PendingMatch {
  season: number;
  week: number;
  fixtureId: string;
  startedAt: number;
  playback?: MatchPlayback;
  records: LeagueMatchRecord[];
  competition?: 'cup';
  shootout?: import('../lib/penalties').LegacyPenaltyZone[];
  penaltyZoneCount?:5;
}

export { MATCH_TICK_DURATION_MS } from '../lib/matchClock';
export const MATCH_DURATION_MS = (
  MATCH_TIMELINE.firstHalfMinutes + MATCH_TIMELINE.halftimeMinutes + MATCH_TIMELINE.secondHalfMinutes + 1
) * MATCH_TICK_DURATION_MS;

export interface GameState {
  selectedClub: Club | null;
  budget: number;
  squad: SquadState;
  startingLineup: string[];
  formation: Formation;
  transferMarket: Record<string, Player>;
  fanCount: number;
  stadiumCapacity: number;
  trainingFacilityLevel: number;
  medicalFacilityLevel: number;
  coachLevel: CoachLevel;
  tactics: Tactics;
  matchSpeed: MatchSpeed;
  academy: AcademyState;
  fanMood: number;
  season: number;
  week: number;
  leagueMembership: LeagueMembership;
  leagueMatches: LeagueMatchRecord[];
  cupSeasons: CupSeason[];
  pendingMatch: PendingMatch | null;
  seasonHistory: SeasonArchiveEntry[];
  managerArchive: ManagerArchiveEntry[];
  economy: EconomyState;
}

interface GameContextType {
  gameState: GameState;
  storageError: string | null;
  saveStatus: 'saving' | 'saved' | 'error';
  lastSavedAt: string | null;
  selectClub: (club: Club, mode?: StartMode, expectedState?: GameState) => string | null;
  restartCurrentClub: (mode?: StartMode, expectedState?: GameState) => string | null;
  addPlayer: (player: Player) => boolean;
  sellPlayer: (playerId: string) => boolean;
  updatePlayer: (playerId: string, updates: Partial<Player>) => void;
  setStartingLineup: (playerIds: string[]) => void;
  setFormation: (formation: Formation) => string | null;
  upgradeStadium: () => void;
  changeStadium: (direction: StadiumChangeDirection, seats: number) => string | null;
  upgradeTrainingFacility: () => string | null;
  upgradeMedicalFacility: () => string | null;
  setCoachLevel: (level: number) => string | null;
  setTactics: (tactics: Tactics) => string | null;
  setMatchSpeed: (speed: MatchSpeed) => string | null;
  setAcademyLevel: (level: AcademyLevel) => string | null;
  signAcademyPlayer: (id:string) => string | null;
  releaseAcademyPlayer: (id:string) => string | null;
  takeLoan: (amount?: number) => string | null;
  setWeeklyRepayment: (amount: number) => void;
  handleNextWeek: (expectedWeekKey?: string) => number | null;
  startMatch: (fixtureId: string) => boolean;
  choosePenaltyZone: (zone: PenaltyZone, expectedTurn: number, fixtureId: string) => void;
  recordMatchResult: (fixture: ScheduledMatch, userGoals: number, opponentGoals: number, details?: MatchDetails) => void;
  resetGame: () => void;
  restoreGameState: (saved: unknown) => boolean;
}

const GameContext = createContext<GameContextType | undefined>(undefined);

const VALID_TRANSACTION_CATEGORIES = new Set<EconomyTransaction['category']>([
  'ticket_sales',
  'cup_ticket_sales',
  'cup_operations',
  'cup_prize',
  'sponsor',
  'media_income',
  'player_sale',
  'player_purchase',
  'wages',
  'coach_wages',
  'academy',
  'stadium_upgrade',
  'facility_upgrade',
  'facility_maintenance',
  'operations',
  'loan',
  'interest',
  'loan_repayment',
]);

const buildWeekKey = (season: number, week: number) => `${season}-${week}`;

const isSafeInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value);

const normalizeSavedInteger = (value: unknown, fallback: number, minimum: number) =>
  isSafeInteger(value) && value >= minimum ? value : fallback;

const normalizeStartingLineup = (value: unknown, players: Record<string, Player>): string[] => {
  const candidates = Array.isArray(value) ? value : [];
  const usedIds = new Set<string>();

  return MATCH_FORMATION_POSITIONS.map((_, index) => {
    const playerId = candidates[index];
    if (typeof playerId !== 'string' || !Object.prototype.hasOwnProperty.call(players, playerId) || players[playerId]?.id !== playerId || usedIds.has(playerId)) {
      return '';
    }

    usedIds.add(playerId);
    return playerId;
  });
};

const DEFAULT_STARTING_BUDGET = 10000000;

const createInitialGameState = (): GameState => ({
  selectedClub: null,
  budget: DEFAULT_STARTING_BUDGET,
  squad: { clubId: '', players: {} },
  startingLineup: [],
  formation: DEFAULT_FORMATION,
  transferMarket: normalizeTransferMarket(undefined, {}),
  fanCount: 1200,
  stadiumCapacity: 3000,
  trainingFacilityLevel: 1,
  medicalFacilityLevel: 1,
  coachLevel: 0,
  tactics: {...DEFAULT_TACTICS},
  matchSpeed: DEFAULT_MATCH_SPEED,
  academy: createAcademyState(),
  fanMood: 50,
  season: 1,
  week: 1,
  leagueMembership: createInitialLeagueMembership(),
  leagueMatches: [],
  cupSeasons: [],
  pendingMatch: null,
  seasonHistory: [],
  managerArchive: [],
  economy: createDefaultEconomyState(null, 3000),
});

const STARTING_BUDGET_BY_LEAGUE: Record<string, number> = {
  Superliga: 15000000,
  '1. division': 12000000,
  '2. division': 10500000,
  '3. division': 9500000,
};

export const getStartingBudget = (league: string): number =>
  STARTING_BUDGET_BY_LEAGUE[league] ?? DEFAULT_STARTING_BUDGET;

export const createNewClubGameState = (club: Club, mode: StartMode = 'A'): GameState => {
  const resolvedClub = getTeamById(club.id) ?? club;
  const initialState = createInitialGameState();
  const opening: GameState = {
    ...initialState,
    selectedClub: resolvedClub,
    cupSeasons: [createCupSeason(1,initialState.leagueMembership)],
    budget: getStartingBudget(resolvedClub.league),
    squad: { clubId: resolvedClub.id, players: {} },
    transferMarket: createCareerMarket({
      ...initialState.transferMarket,
      ...getTeamSquadRecord(resolvedClub),
    }),
    stadiumCapacity: getStartingStadiumCapacity(resolvedClub.league),
    economy: createDefaultEconomyState(resolvedClub, getStartingStadiumCapacity(resolvedClub.league)),
  };
  return reconcileGameState(mode === 'B' ? allocateStartRoster(opening) : opening);
};

export const getCurrentFixture = (state: GameState) =>
  getSeasonFixtures(state.selectedClub, state.leagueMembership).find(fixture => fixture.week === state.week);

export const getCurrentWeekMatch = (state: GameState): LeagueMatchRecord | undefined => {
  const fixture = getCurrentFixture(state);
  return fixture && state.leagueMatches.find(match =>
    match.isUserMatch && match.season === state.season && match.week === state.week
    && match.fixtureId === fixture.id
    && (fixture.isHome
      ? match.homeTeamId === state.selectedClub?.id && match.awayTeamId === fixture.opponentId
      : match.awayTeamId === state.selectedClub?.id && match.homeTeamId === fixture.opponentId));
};

/** Lock the trainer once the match starts and until settlement, so the boost and salary cannot be separated. */
export const canChangeCoach = (state: GameState): boolean =>
  Boolean(state.selectedClub && !isGameOver(state) && !state.pendingMatch && !getCurrentWeekMatch(state)
    && state.economy.lastProcessedWeekKey !== buildWeekKey(state.season, state.week));

export const getCurrentCup = (state:GameState) => state.cupSeasons.find(cup=>cup.season===state.season);
export const getUpcomingCupFixture = (state:GameState) =>
  getCupFixture(getCurrentCup(state),state.week,state.selectedClub?.id);
export const getCurrentCupRecord = (state:GameState) =>
  getCurrentCup(state)?.matches.find(match=>match.week===state.week&&match.isUserMatch);
// Old settled weeks never earn a retroactive prize on loading an updated save.
export const getUnsettledCupRecord = (state: GameState) =>
  state.economy.lastProcessedWeekKey === buildWeekKey(state.season, state.week)
    ? undefined : getCurrentCupRecord(state);
const canStartCurrentCupFixture = (state:GameState,fixtureId:string) =>
  Boolean(state.selectedClub&&!isGameOver(state)&&!state.pendingMatch&&getCurrentWeekMatch(state)
    &&getUpcomingCupFixture(state)?.id===fixtureId&&state.economy.lastProcessedWeekKey!==buildWeekKey(state.season,state.week));
export const canChangeTactics = (state:GameState) => canChangeCoach(state)||Boolean(
  getUpcomingCupFixture(state)&&canStartCurrentCupFixture(state,getUpcomingCupFixture(state)!.id));
export const canChangeAcademy = canChangeCoach;

export const getActiveMatchPlayers = (state: GameState): Player[] =>
  normalizeStartingLineup(state.startingLineup, state.squad.players)
    .filter(Boolean).map(id => state.squad.players[id]);

export const hasPlayableStartingLineup = (state: GameState): boolean => {
  const ids = normalizeStartingLineup(state.startingLineup, state.squad.players);
  return hasPlayableFormationLineup(
    getFormationSlots(normalizeFormation(state.formation)),
    ids.map(id => id ? state.squad.players[id] : undefined),
  );
};

/** Capture the actual squad and starters before the simulation, not at next-week settlement. */
export const getMatchDevelopmentContext = (state: GameState): MatchDevelopmentContext => {
  const starterIds = getActiveMatchPlayers(state).map(player => player.id);
  const squadIds = [...new Set([...starterIds, ...Object.keys(state.squad.players)])].slice(0, MAX_SQUAD_SIZE);
  return { squadIds, starterIds, trainingLevel: state.trainingFacilityLevel };
};

const canStartCurrentFixture = (state: GameState, fixtureId: string) =>
  Boolean(state.selectedClub && !isGameOver(state) && !state.pendingMatch
    && getCurrentFixture(state)?.id === fixtureId
    && !state.leagueMatches.some(match => match.season === state.season && match.fixtureId === fixtureId)
    && state.economy.lastProcessedWeekKey !== buildWeekKey(state.season, state.week));

export const getWeeklyMatchResult = (state: GameState): 'win' | 'draw' | 'loss' | 'none' => {
  const selectedTeamId = state.selectedClub?.id;
  const currentWeekMatch = getCurrentWeekMatch(state);

  if (!currentWeekMatch) {
    return 'none';
  }

  const userGoals = currentWeekMatch.homeTeamId === selectedTeamId ? currentWeekMatch.homeGoals : currentWeekMatch.awayGoals;
  const opponentGoals = currentWeekMatch.homeTeamId === selectedTeamId ? currentWeekMatch.awayGoals : currentWeekMatch.homeGoals;

  if (userGoals > opponentGoals) {
    return 'win';
  }

  if (userGoals < opponentGoals) {
    return 'loss';
  }

  return 'draw';
};

// The recurring board calculation excludes the two one-off cup categories.
const OPERATING_TRANSACTION_CATEGORIES = new Set<EconomyTransaction['category']>([
  'ticket_sales',
  'sponsor',
  'media_income',
  'wages',
  'coach_wages',
  'academy',
  'facility_maintenance',
  'operations',
  'interest',
  'loan_repayment',
]);

const getCurrentWeekOperatingTransactions = (transactions: EconomyTransaction[], season: number, week: number) =>
  transactions.filter(transaction =>
    transaction.season === season
    && transaction.week === week
    && OPERATING_TRANSACTION_CATEGORIES.has(transaction.category));

const normalizePeriodSummary = (summary: unknown): EconomyPeriodSummary | null => {
  if (!summary || typeof summary !== 'object') {
    return null;
  }

  const candidate = summary as Partial<EconomyPeriodSummary>;
  if (
    !isSafeInteger(candidate.season)
    || candidate.season < 1
    || !isSafeInteger(candidate.week)
    || candidate.week < 1
    || !isSafeInteger(candidate.income)
    || !isSafeInteger(candidate.expenses)
    || !isSafeInteger(candidate.net)
  ) {
    return null;
  }

  return {
    season: candidate.season,
    week: candidate.week,
    income: candidate.income,
    expenses: candidate.expenses,
    net: candidate.net,
  };
};

const normalizeTransactions = (transactions: unknown): EconomyTransaction[] => {
  if (!Array.isArray(transactions)) {
    return [];
  }

  const ids = new Set<string>();
  return transactions.reduce((acc, rawTransaction, index) => {
      if (!rawTransaction || typeof rawTransaction !== 'object') {
        return acc;
      }

      const candidate = rawTransaction as Partial<EconomyTransaction>;
      if (
        !isSafeInteger(candidate.season)
        || candidate.season < 1
        || !isSafeInteger(candidate.week)
        || candidate.week < 1
        || (candidate.type !== 'income' && candidate.type !== 'expense')
        || !isSafeInteger(candidate.amount)
        || candidate.amount < 0
        || typeof candidate.description !== 'string'
        || !candidate.category
        || !VALID_TRANSACTION_CATEGORIES.has(candidate.category)
      ) {
        return acc;
      }

      let id = typeof candidate.id === 'string' && candidate.id.length > 0
        ? candidate.id
        : `txn-${candidate.season}-${candidate.week}-${index}-${candidate.category}`;
      while (ids.has(id)) {
        id = `legacy-${index}-${id}`;
      }
      ids.add(id);
      acc.push({
        id,
        season: candidate.season,
        week: candidate.week,
        type: candidate.type,
        category: candidate.category,
        amount: candidate.amount,
        description: candidate.description,
      });
      return acc;
    }, [] as EconomyTransaction[]);
};

const reconcileGameState = (state: GameState): GameState => {
  const journal = compactEconomyJournal(state.economy);
  // Legacy saves receive a fallback valuation in normalizeEconomyState.
  // Never reapply a construction-value floor here: a stadium reduction must
  // retain its proportional non-cash write-down after reconciliation and reload.
  const stadiumBookValue = state.economy.stadiumBookValue;
  const repayment = getRepaymentPlan(state.economy);
  const { equity, solvency, bankCredit, interestRate: weeklyInterestRate, averageWeekIncome: projectedIncome, averageWeekNet, averageTicketRevenue, totalWageBill } =
    calculateOperatingForecast({
      selectedClub: state.selectedClub, fanCount: state.fanCount, fanMood: state.fanMood,
      stadiumCapacity: state.stadiumCapacity, players: state.squad.players, cash: state.budget, coachLevel: state.coachLevel, academyLevel:state.academy.level,
      trainingFacilityLevel:state.trainingFacilityLevel, medicalFacilityLevel:state.medicalFacilityLevel,
      debt: state.economy.debt, stadiumBookValue, matchResult: getWeeklyMatchResult(state), isHome: getCurrentFixture(state)?.isHome ?? false, principalRepayment: repayment.amount,
    });
  const currentWeekOperatingTransactions = getCurrentWeekOperatingTransactions(getAccountingEntries(journal,state.season,state.week), state.season, state.week);
  const weeklyCashflow = currentWeekOperatingTransactions.length > 0
    ? calculatePeriodSummary(currentWeekOperatingTransactions, state.season, state.week).net
      - currentWeekOperatingTransactions.filter(t=>t.category==='ticket_sales'&&t.type==='income').reduce((sum,t)=>sum+t.amount,0)
      + averageTicketRevenue
    : averageWeekNet;

  // Bankruptcy is permanent once reached; old bankrupt saves stay closed.
  const isBankrupt = Boolean(state.selectedClub && (state.economy.isBankrupt || solvency.isBankrupt));
  return {
    ...state,
    pendingMatch: isBankrupt || isCareerComplete(state) ? null : state.pendingMatch,
    startingLineup: normalizeStartingLineup(state.startingLineup, state.squad.players),
    economy: {
      ...state.economy,
      ...journal,
      stadiumBookValue,
      loanBalances: repayment.loans,
      preferredWeeklyRepayment: repayment.max > 0 ? state.economy.preferredWeeklyRepayment : null,
      weeklyInterestRate,
      bankWarningHistory: state.selectedClub ? updateBankWarningHistory(state.economy.bankWarningHistory,bankCredit,state.season,state.week) : [],
      isBankrupt,
      boardStatus: calculateBoardStatus({
        cash: state.budget,
        debt: bankCredit.totalBankDebt,
        equity,
        wageBill: totalWageBill,
        projectedIncome,
        weeklyCashflow,
      }),
    },
  };
};

const normalizeEconomyState = (
  state: Pick<GameState, 'selectedClub' | 'budget' | 'squad' | 'stadiumCapacity' | 'season' | 'week'>,
  rawEconomy: unknown,
): EconomyState => {
  const fallbackEconomy = createDefaultEconomyState(state.selectedClub, state.stadiumCapacity);
  const parsedEconomy = rawEconomy && typeof rawEconomy === 'object'
    ? rawEconomy as Partial<EconomyState>
    : null;
  const transactions = normalizeTransactions(parsedEconomy?.transactions);
  const archivedWeeks = normalizeArchivedWeeks(parsedEconomy?.archivedWeeks);
  const transactionSequence = Math.max(getTransactionSequence(transactions, parsedEconomy?.transactionSequence),
    transactions.length+getArchivedTransactionCount(archivedWeeks));
  const historyIncompleteThroughSeason = getIncompleteHistoryThroughSeason(
    {transactions,archivedWeeks,transactionSequence},parsedEconomy?.historyIncompleteThroughSeason,state.season,state.week);
  const stadiumBookValue = isSafeInteger(parsedEconomy?.stadiumBookValue) && parsedEconomy.stadiumBookValue >= 0
    ? parsedEconomy.stadiumBookValue
    : calculateStadiumBookValue(state.selectedClub, state.stadiumCapacity);
  const debt = isSafeInteger(parsedEconomy?.debt) && parsedEconomy.debt > 0
    ? parsedEconomy.debt
    : 0;

  return {
    ...fallbackEconomy,
    transactions,
    archivedWeeks,
    transactionSequence,
    historyIncompleteThroughSeason,
    debt,
    loanBalances: normalizeLoanBalances(debt, parsedEconomy?.loanBalances),
    preferredWeeklyRepayment: debt > 0 && isSafeInteger(parsedEconomy?.preferredWeeklyRepayment) && parsedEconomy.preferredWeeklyRepayment > 0
      ? parsedEconomy.preferredWeeklyRepayment : null,
    stadiumBookValue,
    weeklyInterestRate: WEEKLY_INTEREST_RATE,
    consecutiveCrisisWeeks: isSafeInteger(parsedEconomy?.consecutiveCrisisWeeks) && parsedEconomy.consecutiveCrisisWeeks > 0
      ? parsedEconomy.consecutiveCrisisWeeks
      : 0,
    isBankrupt: parsedEconomy?.isBankrupt === true,
    bankWarningHistory: normalizeBankWarningHistory(parsedEconomy?.bankWarningHistory),
    lastProcessedWeekKey: typeof parsedEconomy?.lastProcessedWeekKey === 'string' ? parsedEconomy.lastProcessedWeekKey : null,
    lastLoanWeekKey: typeof parsedEconomy?.lastLoanWeekKey === 'string' ? parsedEconomy.lastLoanWeekKey : null,
    lastWeekSummary: normalizePeriodSummary(parsedEconomy?.lastWeekSummary),
  };
};

/** Restore only a complete, uncommitted simulation for the current scheduled round. */
const normalizePendingMatch = (state: GameState, raw: unknown): PendingMatch | null => {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<PendingMatch>;
  if (!state.selectedClub || candidate.season !== state.season || candidate.week !== state.week
    || typeof candidate.fixtureId !== 'string' || !(candidate.competition==='cup' ? canStartCurrentCupFixture(state,candidate.fixtureId) : canStartCurrentFixture(state, candidate.fixtureId))
    || !isSafeInteger(candidate.startedAt) || candidate.startedAt < 0 || !Array.isArray(candidate.records)) {
    return null;
  }
  const clubId = state.selectedClub.id;
  if(candidate.competition==='cup'){
    const cup=getCurrentCup(state);
    const records=cup&&normalizeCupRound(cup,roundForWeek(state.week),candidate.records,clubId,true);
    if(!records)return null;
    const userRecord=records.find(record=>record.fixtureId===candidate.fixtureId&&record.isUserMatch);
    const finalEvent=userRecord?.details?.events.find(event=>event.type==='full_time');
    if(!userRecord||!finalEvent||(userRecord.homeGoals===userRecord.awayGoals&&userRecord.winnerId!=='')||finalEvent.homeGoals!==userRecord.homeGoals||finalEvent.awayGoals!==userRecord.awayGoals)return null;
    const playback=normalizeMatchPlayback(candidate.playback,candidate.startedAt,MATCH_DURATION_MS);
    let shootout:import('../lib/penalties').LegacyPenaltyZone[]|undefined;
    if(candidate.shootout!==undefined){
      if(userRecord.homeGoals!==userRecord.awayGoals||!Array.isArray(candidate.shootout)||!(candidate.penaltyZoneCount===5?candidate.shootout.every(isPenaltyZone):candidate.penaltyZoneCount===undefined&&candidate.shootout.every(isLegacyPenaltyZone)))return null;
      const kicks=replayShootout(penaltyKey(candidate.fixtureId,candidate.startedAt),candidate.shootout,candidate.penaltyZoneCount===5?5:7);
      if(kicks.length!==candidate.shootout.length||getShootoutScore(kicks).done)return null;
      shootout=[...candidate.shootout];
    }
    return {season:state.season,week:state.week,fixtureId:candidate.fixtureId,startedAt:candidate.startedAt,
      competition:'cup',records,...(playback?{playback}:{}),...(shootout?{shootout, ...(candidate.penaltyZoneCount===5?{penaltyZoneCount:5 as const}:{})}:{})};
  }
  const alreadyRecorded = new Set(state.leagueMatches.filter(match => match.season === state.season).map(match => match.fixtureId));
  const expected = getLeagueSeasonSchedule(state.selectedClub, state.leagueMembership).filter(fixture =>
    fixture.week <= state.week && !alreadyRecorded.has(fixture.id)
    && (fixture.id === candidate.fixtureId || (fixture.homeTeamId !== clubId && fixture.awayTeamId !== clubId)));
  const records = candidate.records.map(normalizeLeagueMatchRecord);
  if (records.length !== expected.length || records.some(record => !record)) return null;
  const normalized = records as LeagueMatchRecord[];
  const byId = new Map(normalized.map(record => [record.fixtureId, record]));
  for (const fixture of expected) {
    const record = byId.get(fixture.id);
    if (!record || record.season !== state.season || record.week !== fixture.week
      || record.homeTeamId !== fixture.homeTeamId || record.awayTeamId !== fixture.awayTeamId
      || record.homeTeamName !== fixture.homeTeamName || record.awayTeamName !== fixture.awayTeamName
      || record.isUserMatch !== (fixture.id === candidate.fixtureId)) return null;
  }
  const userRecord = byId.get(candidate.fixtureId);
  const finalEvent = userRecord?.details?.events.find(event => event.type === 'full_time');
  if (!userRecord || !finalEvent || finalEvent.homeGoals !== userRecord.homeGoals
    || finalEvent.awayGoals !== userRecord.awayGoals) return null;
  const playback=normalizeMatchPlayback(candidate.playback,candidate.startedAt,MATCH_DURATION_MS);
  return { season: state.season, week: state.week, fixtureId: candidate.fixtureId, startedAt: candidate.startedAt,
    ...(playback?{playback}:{}), records: normalized };
};

// Formation/style previews share the same immutable ownership maps. Memoize
// only opponent strength for that exact club, week and ownership revision;
// never cache results or state transitions. Weak keys permit collection.
type AiStrength = { strength: ReturnType<typeof calculateSquadStrength>; baseline: ReturnType<typeof calculateSquadStrength> };
const aiStrengthMemo = new WeakMap<GameState['squad']['players'],
  WeakMap<GameState['transferMarket'], Map<string, AiStrength>>>();
const getAiStrength = (state:GameState, fixture:ScheduledMatch):AiStrength|null => {
  const opponentClub=getTeamById(fixture.opponentId,state.leagueMembership);
  if (!opponentClub || opponentClub.id === state.selectedClub?.id || opponentClub.id===state.squad.clubId) return null;
  let markets=aiStrengthMemo.get(state.squad.players);
  if(!markets){markets=new WeakMap();aiStrengthMemo.set(state.squad.players,markets);}
  let entries=markets.get(state.transferMarket);
  if(!entries){entries=new Map();markets.set(state.transferMarket,entries);}
  const key=[state.squad.clubId,state.season,state.week,opponentClub.id,opponentClub.baseRating].join(':');
  const existing=entries.get(key);if(existing)return existing;
  const unavailableIds = new Set([...Object.keys(state.squad.players), ...Object.keys(state.transferMarket)]);
  const opponentSquad=projectAiSquad(
    getCurrentTeamSquad(opponentClub,state.squad,state.transferMarket),
    state.season,state.week,opponentClub.id,opponentClub.baseRating,unavailableIds);
  const opponentLineup=selectMatchSquad(opponentSquad);
  // A faulty projection must not silently become an anonymous balanced XI.
  if (opponentSquad.length < AI_MIN_SQUAD_SIZE || opponentLineup.length !== 11 || !hasAiNaturalXI(opponentLineup)) return null;
  const result={strength:calculateSquadStrength(opponentLineup),baseline:calculateSquadStrength(selectMatchSquad(getTeamSquad(opponentClub)))};
  if(entries.size>=12)entries.clear();
  entries.set(key,result);return result;
};

/** Calculate the exact setup used by the match engine, also used in the live
 * pre-match UI. Position fits are based on the selected formation slots. */
export const getMatchTacticalSetup = (state: GameState, fixture: ScheduledMatch) => {
  const selectedClub=state.selectedClub;
  if (!selectedClub) return null;
  const ids=normalizeStartingLineup(state.startingLineup,state.squad.players);
  const slots=ids.map(id=>id ? state.squad.players[id] : undefined);
  const players=slots.filter((player):player is Player=>Boolean(player));
  const strength=calculateSquadStrength(players);
  const baseline=calculateSquadStrength(selectMatchSquad(getTeamSquad(selectedClub)));
  const opponent=getAiStrength(state,fixture);
  if(!opponent)return null;
  const opponentStrength=opponent.strength,opponentBaseline=opponent.baseline;
  const fullLineupRating=getCalibratedMatchPerformanceRating(strength,baseline,selectedClub.baseRating,fixture.isHome);
  // Experimental reduced-lineup handicap; applied to rating deviation, not the club baseline.
  const playerCountFactor=Math.pow(Math.min(11,players.length)/11,0.75);
  const userRating=fullLineupRating - Math.max(0, getMatchPerformanceRating(strength,false))* (1-playerCountFactor);
  const opponentRating=getCalibratedMatchPerformanceRating(opponentStrength,opponentBaseline,fixture.opponentRating,!fixture.isHome);
  const bonus=getTrainingMatchBonus(state.trainingFacilityLevel)+getMedicalMatchBonus(state.medicalFacilityLevel)
    +getCoachMatchBonus(getMatchPerformanceRating(strength,false),state.coachLevel);
  const drawBonus=getMedicalMatchBonus(state.medicalFacilityLevel)/100;
  const tactics=normalizeTactics(state.tactics);
  // Matchup uses the neutral rating difference: venue, facilities and coach
  // still affect overall match probabilities but are not a free tactical bonus.
  const neutralDifference=userRating-(fixture.isHome?3:0)-opponentRating+(!fixture.isHome?3:0);
  const formation=normalizeFormation(state.formation);
  const formationRatingBonus=getFormationRatingEffect(formation,slots,strength,neutralDifference);
  const positions=getFormationSlots(formation).map(slot=>slot.tacticalPosition);
  const attackStyle=tactics.style==='press'||tactics.style==='counter'?'varied':tactics.style;
  const styleRatingBonus=Math.max(-4,Math.min(4,getStyleRatingBonus(attackStyle,slots,neutralDifference,positions)+getInstructionRatingBonus(tactics,slots,neutralDifference,positions)));
  const snapshot:MatchTactics={...tactics,styleRatingBonus,formation,formationRatingBonus,lineup:ids};
  const homeRating=fixture.isHome?userRating:opponentRating;
  const awayRating=fixture.isHome?opponentRating:userRating;
  const modifiers:MatchFacilityModifiers={
    ...(fixture.isHome ? {homeRatingBonus:bonus+styleRatingBonus+formationRatingBonus,homeDrawBonus:drawBonus}
      : {awayRatingBonus:bonus+styleRatingBonus+formationRatingBonus,awayDrawBonus:drawBonus}),
    tacticalMentality:{team:fixture.isHome?'home':'away',mentality:tactics.mentality,attackDefenseBalance:strength.attack-strength.defense+getFormationAttackDefenseShift(formation)},
  };
  const probabilities=getMatchProbabilities(homeRating,awayRating,modifiers);
  return {homeRating,awayRating,modifiers,snapshot,probabilities:{
    win:fixture.isHome?probabilities.homeWin:probabilities.awayWin,draw:probabilities.draw,
    loss:fixture.isHome?probabilities.awayWin:probabilities.homeWin,
  }};
};

export const startRoundMatch = (state: GameState, fixtureId: string, now = Date.now()): GameState => {
  const selectedClub = state.selectedClub;
  const isCup=canStartCurrentCupFixture(state,fixtureId);
  const fixture=isCup?getUpcomingCupFixture(state):getCurrentFixture(state);
  if (!selectedClub || !fixture || (!isCup&&!canStartCurrentFixture(state, fixtureId))) return state;
  if (!hasPlayableStartingLineup(state) || !isSafeInteger(now) || now < 0) return state;
  const setup=getMatchTacticalSetup(state,fixture);
  if (!setup) return state;
  const result = simulateDetailedMatch(
    setup.homeRating,setup.awayRating,
    fixture.isHome ? selectedClub.name : fixture.opponent,
    fixture.isHome ? fixture.opponent : selectedClub.name,
    undefined,setup.modifiers,
  );
  const records=isCup ? buildCupRoundRecords(getCurrentCup(state)!,state.week,selectedClub.id,{fixtureId,score:{...result,tactics:setup.snapshot},deferPenalties:true})
    : buildRoundMatchRecords(getLeagueSeasonSchedule(selectedClub, state.leagueMembership), state.season, selectedClub.id,
    fixtureId, { ...result, development: getMatchDevelopmentContext(state), tactics:setup.snapshot }, state.leagueMatches);
  if (!records.some(record => record.isUserMatch)) return state;
  return { ...state, pendingMatch: { season: state.season, week: state.week, fixtureId, startedAt: now,
    playback:{speed:normalizeMatchSpeed(state.matchSpeed),elapsedMs:0,updatedAt:now},records,...(isCup?{competition:'cup' as const}:{}) } };
};

const commitRoundRecords = (state: GameState, records: LeagueMatchRecord[]): GameState => {
  const userRecord = records.find(record => record.isUserMatch);
  if (!state.selectedClub || !userRecord) return state;
  const isHome = userRecord.homeTeamId === state.selectedClub.id;
  const userGoals = isHome ? userRecord.homeGoals : userRecord.awayGoals;
  const opponentGoals = isHome ? userRecord.awayGoals : userRecord.homeGoals;
  const delta = userGoals > opponentGoals ? { fans: 50, mood: 5 }
    : userGoals === opponentGoals ? { fans: 10, mood: 1 } : { fans: -20, mood: -5 };
  return reconcileGameState({
    ...state,
    pendingMatch: null,
    fanCount: Math.max(0, state.fanCount + delta.fans),
    fanMood: Math.max(0, Math.min(100, state.fanMood + delta.mood)),
    leagueMatches: [...state.leagueMatches, ...records],
  });
};

const commitCupRecords=(state:GameState,records:CupRecord[]):GameState=>{
  const cup=getCurrentCup(state);
  if(!cup||!records.length||records.some(record=>!record.winnerId)||cup.matches.some(match=>match.round===records[0].round))return state;
  return {...state,pendingMatch:null,cupSeasons:state.cupSeasons.map(entry=>entry===cup?{...cup,matches:[...cup.matches,...records]}:entry)};
};
export const getPendingPenaltyKicks=(pending:PendingMatch) =>
  replayShootout(penaltyKey(pending.fixtureId,pending.startedAt),pending.shootout??[],pending.penaltyZoneCount===5?5:7);

/** Submit one action, never accepting duplicate or stale taps. */
export const choosePenaltyZone=(state:GameState,zone:PenaltyZone,expectedTurn:number,fixtureId:string):GameState=>{
  const p=state.pendingMatch;
  if(isGameOver(state)||!p||p.competition!=='cup'||!p.shootout||p.fixtureId!==fixtureId||
    p.shootout.length!==expectedTurn||!isPenaltyZone(zone))return state;
  const shootout=[...p.shootout,zone],next={...p,shootout};
  const score=getShootoutScore(getPendingPenaltyKicks(next));
  if(!score.done)return {...state,pendingMatch:next};
  const clubId=state.selectedClub?.id;
  const records=(p.records as CupRecord[]).map(record=>{
    if(!record.isUserMatch)return record;
    const home=record.homeTeamId===clubId;
    const penalties=home?{home:score.user,away:score.opponent}:{home:score.opponent,away:score.user};
    return {...record,penalties,penaltyReport:{startedAt:p.startedAt,choices:shootout,...(p.penaltyZoneCount===5?{zoneCount:5 as const}:{})},winnerId:penalties.home>penalties.away?record.homeTeamId:record.awayTeamId};
  });
  return commitCupRecords(state,records);
};

/** A stale timer or repeated completion must never commit a different round. */
export const finishRoundMatch = (state: GameState, pending: PendingMatch, now = Date.now()): GameState => {
  if (state.pendingMatch !== pending || pending.shootout || isGameOver(state)
    || pending.season !== state.season || pending.week !== state.week
    || !Number.isFinite(now) || getElapsedMatchMs(pending,now) < MATCH_DURATION_MS) return state;
  const validated = normalizePendingMatch({ ...state, pendingMatch: null }, pending);
  if(!validated)return {...state,pendingMatch:null};
  if(validated.competition==='cup'){
    const record=validated.records.find(match=>match.isUserMatch)!;
    if(record.homeGoals===record.awayGoals)return {...state,pendingMatch:{...validated,shootout:[],penaltyZoneCount:5 as const}};
    return commitCupRecords(state,validated.records as CupRecord[]);
  }
  return commitRoundRecords(state,validated.records);
};

/** Playback changes never resimulate a kickoff or modify the stored round.
 * A match already due for completion is finalized before recording the preference. */
export const setMatchPlaybackSpeed = (state:GameState,speed:MatchSpeed,now=Date.now()):GameState => {
  if (!state.selectedClub || isGameOver(state) || !isMatchSpeed(speed) || !isSafeInteger(now) || now<0) return state;
  const pending=state.pendingMatch;
  if (!pending||pending.shootout) return state.matchSpeed===speed ? state : {...state,matchSpeed:speed};
  if (getElapsedMatchMs(pending,now)>=MATCH_DURATION_MS) {
    return {...finishRoundMatch(state,pending,now),matchSpeed:speed};
  }
  if (pending.playback?.speed===speed && state.matchSpeed===speed) return state;
  return {...state,matchSpeed:speed,pendingMatch:{...pending,playback:changePlaybackSpeed(pending,speed,now,MATCH_DURATION_MS)}};
};

export const loadGameState = (savedState: unknown = loadStoredGameState()): GameState | null => {
  try {
    if (!savedState || typeof savedState !== 'object') {
      return null;
    }

    const parsed = savedState as Partial<GameState> & {
      selectedTeam?: Club | null;
      players?: unknown;
    };
    const initialState = createInitialGameState();
    const savedClub = parsed.selectedClub !== undefined ? parsed.selectedClub : parsed.selectedTeam;
    const leagueMembership = normalizeLeagueMembership(parsed.leagueMembership);
    const selectedClub = savedClub ? (getTeamById(savedClub.id, leagueMembership) ?? savedClub) : null;
    const savedPlayers = parsed.squad
      ? (parsed.squad.clubId === selectedClub?.id ? parsed.squad.players : undefined)
      : parsed.players;
    const normalizedPlayers = normalizePlayerRecord(savedPlayers);
    const hasEmptySquad = savedPlayers && typeof savedPlayers === 'object' && Object.keys(savedPlayers).length === 0;
    const players = selectedClub
      ? (Object.keys(normalizedPlayers).length > 0 || hasEmptySquad ? normalizedPlayers : getTeamSquadRecord(selectedClub))
      : {};
    const season = isFiniteNumber(parsed.season) ? parsed.season : initialState.season;
    const leagueMatches = normalizeLeagueMatchRecords(parsed.leagueMatches);
    const loadedState: GameState = {
      ...initialState,
      selectedClub,
      budget: isSafeInteger(parsed.budget) ? parsed.budget : initialState.budget,
      squad: { clubId: selectedClub?.id ?? '', players },
      startingLineup: normalizeStartingLineup(parsed.startingLineup, players),
      formation: selectedClub ? normalizeFormation(parsed.formation) : DEFAULT_FORMATION,
      transferMarket: normalizeTransferMarket(parsed.transferMarket, players),
      fanCount: normalizeSavedInteger(parsed.fanCount, initialState.fanCount, 0),
      stadiumCapacity: normalizeSavedInteger(parsed.stadiumCapacity, initialState.stadiumCapacity, STADIUM_MIN_CAPACITY),
      trainingFacilityLevel: clampFacilityLevel(parsed.trainingFacilityLevel),
      medicalFacilityLevel: clampFacilityLevel(parsed.medicalFacilityLevel),
      coachLevel: selectedClub ? normalizeCoachLevel(parsed.coachLevel) : 0,
      tactics: selectedClub ? normalizeTactics(parsed.tactics) : {...DEFAULT_TACTICS},
      matchSpeed: normalizeMatchSpeed(parsed.matchSpeed),
      academy: createAcademyState(),
      fanMood: isFiniteNumber(parsed.fanMood) ? Math.max(0, Math.min(100, Math.round(parsed.fanMood))) : initialState.fanMood,
      season: normalizeSavedInteger(season, initialState.season, 1),
      week: normalizeSavedInteger(parsed.week, initialState.week, 1),
      leagueMembership,
      leagueMatches,
      seasonHistory: [],
      managerArchive: normalizeManagerArchive(parsed.managerArchive),
      economy: initialState.economy,
    };

    loadedState.academy = selectedClub ? normalizeAcademyState(parsed.academy,loadedState.squad.players,loadedState.transferMarket,getCareerWeekIndex(loadedState.season,loadedState.week)) : createAcademyState();
    loadedState.economy = normalizeEconomyState(loadedState, parsed.economy);
    const archiveBoundary = loadedState.season + (loadedState.season === MAX_CAREER_SEASONS && isCareerComplete(loadedState) ? 1 : 0);
    loadedState.seasonHistory = normalizeSeasonHistory(parsed.seasonHistory, selectedClub, archiveBoundary, leagueMatches);
    loadedState.cupSeasons=selectedClub?normalizeCupSeasons(parsed.cupSeasons,loadedState.season,loadedState.week,selectedClub.id):[];
    // Existing careers with an already-started season join the cup next season.
    if(selectedClub&&!isGameOver(loadedState)&&loadedState.week===1&&!getCurrentCup(loadedState))
      loadedState.cupSeasons.push(createCupSeason(loadedState.season,leagueMembership));
    loadedState.pendingMatch = normalizePendingMatch(loadedState, parsed.pendingMatch);
    if (loadedState.pendingMatch?.playback&&!loadedState.pendingMatch.shootout) loadedState.matchSpeed=loadedState.pendingMatch.playback.speed;
    return reconcileGameState(loadedState);
  } catch (error) {
    console.error('Fejl ved indlæsning af game state:', error);
  }
  return null;
};

export const purchasePlayer = (state: GameState, playerId: string): GameState => {
  const id = canonicalizePlayerId(playerId);
  if (
    !state.selectedClub
    || isGameOver(state)
    || Object.keys(state.squad.players).length >= MAX_SQUAD_SIZE
    || Object.prototype.hasOwnProperty.call(state.squad.players, id)
    || !Object.prototype.hasOwnProperty.call(state.transferMarket, id)
  ) {
    return state;
  }
  const player = state.transferMarket[id];
  const cost = player.askingPrice ?? player.value;
  if (!Number.isFinite(cost) || cost < 0 || !Number.isFinite(state.budget) || state.budget < cost) {
    return state;
  }
  const transferMarket = { ...state.transferMarket };
  delete transferMarket[id];
  const transaction = createEconomyTransaction(
    state.economy.transactionSequence + 1, state.season, state.week,
    'expense', 'player_purchase', cost, `Køb af ${player.name}`,
  );
  return reconcileGameState({
    ...state,
    budget: state.budget - cost,
    squad: {
      ...state.squad,
      players: { ...state.squad.players, [id]: { ...player, id, isForSale: false, askingPrice: undefined } },
    },
    transferMarket,
    economy: { ...state.economy, transactionSequence: state.economy.transactionSequence + 1, transactions: [...state.economy.transactions, transaction] },
  });
};

export const sellOwnedPlayer = (state: GameState, playerId: string): GameState => {
  const id = canonicalizePlayerId(playerId);
  if (getAcademySaleWeeksRemaining(state.academy,id,state.season,state.week)>0 || isGameOver(state) || !Object.prototype.hasOwnProperty.call(state.squad.players, id)) {
    return state;
  }
  const player = state.squad.players[id];
  if (!Number.isFinite(player.value) || player.value < 0) {
    return state;
  }
  const players = { ...state.squad.players };
  delete players[id];
  const transaction = createEconomyTransaction(
    state.economy.transactionSequence + 1, state.season, state.week,
    'income', 'player_sale', player.value, `Salg af ${player.name}`,
  );
  return reconcileGameState({
    ...state,
    budget: state.budget + player.value,
    squad: { ...state.squad, players },
    transferMarket: { ...state.transferMarket, [id]: { ...player, id, isForSale: false, askingPrice: undefined } },
    economy: { ...state.economy, transactionSequence: state.economy.transactionSequence + 1, transactions: [...state.economy.transactions, transaction] },
  });
};

export const updateOwnedPlayer = (state: GameState, playerId: string, updates: Partial<Player>): GameState => {
  const id = canonicalizePlayerId(playerId);
  if ((updates.isForSale===true && getAcademySaleWeeksRemaining(state.academy,id,state.season,state.week)>0) || isGameOver(state) || !Object.prototype.hasOwnProperty.call(state.squad.players, id)) {
    return state;
  }
  const existing = state.squad.players[id];
  const merged = { ...existing, ...updates, id };
  merged.asi = Number.isFinite(merged.asi)
    ? Math.max(1, Math.min(100, Math.round(merged.asi)))
    : existing.asi;
  if (merged.skills) {
    const normalizedSkills = { ...merged.skills };
    for (const key of SKILL_KEYS) {
      const value = merged.skills[key];
      normalizedSkills[key] = Number.isFinite(value)
        ? Math.max(1, Math.min(100, Math.round(value)))
        : existing.skills[key];
    }
    merged.skills = normalizedSkills;
  }
  return reconcileGameState({
    ...state,
    squad: {
      ...state.squad,
      players: { ...state.squad.players, [id]: merged },
    },
  });
};

export const GameProvider = ({ children, initialState, observeStateCommit }: {
  children: ReactNode;
  initialState?: unknown;
  /** Optional QA observation of the actual in-memory action commit, before persistence. */
  observeStateCommit?: (state: Readonly<GameState>) => void;
}) => {
  const [gameState, setReactGameState] = useState<GameState>(() => loadGameState(initialState) ?? reconcileGameState(createInitialGameState()));
  const [storageError, setStorageError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<'saving' | 'saved' | 'error'>('saving');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const stateRef = useRef(gameState);
  const saveVersion = useRef(0);
  const persist = (next: GameState) => {
    const version = ++saveVersion.current;
    setSaveStatus('saving');
    void saveStoredGameState(next)
      .then(() => {
        if (saveVersion.current === version) {
          setStorageError(null);
          setSaveStatus('saved');
          setLastSavedAt(new Date().toISOString());
        }
      })
      .catch(() => {
        if (saveVersion.current === version) {
          setStorageError('Seneste ændringer kunne ikke gemmes. Der kan være for lidt ledig lagerplads.');
          setSaveStatus('error');
        }
      });
  };
  const setGameState = (update: GameState | ((prev: GameState) => GameState)) => {
    const next = typeof update === 'function' ? update(stateRef.current) : update;
    if (next === stateRef.current) return;
    stateRef.current = next;
    observeStateCommit?.(stateRef.current);
    // Save transitions at the action boundary, not after a component re-render.
    persist(next);
    setReactGameState(next);
  };

  useEffect(() => { persist(stateRef.current); }, []);

  useEffect(() => {
    const pending = gameState.pendingMatch;
    if (!pending||pending.shootout) return undefined;
    const complete = () => setGameState(prev => finishRoundMatch(prev, pending));
    complete();
    const timer = window.setInterval(complete, MATCH_CLOCK_POLL_MS);
    return () => window.clearInterval(timer);
  }, [gameState.pendingMatch]);

  const startMatch = (fixtureId: string): boolean => {
    const previous = stateRef.current;
    const next = startRoundMatch(previous, fixtureId);
    if (next === previous) return false;
    setGameState(next);
    return true;
  };

  const selectClub = (club: Club, mode: StartMode = 'A', expectedState?: GameState): string | null => {
    const prev = stateRef.current;
    if (expectedState && prev !== expectedState) return 'Spiltilstanden er ændret. Vælg startformen igen.';
    setGameState({ ...createNewClubGameState(club, mode), managerArchive: prev.managerArchive });
    return null;
  };

  const restartCurrentClub = (mode: StartMode = 'A', expectedState?: GameState): string | null => {
    const prev = stateRef.current;
    if (expectedState && prev !== expectedState) return 'Spiltilstanden er ændret. Vælg startformen igen.';
    if (!prev.selectedClub) return 'Vælg først en klub.';
    const entry = makeManagerArchiveEntry(prev, new Date().toISOString(), `${Date.now()}-${prev.selectedClub.id}`);
    setGameState({ ...createNewClubGameState(prev.selectedClub, mode), managerArchive: entry ? addManagerArchiveEntry(prev.managerArchive, entry) : prev.managerArchive });
    return null;
  };

  const addPlayer = (player: Player): boolean => {
    const previous = stateRef.current;
    const next = purchasePlayer(previous, player.id);
    if (next === previous) {
      return false;
    }
    setGameState(next);
    return true;
  };

  const sellPlayer = (playerId: string):boolean => {
    const prev=stateRef.current;
    const next=sellOwnedPlayer(prev,playerId);
    if(next===prev)return false;
    setGameState(next);
    return true;
  };

  const updatePlayer = (playerId: string, updates: Partial<Player>) => {
    if (isGameOver(stateRef.current)) {
      return;
    }

    setGameState(prev => updateOwnedPlayer(prev, playerId, updates));
  };

  const setStartingLineup = (playerIds: string[]) => {
    setGameState(prev => !canChangeTactics(prev) ? prev : ({
      ...prev,
      startingLineup: normalizeStartingLineup(playerIds, prev.squad.players),
    }));
  };

  const setFormation = (formation:Formation):string|null => {
    const prev=stateRef.current;
    if(!isFormation(formation))return 'Vælg en gyldig formation.';
    if(!canChangeTactics(prev))return 'Formationen er låst indtil næste kamp.';
    if(formation!==prev.formation){
      setGameState({...prev,formation,startingLineup:recommendLineup(getActiveMatchPlayers(prev),formation)});
    }
    return null;
  };

  const changeStadium = (direction: StadiumChangeDirection, seats: number): string | null => {
    const current = stateRef.current;
    if (isGameOver(current)) return 'Managerkarrieren er afsluttet.';
    const change = calculateStadiumChange(current.stadiumCapacity, direction, seats);
    if (!change) return 'Ugyldig stadionændring eller færre end 500 pladser.';
    if (current.budget < change.cost) return 'Klubben har ikke råd til ombygningen.';
    setGameState(prev => {
      const next = calculateStadiumChange(prev.stadiumCapacity, direction, seats);
      if (!next || isGameOver(prev) || prev.budget < next.cost) return prev;
      // A reduction removes the proportional carrying value of the seats disposed of.
      // This is a non-cash write-down, distinct from the cash demolition fee.
      const bookValue = calculateStadiumBookValueAfterChange(prev.stadiumCapacity, prev.economy.stadiumBookValue, next);
      const transaction = createEconomyTransaction(
        prev.economy.transactionSequence + 1, prev.season, prev.week,
        'expense', 'stadium_upgrade', next.cost,
        direction === 'expand' ? `Stadionudbygning: ${seats} pladser` : `Stadionreduktion: ${seats} pladser`,
      );
      return reconcileGameState({ ...prev, budget: prev.budget - next.cost,
        stadiumCapacity: next.nextCapacity,
        economy: { ...prev.economy, stadiumBookValue: bookValue,
          transactions: [...prev.economy.transactions, transaction],
          transactionSequence: prev.economy.transactionSequence + 1 },
      });
    });
    return null;
  };

  // Compatibility adapter; exactly the same transaction and validation as variable construction.
  const upgradeStadium = () => { changeStadium('expand', STADIUM_UPGRADE_SEATS); };

  const upgradeTrainingFacility = (): string | null => {
    if (isGameOver(stateRef.current)) return 'Managerkarrieren er afsluttet.';
    const currentLevel = clampFacilityLevel(gameState.trainingFacilityLevel);
    const cost = getFacilityUpgradeCost(currentLevel, TRAINING_FACILITY_COSTS);
    if (!cost) return 'Træningsanlægget er allerede på maksimum niveau 5.';
    if (gameState.budget < cost) {
      return `Du mangler ${(cost - gameState.budget).toLocaleString('da-DK')} kr.`;
    }

    setGameState(prev => {
      const level = clampFacilityLevel(prev.trainingFacilityLevel);
      const nextCost = getFacilityUpgradeCost(level, TRAINING_FACILITY_COSTS);
      if (!nextCost || isGameOver(prev) || prev.budget < nextCost) return prev;
      const nextLevel = level + 1;
      const transaction = createEconomyTransaction(
        prev.economy.transactionSequence + 1,
        prev.season,
        prev.week,
        'expense',
        'facility_upgrade',
        nextCost,
        `Opgradering af træningsanlæg til niveau ${nextLevel}`,
      );
      return reconcileGameState({
        ...prev,
        budget: prev.budget - nextCost,
        trainingFacilityLevel: nextLevel,
        economy: {
          ...prev.economy,
          transactions: [...prev.economy.transactions, transaction],
          transactionSequence: prev.economy.transactionSequence + 1,
        },
      });
    });
    return null;
  };

  const upgradeMedicalFacility = (): string | null => {
    if (isGameOver(stateRef.current)) return 'Managerkarrieren er afsluttet.';
    const currentLevel = clampFacilityLevel(gameState.medicalFacilityLevel);
    const cost = getFacilityUpgradeCost(currentLevel, MEDICAL_FACILITY_COSTS);
    if (!cost) return 'Medicinsk facility er allerede på maksimum niveau 5.';
    if (gameState.budget < cost) {
      return `Du mangler ${(cost - gameState.budget).toLocaleString('da-DK')} kr.`;
    }

    setGameState(prev => {
      const level = clampFacilityLevel(prev.medicalFacilityLevel);
      const nextCost = getFacilityUpgradeCost(level, MEDICAL_FACILITY_COSTS);
      if (!nextCost || isGameOver(prev) || prev.budget < nextCost) return prev;
      const nextLevel = level + 1;
      const transaction = createEconomyTransaction(
        prev.economy.transactionSequence + 1,
        prev.season,
        prev.week,
        'expense',
        'facility_upgrade',
        nextCost,
        `Opgradering af medicinsk facility til niveau ${nextLevel}`,
      );
      return reconcileGameState({
        ...prev,
        budget: prev.budget - nextCost,
        medicalFacilityLevel: nextLevel,
        economy: {
          ...prev.economy,
          transactions: [...prev.economy.transactions, transaction],
          transactionSequence: prev.economy.transactionSequence + 1,
        },
      });
    });
    return null;
  };

  const setCoachLevel = (level: number): string | null => {
    const prev = stateRef.current;
    if (isGameOver(prev)) return 'Managerkarrieren er afsluttet.';
    if (!isCoachLevel(level)) return 'Vælg en træner med 1–5 stjerner, eller 0 for ingen træner.';
    if (!canChangeCoach(prev)) return 'Træneren kan kun ændres før kampstart. Afslut ugens afregning for at skifte træner.';
    if (level !== prev.coachLevel) setGameState(reconcileGameState({ ...prev, coachLevel: level }));
    return null;
  };

  const setTactics = (tactics: Tactics): string | null => {
    const prev=stateRef.current;
    if (!isTactics(tactics)) return 'Vælg en gyldig mentalitet og spillestil.';
    if (!canChangeTactics(prev)) return 'Taktikken kan ændres før kampstart, også før en pokalkamp.';
    if (JSON.stringify(normalizeTactics(tactics))!==JSON.stringify(normalizeTactics(prev.tactics))) {
      setGameState({...prev,tactics:normalizeTactics(tactics)});
    }
    return null;
  };

  const setMatchSpeed = (speed:MatchSpeed):string|null => {
    const prev=stateRef.current;
    if (!isMatchSpeed(speed)) return 'Vælg ×0,5, ×1 eller ×5.';
    if (!prev.selectedClub || isGameOver(prev)) return 'Der er ingen aktiv manageransættelse.';
    setGameState(setMatchPlaybackSpeed(prev,speed));
    return null;
  };

  const setAcademyLevel = (level:AcademyLevel):string|null => {
    const prev=stateRef.current;
    if(!isAcademyLevel(level))return 'Vælg akademiniveau 0–5.';
    if(!canChangeAcademy(prev))return 'Akademiets niveau kan kun ændres før kampstart.';
    if(prev.academy.level!==level)setGameState(reconcileGameState({...prev,academy:{...prev.academy,level}}));
    return null;
  };

  const signAcademyPlayer = (id:string):string|null => {
    const prev=stateRef.current;
    if(!canChangeAcademy(prev))return 'Talenter kan kun optages før kampstart.';
    const candidate=prev.academy.candidates.find(c=>c.player.id===id);
    if(!candidate)return 'Talentet er ikke længere tilgængeligt.';
    if(Object.keys(prev.squad.players).length>=MAX_SQUAD_SIZE)return `Truppen er fuld (maks. ${MAX_SQUAD_SIZE} spillere).`;
    if(Object.prototype.hasOwnProperty.call(prev.squad.players,id)||Object.prototype.hasOwnProperty.call(prev.transferMarket,id))return 'Spilleren er allerede registreret.';
    const player={...candidate.player,isForSale:false,askingPrice:undefined};
    const academy={...prev.academy,candidates:prev.academy.candidates.filter(c=>c.player.id!==id),
      saleLocks:{...prev.academy.saleLocks,[id]:getCareerWeekIndex(prev.season,prev.week)+ACADEMY_CYCLE_WEEKS}};
    setGameState(reconcileGameState({...prev,academy,squad:{...prev.squad,players:{...prev.squad.players,[id]:player}}}));
    return null;
  };

  const releaseAcademyPlayer = (id:string):string|null => {
    const prev=stateRef.current;
    if(!canChangeAcademy(prev))return 'Talenter kan kun frigives før kampstart.';
    if(!prev.academy.candidates.some(c=>c.player.id===id))return 'Talentet er ikke længere tilgængeligt.';
    setGameState({...prev,academy:{...prev.academy,candidates:prev.academy.candidates.filter(c=>c.player.id!==id)}});
    return null;
  };

  const takeLoan = (requestedAmount?: number): string | null => {
    const prev = stateRef.current;
    if (!prev.selectedClub) {
      return 'Vælg en klub først.';
    }

    if (prev.economy.isBankrupt) {
      return 'Klubben er konkurs. Start et nyt spil for at fortsætte.';
    }

    if (isCareerComplete(prev)) return 'Din manageransættelse er afsluttet.';

    const offer = calculateLoanOffer({
      cash: prev.budget,
      debt: prev.economy.debt,
      stadiumBookValue: prev.economy.stadiumBookValue,
      squadValue: calculateSquadValue(prev.squad.players),
    });
    const weekKey = buildWeekKey(prev.season, prev.week);

    if (prev.economy.lastLoanWeekKey === weekKey) {
      return 'Bestyrelsen godkender kun ét nyt lån pr. uge.';
    }

    if (!offer.available || offer.amount <= 0) {
      return 'Bestyrelsen afviser flere lån på det nuværende økonomiske grundlag.';
    }

    const amount = requestedAmount ?? offer.amount;
    if (!isSafeInteger(amount) || amount <= 0 || amount > offer.amount) {
      return 'Vælg et lånebeløb mellem 1 kr. og den ledige gældsramme.';
    }

    const transaction = createEconomyTransaction(
      prev.economy.transactionSequence + 1,
      prev.season,
      prev.week,
      'income',
      'loan',
      amount,
      'Optaget driftslån',
    );

    setGameState(reconcileGameState({
      ...prev,
      budget: prev.budget + amount,
      economy: {
       ...prev.economy,
       debt: prev.economy.debt + amount,
       loanBalances: [...normalizeLoanBalances(prev.economy.debt, prev.economy.loanBalances),
         { id: transaction.id, principal: amount, remaining: amount }],
       lastLoanWeekKey: weekKey,
       transactions: [...prev.economy.transactions, transaction],
       transactionSequence: prev.economy.transactionSequence + 1,
      },
    }));

    return null;
  };

  const setWeeklyRepayment = (amount: number) => {
    if (!isSafeInteger(amount) || amount < 0) return;
    setGameState(prev => {
      if (!prev.selectedClub || isGameOver(prev) || prev.economy.debt === 0) return prev;
      const { minimum, max } = getRepaymentPlan(prev.economy);
      const clamped = Math.min(max, Math.max(minimum, amount));
      return reconcileGameState({
        ...prev,
        economy: { ...prev.economy, preferredWeeklyRepayment: clamped === minimum ? null : clamped },
      });
    });
  };

  const handleNextWeek = (expectedWeekKey?: string): number | null => {
    let revenue: number | null = null;

    setGameState(prev => {
      if (!prev.selectedClub || isGameOver(prev)) {
        return prev;
      }

      if (prev.pendingMatch || (expectedWeekKey !== undefined && expectedWeekKey !== buildWeekKey(prev.season, prev.week))) return prev;
      const seasonFixtures = getSeasonFixtures(prev.selectedClub, prev.leagueMembership);
      const currentFixture = seasonFixtures.find(fixture => fixture.week === prev.week);
      if (!currentFixture) return prev;
      const isSeasonFinished = currentFixture.week === seasonFixtures[seasonFixtures.length - 1]?.week;
      const isFinalSeason = isSeasonFinished && prev.season === MAX_CAREER_SEASONS;
      if (isSeasonFinished && !seasonFixtures.every(fixture => prev.leagueMatches.some(match =>
        match.season === prev.season && match.isUserMatch && match.fixtureId === fixture.id))) return prev;

      const currentWeekKey = buildWeekKey(prev.season, prev.week);
      const matchResult = getWeeklyMatchResult(prev);
      if (matchResult === 'none' || prev.economy.lastProcessedWeekKey === currentWeekKey) {
        return prev;
      }

      if(getUpcomingCupFixture(prev))return prev;
      // All non-manager cup fixtures settle once, without an extra economic or development cycle.
      const cup=getCurrentCup(prev);
      const automaticCupRecords=cup?buildCupRoundRecords(cup,prev.week,prev.selectedClub.id):[];
      const cupSeasons=automaticCupRecords.length?prev.cupSeasons.map(entry=>entry===cup?{...entry,matches:[...entry.matches,...automaticCupRecords]}:entry):prev.cupSeasons;
      const transition = isSeasonFinished
        ? completeLeagueSeason(prev.selectedClub, prev.leagueMembership, prev.season, prev.leagueMatches) : null;
      if (isSeasonFinished && !transition) return prev;

      const repayment = applyLoanRepayment(prev.economy);
      const cupRecord = getUnsettledCupRecord(prev);
      const { ticketRevenue, cupTicketRevenue, cupPrizeIncome, sponsorIncome, mediaIncome, wageBill, coachSalary, totalWageBill, operationsCost, cupOperationsCost, trainingMaintenance, medicalMaintenance, facilityMaintenance, academyCost, squadValue, ordinaryInterestCost, overdraftInterestCost, averageWeekIncome, averageWeekNet } =
        calculateOperatingForecast({
          selectedClub: prev.selectedClub, fanCount: prev.fanCount, fanMood: prev.fanMood,
          stadiumCapacity: prev.stadiumCapacity, players: prev.squad.players, cash: prev.budget, coachLevel: prev.coachLevel, academyLevel:prev.academy.level,
          trainingFacilityLevel:prev.trainingFacilityLevel, medicalFacilityLevel:prev.medicalFacilityLevel,
          debt: prev.economy.debt, stadiumBookValue: prev.economy.stadiumBookValue, matchResult, isHome:currentFixture.isHome, cupRecord, principalRepayment: repayment.amount,
        });

      const newTransactions:EconomyTransaction[] = [];
      const addOperatingTransaction=(type:EconomyTransaction['type'],category:EconomyTransaction['category'],amount:number,description:string)=>{
        newTransactions.push(createEconomyTransaction(
          prev.economy.transactionSequence+newTransactions.length+1,prev.season,prev.week,type,category,amount,description));
      };
      // League and cup receipts share the one weekly settlement, but have distinct ledger categories.
      if(currentFixture.isHome) addOperatingTransaction('income','ticket_sales',ticketRevenue,`Billetindtægter fra ligahjemmekamp i uge ${prev.week}`);
      if (cupRecord && isCompletedCupHomeMatch(cupRecord, prev.selectedClub.id)) {
        addOperatingTransaction('income','cup_ticket_sales',cupTicketRevenue,`Billetindtægter fra pokalhjemmekamp · ${CUP_ROUND_NAMES[cupRecord.round]}`);
        addOperatingTransaction('expense','cup_operations',cupOperationsCost,`Marginal pokaldrift · ${CUP_ROUND_NAMES[cupRecord.round]}`);
      }
      if (cupRecord && cupPrizeIncome > 0) addOperatingTransaction('income','cup_prize',cupPrizeIncome,
        `Pokalpræmie · ${CUP_ROUND_NAMES[cupRecord.round]}${cupRecord.winnerId === prev.selectedClub.id ? ' · sejr' : ' · finalist'}`);
      addOperatingTransaction('income','sponsor',sponsorIncome,
        matchResult==='win'?'Sponsorindtægt efter sejr':matchResult==='draw'?'Sponsorindtægt efter uafgjort':matchResult==='loss'?'Sponsorindtægt efter nederlag':'Ugentlig sponsorindtægt');
      addOperatingTransaction('income','media_income',mediaIncome,`Medie- og TV-indtægter · ${prev.selectedClub.league}`);
      addOperatingTransaction('expense','wages',wageBill,'Ugentlig lønudbetaling');
      addOperatingTransaction('expense','operations',operationsCost,'Drift af stadion og klub');
      if(facilityMaintenance>0)addOperatingTransaction('expense','facility_maintenance',facilityMaintenance,
        `Ugentlig vedligeholdelse: træningsanlæg ${trainingMaintenance.toLocaleString('da-DK')} kr., medicinsk anlæg ${medicalMaintenance.toLocaleString('da-DK')} kr.`);
      if(ordinaryInterestCost>0)addOperatingTransaction('expense','interest',ordinaryInterestCost,'Ugentlig rente på almindeligt lån');
      if(overdraftInterestCost>0)addOperatingTransaction('expense','interest',overdraftInterestCost,'Ugentlig rente på kassekredit');
      if(repayment.amount>0)addOperatingTransaction('expense','loan_repayment',repayment.amount,'Ugentligt afdrag på gæld');
      if(coachSalary>0)addOperatingTransaction('expense','coach_wages',coachSalary,`Ugentlig løn til cheftræner (${prev.coachLevel} stjerner)`);
      if(academyCost>0)addOperatingTransaction('expense','academy',academyCost,`Ugentlig drift af ungdomsakademi (niveau ${prev.academy.level})`);

      const totalIncome = newTransactions
        .filter(transaction => transaction.type === 'income')
        .reduce((sum, transaction) => sum + transaction.amount, 0);
      const totalExpenses = newTransactions
        .filter(transaction => transaction.type === 'expense')
        .reduce((sum, transaction) => sum + transaction.amount, 0);
      const updatedBudget = prev.budget + totalIncome - totalExpenses;
      const combinedTransactions = [...prev.economy.transactions, ...newTransactions];
      const lastWeekSummary = calculatePeriodSummary(
        getAccountingEntries({transactions:combinedTransactions,archivedWeeks:prev.economy.archivedWeeks},prev.season,prev.week),
        prev.season, prev.week);
      const completedWeekEquity = calculateEquity(
        updatedBudget,
        squadValue,
        prev.economy.stadiumBookValue,
        repayment.debt,
      );
      const completedWeekBoardStatus = calculateBoardStatus({
        cash: updatedBudget,
        debt: repayment.debt + Math.max(0,-updatedBudget),
        equity: completedWeekEquity,
        wageBill: totalWageBill,
        projectedIncome: averageWeekIncome,
        weeklyCashflow: averageWeekNet,
      });
      const consecutiveCrisisWeeks = completedWeekBoardStatus.level === 'Krise'
        ? prev.economy.consecutiveCrisisWeeks + 1
        : 0;

      // Post wages/interest using the current week values first. Training/aging changes the
      // next week's assets and ratings only, never the just-settled cash transactions.
      const settledSolvency = calculateClubSolvency(updatedBudget, squadValue, prev.economy.stadiumBookValue, repayment.debt);
      const progressed = settledSolvency.isBankrupt
        ? { players: prev.squad.players, market: prev.transferMarket }
        : developPlayerPool(prev.squad.players, prev.transferMarket, getCurrentWeekMatch(prev)?.development, isSeasonFinished);
      const retirement = !settledSolvency.isBankrupt && isSeasonFinished
        ? retireAndRenewPlayers(progressed.players,progressed.market,prev.selectedClub.id,prev.season,isFinalSeason) : null;
      const nextPlayers=retirement?.players??progressed.players;
      const nextMarket=retirement?.market??progressed.market;
      const completedWeeks=getCareerWeekIndex(prev.season,prev.week)+1;
      const academy=settledSolvency.isBankrupt ? prev.academy
        : settleAcademyWeek(prev.academy,prev.selectedClub.id,completedWeeks,isSeasonFinished,isFinalSeason,nextPlayers,nextMarket);
      revenue = ticketRevenue;
      return reconcileGameState({
        ...prev,
        week: isFinalSeason ? prev.week : isSeasonFinished ? 1 : prev.week + 1,
        season: isSeasonFinished && !isFinalSeason ? prev.season + 1 : prev.season,
        budget: updatedBudget,
        squad: { ...prev.squad, players:nextPlayers },
        transferMarket: nextMarket,
        academy:retirement ? {...academy,lastRetirement:retirement.summary} : academy,
        selectedClub: isFinalSeason ? prev.selectedClub : transition?.selectedClub ?? prev.selectedClub,
        leagueMembership: isFinalSeason ? prev.leagueMembership : transition?.membership ?? prev.leagueMembership,
        leagueMatches: transition?.matches ?? prev.leagueMatches,
        cupSeasons:transition&&!isFinalSeason&&!settledSolvency.isBankrupt
          ? [...cupSeasons,createCupSeason(prev.season+1,transition.membership,transition.nextCupSeedIds)]
          : cupSeasons,
        seasonHistory: transition
          ? [...prev.seasonHistory.filter(entry => entry.season !== prev.season), transition.archive]
            .sort((a, b) => a.season - b.season)
          : prev.seasonHistory,
        economy: {
          ...prev.economy,
          debt: repayment.debt,
          loanBalances: repayment.loanBalances,
          preferredWeeklyRepayment: repayment.preferredWeeklyRepayment,
          consecutiveCrisisWeeks,
          isBankrupt: settledSolvency.isBankrupt,
          bankWarningHistory: updateBankWarningHistory(prev.economy.bankWarningHistory,bankCreditPosition({cash:updatedBudget,squadValue,stadiumBookValue:prev.economy.stadiumBookValue,termDebt:repayment.debt}),prev.season,prev.week),
          lastProcessedWeekKey: currentWeekKey,
          transactions: combinedTransactions,
          transactionSequence: prev.economy.transactionSequence + newTransactions.length,
          lastWeekSummary,
        },
      });
    });

    return revenue;
  };

  const recordMatchResult = (fixture: ScheduledMatch, userGoals: number, opponentGoals: number, details?: MatchDetails) => {
    // Historical deterministic QA invokes an injected result in the server-side harness.
    // Browser/PWA users must start via startRoundMatch and finish its committed playback.
    if (typeof window !== 'undefined') return;
    setGameState(prev => {
      const isCup=canStartCurrentCupFixture(prev,fixture.id);
      const current = isCup?getUpcomingCupFixture(prev):getCurrentFixture(prev);
      if (!prev.selectedClub || !current || (!isCup&&!canStartCurrentFixture(prev, fixture.id))
        || Object.keys(prev.squad.players).length < 4
        || ![userGoals, opponentGoals].every(goal => isSafeInteger(goal) && goal >= 0)) return prev;
      const homeGoals = current.isHome ? userGoals : opponentGoals;
      const awayGoals = current.isHome ? opponentGoals : userGoals;
      if(isCup){
        const records=buildCupRoundRecords(getCurrentCup(prev)!,prev.week,prev.selectedClub.id,{
          fixtureId:current.id,score:{homeGoals,awayGoals,details,tactics:getMatchTacticalSetup(prev,current)?.snapshot},
        });
        return commitCupRecords(prev,records);
      }
      return commitRoundRecords(prev, buildRoundMatchRecords(
        getLeagueSeasonSchedule(prev.selectedClub, prev.leagueMembership), prev.season, prev.selectedClub.id,
        current.id, { homeGoals, awayGoals, details, development: getMatchDevelopmentContext(prev), tactics:getMatchTacticalSetup(prev,current)?.snapshot }, prev.leagueMatches,
      ));
    });
  };

  const restoreGameState = (saved: unknown): boolean => {
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return false;
    const candidate = saved as Partial<GameState>;
    if (!candidate.selectedClub || typeof candidate.selectedClub.id !== 'string'
      || !Number.isInteger(candidate.season) || !Number.isInteger(candidate.week)
      || !candidate.squad || typeof candidate.squad !== 'object'
      || !Array.isArray(candidate.leagueMatches)) return false;
    const restored = loadGameState(saved);
    if (!restored?.selectedClub || restored.selectedClub.id !== candidate.selectedClub.id) return false;
    setGameState(restored);
    return true;
  };

  const resetGame = () => {
    setGameState(prev => {
      const entry = makeManagerArchiveEntry(prev, new Date().toISOString(), `${Date.now()}-${prev.selectedClub?.id ?? 'club'}`);
      return { ...reconcileGameState(createInitialGameState()), managerArchive: entry ? addManagerArchiveEntry(prev.managerArchive, entry) : prev.managerArchive };
    });
  };

  return (
    <GameContext.Provider
      value={{
        gameState,
        storageError,
        saveStatus,
        lastSavedAt,
        selectClub,
        restartCurrentClub,
        addPlayer,
        sellPlayer,
        updatePlayer,
        setStartingLineup,
        setFormation,
        upgradeStadium,
        changeStadium,
        upgradeTrainingFacility,
        upgradeMedicalFacility,
        setCoachLevel,
        setTactics,
        setMatchSpeed,
        setAcademyLevel,
        signAcademyPlayer,
        releaseAcademyPlayer,
        takeLoan,
        setWeeklyRepayment,
        handleNextWeek,
        startMatch,
        choosePenaltyZone:(zone,expectedTurn,fixtureId)=>setGameState(prev=>choosePenaltyZone(prev,zone,expectedTurn,fixtureId)),
        recordMatchResult,
        resetGame, restoreGameState,
      }}
    >
      {children}
    </GameContext.Provider>
  );
};

export const useGame = () => {
  const context = useContext(GameContext);
  if (!context) {
    throw new Error('useGame skal bruges inden i en GameProvider');
  }
  return context;
};

