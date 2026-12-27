import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createNewClubGameState, loadGameState } from '../context/GameContext';
import { LEAGUES } from './leagues';
import { getWeekForecast } from '../lib/economyPreview';
import { calculateClubSolvency, calculateLoanOffer } from '../lib/economy';

// AP2.4: cross-division integrated financial invariants using real game states.
// These are scenario checks, not a claim that long-run sporting balance is calibrated.
describe('AP2.4: integrated financial balance across all clubs', () => {
  it('produces finite, internally reconciled forecasts for all 48 starting clubs', () => {
    for (const league of LEAGUES) for (const club of league.teams) {
      const state = createNewClubGameState(club);
      const forecast = getWeekForecast(state);
      for (const field of ['income', 'expenses', 'net', 'cashAfterSettlement', 'equity', 'interestCost', 'principalRepayment'] as const) {
        assert.ok(Number.isFinite(forecast[field]), `${club.name}: ${field}`);
      }
      assert.equal(forecast.net, forecast.income - forecast.expenses, club.name);
      assert.equal(forecast.cashAfterSettlement, state.budget + forecast.net, club.name);
      assert.equal(forecast.solvency.equity, forecast.equity, club.name);
      assert.equal(forecast.solvency.isBankrupt, false, club.name);
    }
  });

  it('treats a new loan as cash and liability, never as new equity', () => {
    for (const league of LEAGUES) {
      const state = createNewClubGameState(league.teams[0]);
      const offer = calculateLoanOffer({
        cash: state.budget, debt: state.economy.debt,
        squadValue: 0, stadiumBookValue: state.economy.stadiumBookValue,
      });
      const amount = Math.min(offer.amount, 100_000);
      const before = calculateClubSolvency(state.budget, 0, state.economy.stadiumBookValue, state.economy.debt);
      const after = calculateClubSolvency(state.budget + amount, 0, state.economy.stadiumBookValue, state.economy.debt + amount);
      assert.equal(after.equity, before.equity);
    }
  });

  it('reconciles distressed-club forecasts without modifying persisted game state', () => {
    for (const league of LEAGUES) {
      const initial = createNewClubGameState(league.teams[0]);
      const distressed = loadGameState({ ...initial, budget: -1_000_000 })!;
      const before = JSON.stringify(distressed);
      const forecast = getWeekForecast(distressed);
      assert.equal(forecast.cashAfterSettlement, distressed.budget + forecast.net);
      assert.equal(forecast.projectedSolvency.equity,
        forecast.cashAfterSettlement + forecast.squadValue + distressed.economy.stadiumBookValue -
          Math.max(0, distressed.economy.debt - forecast.principalRepayment));
      assert.equal(JSON.stringify(distressed), before);
    }
  });
});

