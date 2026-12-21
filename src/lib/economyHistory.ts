import { ECONOMY_CATEGORY_LABELS, type EconomyArchiveWeek, type EconomyState, type EconomyTransaction, type EconomyTransactionCategory } from '../types/economy';

export const RECENT_TRANSACTION_LIMIT = 180;
const whole = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const periodKey = (season: number, week: number) => `${season}-${week}`;
const ordered = (a: EconomyArchiveWeek, b: EconomyArchiveWeek) => a.season - b.season || a.week - b.week;
const normalizeAmounts = (raw: unknown): EconomyArchiveWeek['income'] => {
  const sums: EconomyArchiveWeek['income'] = {};
  if (raw && typeof raw === 'object') for (const [category, amount] of Object.entries(raw)) {
    if (Object.prototype.hasOwnProperty.call(ECONOMY_CATEGORY_LABELS, category) && whole(amount)) sums[category as EconomyTransactionCategory] = amount;
  }
  return sums;
};

export const normalizeArchivedWeeks = (raw: unknown): EconomyArchiveWeek[] => {
  if (!Array.isArray(raw)) return [];
  const periods = new Map<string, EconomyArchiveWeek>();
  for (const entry of raw) {
    if (!entry || !whole(entry.season) || entry.season < 1 || !whole(entry.week) || entry.week < 1 || !whole(entry.count) || entry.count < 1) continue;
    const income = normalizeAmounts(entry.income), expenses = normalizeAmounts(entry.expenses);
    const categoryCount = Object.keys(income).length + Object.keys(expenses).length;
    if (!categoryCount || entry.count < categoryCount) continue;
    const key = periodKey(entry.season, entry.week);
    if (!periods.has(key)) periods.set(key, { season: entry.season, week: entry.week, count: entry.count, income, expenses });
  }
  return [...periods.values()].sort(ordered);
};

export const getArchivedTransactionCount = (weeks: EconomyArchiveWeek[]) => weeks.reduce((count, week) => count + week.count, 0);

/** Move overflow, rather than deleting it. Only the original detail is compacted; every krone is retained. */
export const compactEconomyJournal = (economy: Pick<EconomyState, 'transactions' | 'archivedWeeks'>) => {
  const { transactions, archivedWeeks } = economy;
  if (transactions.length <= RECENT_TRANSACTION_LIMIT) return { transactions, archivedWeeks };
  const overflow = transactions.length - RECENT_TRANSACTION_LIMIT;
  const periods = new Map(archivedWeeks.map(week => [periodKey(week.season, week.week), week]));
  const touched = new Set<string>();
  for (const transaction of transactions.slice(0, overflow)) {
    const key = periodKey(transaction.season, transaction.week);
    if (!touched.has(key)) {
      const existing = periods.get(key);
      periods.set(key, existing ? {...existing, income: {...existing.income}, expenses: {...existing.expenses}}
        : {season: transaction.season, week: transaction.week, count: 0, income: {}, expenses: {}});
      touched.add(key);
    }
    const week = periods.get(key)!;
    const amounts = transaction.type === 'income' ? week.income : week.expenses;
    amounts[transaction.category] = (amounts[transaction.category] ?? 0) + transaction.amount;
    week.count++;
  }
  return { transactions: transactions.slice(overflow), archivedWeeks: [...periods.values()].sort(ordered) };
};

/** Accounting-only rows: never display these as individual historical receipts. */
export const getAccountingEntries = (economy: Pick<EconomyState, 'transactions' | 'archivedWeeks'>, season?: number, week?: number): EconomyTransaction[] => {
  const matches = (entry: {season:number;week:number}) =>
    (season === undefined || entry.season === season) && (week === undefined || entry.week === week);
  const aggregates = economy.archivedWeeks.filter(matches).flatMap(period =>
    (['income', 'expense'] as const).flatMap(type =>
      Object.entries(type === 'income' ? period.income : period.expenses).map(([category, amount]) => ({
        id: `archive-${period.season}-${period.week}-${type}-${category}`,
        season: period.season, week: period.week, type,
        category: category as EconomyTransactionCategory, amount,
        description: 'Arkiveret ugesum',
      }))));
  return [...aggregates, ...economy.transactions.filter(matches)];
};

/** Previously discarded journal entries cannot be reconstructed. Keep a conservative warning. */
export const getIncompleteHistoryThroughSeason = (
  economy: Pick<EconomyState, 'transactions' | 'archivedWeeks' | 'transactionSequence'>,
  savedMarker: unknown, currentSeason: number, currentWeek: number,
): number => {
  const known = economy.transactions.length + getArchivedTransactionCount(economy.archivedWeeks);
  const marker = whole(savedMarker) ? Math.min(savedMarker,currentSeason) : 0;
  if (known < economy.transactionSequence || (known === 0 && (currentSeason > 1 || currentWeek > 1))) {
    // All old missing entries precede (or lie in) the earliest retained season.
    const first = Math.min(currentSeason, ...economy.transactions.map(t=>t.season), ...economy.archivedWeeks.map(w=>w.season));
    // Once migrated, do not move the warning forward as the detailed journal rolls over.
    return marker || first;
  }
  return marker;
};
