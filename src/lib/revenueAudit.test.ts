import assert from 'node:assert/strict';
import { it } from 'node:test';
import { auditWeeklyRevenue } from './revenueAudit';
import { createEconomyTransaction } from './economy';

it('reconciles all six recognized revenue categories in the same week', () => {
  const categories = ['ticket_sales', 'cup_ticket_sales', 'cup_prize', 'sponsor', 'media_income', 'player_sale'] as const;
  const entries = categories.map((category, index) =>
    createEconomyTransaction(index + 1, 2, 4, 'income', category, (index + 1) * 1000, category));
  entries.push(createEconomyTransaction(7, 2, 4, 'expense', 'operations', 4000, 'Drift'));
  const result = auditWeeklyRevenue(entries, 2, 4);
  assert.equal(result.totalIncome, 21000);
  assert.equal(result.classifiedIncome, 21000);
  assert.equal(result.unclassifiedIncome, 0);
  assert.equal(result.reconciled, true);
  assert.deepEqual(result.invalidIncomeEntries, []);
});

it('isolates other weeks and flags unexpected income categories without mutating transactions', () => {
  const entries = [
    createEconomyTransaction(1, 1, 1, 'income', 'sponsor', 1000, 'Sponsor'),
    createEconomyTransaction(2, 1, 1, 'income', 'loan', 2000, 'Lån'),
    createEconomyTransaction(3, 1, 2, 'income', 'media_income', 5000, 'Medier'),
  ];
  const before = JSON.stringify(entries);
  const result = auditWeeklyRevenue(entries, 1, 1);
  assert.equal(result.totalIncome, 3000);
  assert.equal(result.unclassifiedIncome, 2000);
  assert.equal(result.reconciled, false);
  assert.equal(JSON.stringify(entries), before);
});
