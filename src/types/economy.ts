export type EconomyTransactionType = 'income' | 'expense';

export type EconomyTransactionCategory =
  | 'ticket_sales'
  | 'cup_ticket_sales'
  | 'cup_prize'
  | 'sponsor'
  | 'media_income'
  | 'player_sale'
  | 'player_purchase'
  | 'wages'
  | 'coach_wages'
  | 'academy'
  | 'stadium_upgrade'
  | 'facility_upgrade'
  | 'facility_maintenance'
  | 'operations'
  | 'loan'
  | 'interest'
  | 'loan_repayment';

export interface EconomyTransaction {
  id: string;
  season: number;
  week: number;
  type: EconomyTransactionType;
  category: EconomyTransactionCategory;
  amount: number;
  description: string;
}

export type BoardStatusLevel = 'Stabil' | 'Presset' | 'Kritisk' | 'Krise';

export interface BoardStatus {
  level: BoardStatusLevel;
  summary: string;
  warnings: string[];
  recommendations: string[];
  restrictions: string[];
}

export interface EconomyPeriodSummary {
  season: number;
  week: number;
  income: number;
  expenses: number;
  net: number;
}

export interface LoanBalance {
  id: string;
  principal: number;
  remaining: number;
}

export interface EconomyState {
  debt: number;
  loanBalances: LoanBalance[];
  preferredWeeklyRepayment: number | null;
  transactions: EconomyTransaction[];
  transactionSequence: number;
  stadiumBookValue: number;
  weeklyInterestRate: number;
  boardStatus: BoardStatus;
  consecutiveCrisisWeeks: number;
  isBankrupt: boolean;
  lastProcessedWeekKey: string | null;
  lastLoanWeekKey: string | null;
  lastWeekSummary: EconomyPeriodSummary | null;
}

export const ECONOMY_CATEGORY_LABELS: Record<EconomyTransactionCategory, string> = {
  ticket_sales: 'Billetsalg · liga',
  cup_ticket_sales: 'Billetsalg · pokal',
  cup_prize: 'Pokalpræmier',
  sponsor: 'Sponsor',
  media_income: 'Medie- og TV-indtægter',
  player_sale: 'Spillersalg',
  player_purchase: 'Spillerkøb',
  wages: 'Spillerlønninger',
  coach_wages: 'Trænerløn',
  academy: 'Ungdomsakademi',
  stadium_upgrade: 'Stadionudvidelse',
  facility_upgrade: 'Sportsfaciliteter',
  facility_maintenance: 'Vedligeholdelse af sportsfaciliteter',
  operations: 'Drift',
  loan: 'Lån',
  interest: 'Renter',
  loan_repayment: 'Afdrag',
};
