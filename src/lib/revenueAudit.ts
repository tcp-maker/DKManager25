import type { EconomyTransaction } from '../types/economy';
import { calculatePeriodSummary } from './economy';

/** Read-only reconciliation of league and cup revenue for one completed week.
 * This never changes balances or rewrites legacy transaction history.
 */
export const auditWeeklyRevenue = (transactions: EconomyTransaction[], season: number, week: number) => {
  const entries = transactions.filter(entry => entry.season === season && entry.week === week);
  const sum = (category: EconomyTransaction['category']) =>
    entries.filter(entry => entry.type === 'income' && entry.category === category)
      .reduce((total, entry) => total + entry.amount, 0);
  const ticketSales = sum('ticket_sales');
  const cupTicketSales = sum('cup_ticket_sales');
  const cupPrize = sum('cup_prize');
  const sponsor = sum('sponsor');
  const media = sum('media_income');
  const playerSales = sum('player_sale');
  const classifiedIncome = ticketSales + cupTicketSales + cupPrize + sponsor + media + playerSales;
  const totalIncome = calculatePeriodSummary(transactions, season, week).income;
  return {
    season, week, ticketSales, cupTicketSales, cupPrize, sponsor, media, playerSales,
    classifiedIncome, totalIncome,
    unclassifiedIncome: totalIncome - classifiedIncome,
    reconciled: classifiedIncome === totalIncome,
    invalidIncomeEntries: entries.filter(entry => entry.type === 'income'
      && (!Number.isFinite(entry.amount) || entry.amount < 0)).map(entry => entry.id),
  };
};
