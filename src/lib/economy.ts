import { calculateEquity, bankCreditPosition, bankWeeklyInterest, isEquityExhausted } from './bankCredit';
import { WEEKLY_INTEREST_RATE } from './financeRates';
export { calculateEquity } from './bankCredit';
export { SEASON_INTEREST_RATE, WEEKS_PER_SEASON, WEEKLY_INTEREST_RATE } from './financeRates';
import type { CupRecord } from '../data/cup';
import { getCupPrize, isCompletedCupHomeMatch } from './cupEconomy';
import { getTeamById } from '../data/leagues';
import type { EconomyPeriodSummary, EconomyState, EconomyTransaction, EconomyTransactionCategory, BoardStatus, BoardStatusLevel } from '../types/economy';
import type { Player, PlayerRole } from '../types/player';
import type { Club } from '../types/clubs';
import { getCoachSalary, type CoachLevel } from './coaches';
import { getAcademyWeeklyCost, type AcademyLevel } from './academyRules';
import { getTrainingWeeklyMaintenance, getMedicalWeeklyMaintenance } from './facilities';

export type MatchEconomyResult = 'win' | 'draw' | 'loss' | 'none';

interface LeagueEconomyProfile {
  sponsorBase: number;
  mediaIncome: number;
  operationsBase: number;
  stadiumBaseValue: number;
}

interface BoardStatusInput {
  cash: number;
  debt: number;
  equity: number;
  wageBill: number;
  projectedIncome: number;
  weeklyCashflow: number;
}

interface LoanOfferInput {
  cash: number;
  debt: number;
  stadiumBookValue: number;
  squadValue: number;
}

export interface EconomyTimelinePoint extends EconomyPeriodSummary {
  key: string;
  label: string;
}

const DEFAULT_PROFILE: LeagueEconomyProfile = {
  sponsorBase: 20000,
  mediaIncome: 0,
  operationsBase: 24000,
  stadiumBaseValue: 1600000,
};

const LEAGUE_ECONOMY_PROFILES: Record<string, LeagueEconomyProfile> = {
  Superliga: {
    sponsorBase: 55000,
    mediaIncome: 90000,
    operationsBase: 42000,
    stadiumBaseValue: 3800000,
  },
  '1. division': {
    sponsorBase: 40000,
    mediaIncome: 80000,
    operationsBase: 34000,
    stadiumBaseValue: 2800000,
  },
  '2. division': {
    sponsorBase: 35000,
    mediaIncome: 70000,
    operationsBase: 28000,
    stadiumBaseValue: 2100000,
  },
  '3. division': {
    // AP3 isolated linear media candidate; final tariff pending career validation and approval.
    sponsorBase: 28000,
    mediaIncome: 60000,
    operationsBase: 22000,
    stadiumBaseValue: 1500000,
  },
};

const PLAYER_ROLE_SALARY_MULTIPLIER: Record<PlayerRole, number> = {
  goalkeeper: 0.94,
  'center-back': 0.98,
  'full-back': 0.96,
  'defensive-midfielder': 1,
  'central-midfielder': 1.03,
  'attacking-midfielder': 1.08,
  winger: 1.06,
  striker: 1.1,
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

const roundToNearest = (value: number, unit: number) => Math.round(value / unit) * unit;

/** Age performance factor. The broad 28-32 peak is shared by skill growth and wages. */
export const getAgeSkillFactor = (age: number): number => {
  if (!Number.isFinite(age) || age <= 0) return 0.72;
  if (age >= 28 && age <= 32) return 1;
  if (age < 28) {
    if (age <= 16) return 0.72;
    return clamp(0.72 + (age - 16) * (0.28 / 12), 0.72, 0.999);
  }
  if (age >= 33 && age <= 35) return 0.97;
  if (age >= 36 && age <= 38) return 0.92;
  return 0.84;
};

const getLeagueEconomyProfile = (selectedClub: Club | null) =>
  (selectedClub?.league ? LEAGUE_ECONOMY_PROFILES[selectedClub.league] : undefined) ?? DEFAULT_PROFILE;

export const createEmptyBoardStatus = (): BoardStatus => ({
  level: 'Stabil',
  summary: 'Bestyrelsen er tilfreds med klubbens økonomi.',
  warnings: [],
  recommendations: ['Fortsæt med at holde balance mellem vækst og lønforbrug.'],
  restrictions: [],
});

export const createDefaultEconomyState = (
  selectedClub: Club | null,
  stadiumCapacity: number,
): EconomyState => ({
  debt: 0,
  loanBalances: [],
  preferredWeeklyRepayment: null,
  transactions: [],
  archivedWeeks: [],
  historyIncompleteThroughSeason: 0,
  transactionSequence: 0,
  stadiumBookValue: calculateStadiumBookValue(selectedClub, stadiumCapacity),
  weeklyInterestRate: WEEKLY_INTEREST_RATE,
  boardStatus: createEmptyBoardStatus(),
  consecutiveCrisisWeeks: 0,
  isBankrupt: false,
  lastProcessedWeekKey: null,
  lastLoanWeekKey: null,
  lastWeekSummary: null,
});

export const createEconomyTransaction = (
  sequence: number,
  season: number,
  week: number,
  type: EconomyTransaction['type'],
  category: EconomyTransactionCategory,
  amount: number,
  description: string,
): EconomyTransaction => ({
  id: `txn-${season}-${week}-${sequence}-${category}`,
  season,
  week,
  type,
  category,
  amount,
  description,
});

export const calculateSquadValue = (players: Record<string, Player> | Player[]) => {
  const playerList = Array.isArray(players) ? players : Object.values(players);
  return playerList.reduce((sum, player) => sum + player.value, 0);
};

export const estimateWeeklySalary = (player: Pick<Player, 'age' | 'asi' | 'value' | 'primaryRole'> & Partial<Pick<Player, 'salary'>>) => {
  if (typeof player.salary === 'number' && Number.isFinite(player.salary) && player.salary > 0) {
    return roundToNearest(player.salary, 100);
  }

  const roleMultiplier = PLAYER_ROLE_SALARY_MULTIPLIER[player.primaryRole];
  const skillIndex = clamp(player.asi, 1, 100);
  const ageFactor = getAgeSkillFactor(player.age);
  const skillSalary = 3500 + skillIndex * 180 * roleMultiplier * ageFactor;
  const rawSalary = player.value * 0.004 + skillSalary;

  return roundToNearest(clamp(rawSalary, 3500, 45000), 100);
};

export const calculateSquadWageBill = (players: Record<string, Player> | Player[]) => {
  const playerList = Array.isArray(players) ? players : Object.values(players);
  return playerList.reduce((sum, player) => sum + estimateWeeklySalary(player), 0);
};

/** AP3-U2: stadium choices for new clubs and future construction actions. */
export const STADIUM_MIN_CAPACITY = 500;
export const STADIUM_CAPACITY_STEPS = [500, 1000, 1500, 2000, 2500] as const;
export const STADIUM_BUILD_COST_PER_SEAT = 1000;
export const STADIUM_REDUCTION_COST_PER_SEAT = 100;
export type StadiumChangeDirection = 'expand' | 'reduce';

const STARTING_STADIUM_CAPACITY: Record<string, number> = {
  Superliga: 3000,
  '1. division': 1800,
  '2. division': 1000,
  '3. division': 500,
};

export const getStartingStadiumCapacity = (league: string): number =>
  STARTING_STADIUM_CAPACITY[league] ?? 3000;

export const calculateStadiumChange = (
  capacity: number,
  direction: StadiumChangeDirection,
  seats: number,
) => {
  if (!Number.isSafeInteger(capacity) || capacity < STADIUM_MIN_CAPACITY
    || (direction !== 'expand' && direction !== 'reduce')
    || !STADIUM_CAPACITY_STEPS.some(step => step === seats)) return null;
  const nextCapacity = capacity + (direction === 'expand' ? seats : -seats);
  if (!Number.isSafeInteger(nextCapacity) || nextCapacity < STADIUM_MIN_CAPACITY) return null;
  const cost = seats * (direction === 'expand' ? STADIUM_BUILD_COST_PER_SEAT : STADIUM_REDUCTION_COST_PER_SEAT);
  return { nextCapacity, cost, seats, direction };
};

/** Shared, non-cash valuation for the preview and actual construction action. */
export const calculateStadiumBookValueAfterChange = (
  capacity: number, bookValue: number, change: NonNullable<ReturnType<typeof calculateStadiumChange>>,
): number => change.direction === 'expand' ? bookValue + change.cost
  : Math.max(0, bookValue - Math.round(bookValue * change.seats / capacity));

// Historical A120/500 candidate only, not a released tariff.
export const AP3_CANDIDATE_MARGINAL_ATTENDANCE_RATE = 120;
export const TICKET_PRICE = 150;
export const STADIUM_UPGRADE_COST = 2500000;
// Historical construction cost, used only to estimate missing old book values.
const LEGACY_STADIUM_UPGRADE_COST = 500000;
export const STADIUM_UPGRADE_SEATS = 2500;

/** An ordinary league season has exactly 11 home and 11 away fixtures. */
export const LEAGUE_HOME_SHARE = 0.5;
export const calculateWeeklyMediaIncome = (selectedClub:Club|null):number =>
  selectedClub ? getLeagueEconomyProfile(selectedClub).mediaIncome : 0;

export const calculateTicketRevenue = (fanCount: number, stadiumCapacity: number) =>
  Math.max(0, Math.min(fanCount, stadiumCapacity) * TICKET_PRICE);

export const formatCurrency = (value: number, signed = false) => {
  const prefix = value < 0 ? '-' : signed && value > 0 ? '+' : '';
  return `${prefix}${Math.abs(value).toLocaleString('da-DK')} kr`;
};

export const calculateAttendanceEstimate = (
  transactions: EconomyTransaction[],
  season: number,
  fanCount: number,
  stadiumCapacity: number,
  homeWeeks?: ReadonlySet<number>,
) => {
  const capacity = Number.isFinite(stadiumCapacity) ? Math.max(0, stadiumCapacity) : 0;
  const current = Math.min(Number.isFinite(fanCount) ? Math.max(0, fanCount) : 0, capacity);
  const periods = new Map<number, number>();
  for (const transaction of transactions) {
    if (transaction.season !== season || (homeWeeks && !homeWeeks.has(transaction.week)) || transaction.category !== 'ticket_sales'
      || transaction.type !== 'income' || !Number.isFinite(transaction.amount) || transaction.amount < 0) {
      continue;
    }
    periods.set(transaction.week, (periods.get(transaction.week) ?? 0) + transaction.amount / TICKET_PRICE);
  }
  const weeks = [...periods.keys()].sort((left, right) => left - right);
  const average = periods.size > 0
    ? [...periods.values()].reduce((sum, attendance) => sum + attendance, 0) / periods.size
    : null;
  const occupancy = capacity > 0 ? clamp((average ?? current) / capacity * 100, 0, 100) : 0;
  return { capacity, current, average, occupancy, periodCount: periods.size, firstWeek: weeks[0], lastWeek: weeks[weeks.length - 1] };
};

export const calculateWeeklySponsorIncome = (
  selectedClub: Club | null,
  fanCount: number,
  fanMood: number,
  stadiumCapacity: number,
  matchResult: MatchEconomyResult,
) => {
  const profile = getLeagueEconomyProfile(selectedClub);
  const attendanceBase = Math.min(fanCount, stadiumCapacity);
  const resultBonus = matchResult === 'win' ? 30000 : matchResult === 'draw' ? 12000 : matchResult === 'loss' ? 2000 : 0;
  const ratingValue = (selectedClub?.baseRating ?? 60) * 850;
  const fanValue = attendanceBase * 12;
  const moodValue = fanMood * 480;

  return roundToNearest(profile.sponsorBase + ratingValue + fanValue + moodValue + resultBonus, 1000);
};

export const calculateWeeklyOperationsCost = (
  selectedClub: Club | null,
  fanCount: number,
  stadiumCapacity: number,
) => {
  const profile = getLeagueEconomyProfile(selectedClub);
  return roundToNearest(profile.operationsBase + stadiumCapacity * 6 + fanCount * 3, 1000);
};

/** Historical minimum for initialization and legacy saves without a book value.
 * Never reprice already-built seats at the current construction cost.
 * Actual new investments are added to the persisted book value at cost. */
export const calculateStadiumBookValue = (selectedClub: Club | null, stadiumCapacity: number) => {
  // Stadium assets are based on the founding club profile, not the current division.
  const profile = getLeagueEconomyProfile(getTeamById(selectedClub?.id) ?? selectedClub);
  const upgrades = Math.max(0, Math.round((stadiumCapacity - 3000) / STADIUM_UPGRADE_SEATS));
  return profile.stadiumBaseValue + upgrades * LEGACY_STADIUM_UPGRADE_COST;
};

/** Club value is gross assets; an overdraft is a liability, never a negative asset. */
export const calculateClubSolvency = (cash: number, squadValue: number, stadiumBookValue: number, debt: number) => {
  const clubValue = Math.max(0, cash) + squadValue + stadiumBookValue;
  const equity = calculateEquity(cash, squadValue, stadiumBookValue, debt);
  // The same net equity threshold applies whether cash is negative, zero or positive.
  // This is a financial calculation; only an active selected club can end a career.
  const bankruptcyThreshold = 0;
  const equityRatio = clubValue > 0 ? equity / clubValue : equity < 0 ? -Infinity : 0;
  const isBankrupt = isEquityExhausted(equity);
  return { clubValue, equity, bankruptcyThreshold, equityRatio, isBankrupt };
};

interface OperatingForecastInput {
  selectedClub: Club | null;
  fanCount: number;
  fanMood: number;
  stadiumCapacity: number;
  players: Record<string, Player>;
  cash: number;
  debt: number;
  stadiumBookValue: number;
  matchResult: MatchEconomyResult;
  isHome: boolean;
  cupRecord?: CupRecord;
  principalRepayment?: number;
  coachLevel?: CoachLevel;
  academyLevel?: AcademyLevel;
  trainingFacilityLevel?: number;
  medicalFacilityLevel?: number;
}

/** The same operating figures for the next settlement, the board and UI previews. */
export const calculateOperatingForecast = ({
  selectedClub, fanCount, fanMood, stadiumCapacity, players, cash, debt, stadiumBookValue, matchResult, isHome, cupRecord, principalRepayment = 0, coachLevel = 0, academyLevel = 0, trainingFacilityLevel = 1, medicalFacilityLevel = 1,
}: OperatingForecastInput) => {
  const homeTicketRevenue = selectedClub ? calculateTicketRevenue(fanCount, stadiumCapacity) : 0;
  const ticketRevenue = isHome ? homeTicketRevenue : 0;
  const averageTicketRevenue = homeTicketRevenue * LEAGUE_HOME_SHARE;
  const mediaIncome = calculateWeeklyMediaIncome(selectedClub);
  const sponsorIncome = calculateWeeklySponsorIncome(selectedClub, fanCount, fanMood, stadiumCapacity, matchResult);
  const wageBill = calculateSquadWageBill(players);
  const coachSalary = getCoachSalary(coachLevel);
  const totalWageBill = wageBill + coachSalary;
  const academyCost = getAcademyWeeklyCost(academyLevel);
  // AP3-R4 candidate: marginal cost on actual home-match attendance above the common reference.
  const referenceCapacity = selectedClub ? 500 : stadiumCapacity;
  const marginalLeagueAttendanceCost = selectedClub ? Math.max(0, Math.min(fanCount, stadiumCapacity) - referenceCapacity) * AP3_CANDIDATE_MARGINAL_ATTENDANCE_RATE : 0;
  const actualMarginalCost = isHome ? marginalLeagueAttendanceCost : 0;
  const operationsCost = calculateWeeklyOperationsCost(selectedClub, fanCount, stadiumCapacity) + actualMarginalCost;
  const trainingMaintenance = getTrainingWeeklyMaintenance(trainingFacilityLevel);
  const medicalMaintenance = getMedicalWeeklyMaintenance(medicalFacilityLevel);
  const facilityMaintenance = trainingMaintenance + medicalMaintenance;
  const squadValue = calculateSquadValue(players);
  const solvency = calculateClubSolvency(cash, squadValue, stadiumBookValue, debt);
  const interestRate = WEEKLY_INTEREST_RATE;
  const bankCredit = bankCreditPosition({cash,squadValue,stadiumBookValue,termDebt:debt});
  const {ordinaryInterest:ordinaryInterestCost,overdraftInterest:overdraftInterestCost,totalInterest:interestCost} = bankWeeklyInterest(cash,debt);
  const cupTicketRevenue = isCompletedCupHomeMatch(cupRecord, selectedClub?.id) ? homeTicketRevenue : 0;
  const cupOperationsCost = isCompletedCupHomeMatch(cupRecord, selectedClub?.id) ? marginalLeagueAttendanceCost : 0;
  const cupPrizeIncome = getCupPrize(cupRecord, selectedClub?.id);
  const income = ticketRevenue + sponsorIncome + mediaIncome + cupTicketRevenue + cupPrizeIncome;
  // A single away week has no gate receipts. The underlying operating trend uses
  // a half-season share of gate receipts, while actual cash and insolvency use exact venue.
  // One-off cup receipts are real cash, not recurring league operating income.
  const averageWeekIncome = averageTicketRevenue + sponsorIncome + mediaIncome;
  const expenses = totalWageBill + operationsCost + cupOperationsCost + facilityMaintenance + academyCost + interestCost + principalRepayment;
  const cashAfterSettlement = cash + income - expenses;
  const projectedDebt = Math.max(0, debt - principalRepayment);
  const projectedSolvency = calculateClubSolvency(cashAfterSettlement, squadValue, stadiumBookValue, projectedDebt);
  const projectedBankCredit = bankCreditPosition({cash:cashAfterSettlement,squadValue,stadiumBookValue,termDebt:projectedDebt});
  return { principalRepayment, ticketRevenue, cupTicketRevenue, cupPrizeIncome, homeTicketRevenue, averageTicketRevenue, sponsorIncome, mediaIncome, isHome, averageWeekIncome, averageWeekNet:averageWeekIncome-expenses+cupOperationsCost+actualMarginalCost-marginalLeagueAttendanceCost*LEAGUE_HOME_SHARE, wageBill, coachSalary, totalWageBill, operationsCost, cupOperationsCost, trainingMaintenance, medicalMaintenance, facilityMaintenance, academyCost, squadValue, equity: solvency.equity,
    solvency, projectedSolvency, bankCredit, projectedBankCredit, interestRate, ordinaryInterestCost, overdraftInterestCost, interestCost, income, expenses, net: income - expenses, cashAfterSettlement, matchResult };
};

export const calculatePeriodSummary = (
  transactions: EconomyTransaction[],
  season: number,
  week: number,
): EconomyPeriodSummary => {
  const periodTransactions = transactions.filter(transaction => transaction.season === season && transaction.week === week);
  const income = periodTransactions
    .filter(transaction => transaction.type === 'income')
    .reduce((sum, transaction) => sum + transaction.amount, 0);
  const expenses = periodTransactions
    .filter(transaction => transaction.type === 'expense')
    .reduce((sum, transaction) => sum + transaction.amount, 0);

  return {
    season,
    week,
    income,
    expenses,
    net: income - expenses,
  };
};

export const calculateSeasonSummary = (transactions: EconomyTransaction[], season: number): EconomyPeriodSummary => {
  const seasonTransactions = transactions.filter(transaction => transaction.season === season);
  const income = seasonTransactions
    .filter(transaction => transaction.type === 'income')
    .reduce((sum, transaction) => sum + transaction.amount, 0);
  const expenses = seasonTransactions
    .filter(transaction => transaction.type === 'expense')
    .reduce((sum, transaction) => sum + transaction.amount, 0);
  const lastWeek = seasonTransactions.reduce((highestWeek, transaction) => Math.max(highestWeek, transaction.week), 0);

  return {
    season,
    week: lastWeek,
    income,
    expenses,
    net: income - expenses,
  };
};

export const resolveDisplayedWeekSummary = (
  transactions: EconomyTransaction[],
  season: number,
  week: number,
  lastWeekSummary: EconomyPeriodSummary | null,
): EconomyPeriodSummary => {
  const currentWeekSummary = calculatePeriodSummary(transactions, season, week);
  return currentWeekSummary.income > 0 || currentWeekSummary.expenses > 0
    ? currentWeekSummary
    : lastWeekSummary ?? currentWeekSummary;
};

export const calculateEconomyTimeline = (transactions: EconomyTransaction[]): EconomyTimelinePoint[] => {
  const summaryMap = transactions.reduce((map, transaction) => {
    const key = `${transaction.season}-${transaction.week}`;
    const summary = map.get(key) ?? {
      season: transaction.season,
      week: transaction.week,
      income: 0,
      expenses: 0,
      net: 0,
    };

    if (transaction.type === 'income') {
      summary.income += transaction.amount;
    } else {
      summary.expenses += transaction.amount;
    }

    summary.net = summary.income - summary.expenses;
    map.set(key, summary);
    return map;
  }, new Map<string, EconomyPeriodSummary>());

  return [...summaryMap.entries()]
    .sort(([, left], [, right]) => {
      if (left.season !== right.season) {
        return left.season - right.season;
      }

      return left.week - right.week;
    })
    .map(([key, summary]) => ({
      ...summary,
      key,
      label: `S${summary.season} • U${summary.week}`,
    }));
};

export const calculateBoardStatus = ({
  cash,
  debt,
  equity,
  wageBill,
  projectedIncome,
  weeklyCashflow,
}: BoardStatusInput): BoardStatus => {
  const warnings: string[] = [];
  const recommendations: string[] = [];
  const restrictions: string[] = [];

  const effectiveIncome = Math.max(projectedIncome, 1);
  const wageRatio = wageBill / effectiveIncome;
  const liquidityReserve = Math.max(150000, roundToNearest(wageBill * 0.75, 1000));
  const debtLoad = debt <= 0 ? 0 : debt / Math.max(250000, equity);

  let score = 0;

  if (cash < liquidityReserve) {
    score += cash < liquidityReserve * 0.55 ? 2 : 1;
    warnings.push(`Likviditetsreserven er for lav. Bestyrelsen ønsker mindst ${liquidityReserve.toLocaleString('da-DK')} kr i kassen.`);
    recommendations.push('Hold igen med store investeringer, indtil kassebeholdningen er genopbygget.');
  }

  if (wageRatio > 0.7) {
    score += wageRatio > 0.9 ? 2 : 1;
    warnings.push(`Lønandelen er høj (${(wageRatio * 100).toFixed(0)}% af de forventede indtægter).`);
    recommendations.push('Sænk lønudgifterne eller øg de faste indtægter gennem resultater og større stadionkapacitet.');
  }

  if (debtLoad > 0.7 || equity <= 0) {
    score += debtLoad > 1.1 || equity <= 0 ? 2 : 1;
    warnings.push(equity <= 0 ? 'Egenkapitalen er ikke længere sund nok til at absorbere gælden.' : 'Gældsbelastningen nærmer sig et kritisk niveau.');
    recommendations.push('Undgå at finansiere drift med nye lån, før egenkapitalen er styrket.');
  }

  if (weeklyCashflow < 0) {
    score += weeklyCashflow < -150000 ? 2 : 1;
    warnings.push(`Det gennemsnitlige ugentlige cashflow er negativt (${weeklyCashflow.toLocaleString('da-DK')} kr).`);
    recommendations.push('Skab et positivt cashflow via højere indtægter eller lavere udgifter.');
  }

  let level: BoardStatusLevel = 'Stabil';
  let summary = 'Bestyrelsen er tilfreds med klubbens økonomiske balance.';

  if (score >= 5) {
    level = 'Krise';
    summary = 'Bestyrelsen vurderer, at klubben er i økonomisk krise.';
    restrictions.push('Store investeringer frarådes kraftigt, indtil økonomien vender.');
    restrictions.push('Nye lån kræver tydelig plan for bedre cashflow.');
  } else if (score >= 3) {
    level = 'Kritisk';
    summary = 'Bestyrelsen ser alvorlige risici i økonomien.';
    restrictions.push('Bestyrelsen forventer hurtigt forbedret cashflow og lavere risikoniveau.');
  } else if (score >= 1) {
    level = 'Presset';
    summary = 'Bestyrelsen er presset af udviklingen, men klubben kan stadig genoprette balancen.';
    restrictions.push('Hold transfer- og anlægsinvesteringer på et moderat niveau.');
  }

  if (warnings.length === 0) {
    recommendations.push('Fortsæt med at balancere løn, gæld og anlægsinvesteringer.');
  }

  return { level, summary, warnings, recommendations, restrictions };
};

export const LOAN_EQUITY_LIMIT = 0.5;

/** Total debt is capped at half of net club value; borrowing alone cannot increase its own cap. */
export const calculateLoanOffer = ({ cash, debt, stadiumBookValue, squadValue }: LoanOfferInput) => {
  const equity = calculateEquity(cash, squadValue, stadiumBookValue, debt);
  const maxDebt = Math.max(0, Math.floor(equity * LOAN_EQUITY_LIMIT));
  // New loan proceeds first reduce a negative cash balance; that is refinancing, not new exposure.
  const exposure=debt+Math.max(0,-cash);
  const amount = exposure > maxDebt ? 0 : Math.max(0, maxDebt - debt);
  return { amount, maxDebt, available: amount > 0 };
};

export const trimTransactions = (transactions: EconomyTransaction[], limit = 180) =>
  transactions.length <= limit ? transactions : transactions.slice(transactions.length - limit);

export const getTransactionSequence = (transactions: EconomyTransaction[], savedSequence: unknown): number =>
  transactions.reduce((highest, transaction) => {
    const sequence = Number(transaction.id.match(/^txn-\d+-\d+-(\d+)-/)?.[1]);
    return Number.isSafeInteger(sequence) && sequence >= 0 ? Math.max(highest, sequence) : highest;
  }, typeof savedSequence === 'number' && Number.isSafeInteger(savedSequence) && savedSequence >= 0
    ? Math.max(savedSequence, transactions.length)
    : transactions.length);
