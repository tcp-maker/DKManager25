import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createNewClubGameState } from '../context/GameContext';
import { LEAGUES } from './leagues';
import { developPlayerWeek, agePlayerAtSeasonEnd } from '../lib/playerDevelopment';
import { calculateClubSolvency, calculateSquadValue, calculateSquadWageBill } from '../lib/economy';
import { getWeekForecast } from '../lib/economyPreview';

// Complements career.test.ts (real GameProvider, 440 settled weeks).
// These 60 long-run trajectories exercise actual player-development and
// financial calculation functions, but do NOT simulate transfers or the
// complete GameProvider settlement engine 60 times.
it('AP2.3/AP2.4: 60 twenty-season player and finance trajectories remain coherent', () => {
  let totalWeeks = 0;
  for (let run = 0; run < 60; run++) {
    const league = LEAGUES[run % LEAGUES.length];
    const club = league.teams[Math.floor(run / LEAGUES.length) % league.teams.length];
    const state = createNewClubGameState(club);
    const initialForecast = getWeekForecast(state);
    assert.ok(Number.isFinite(initialForecast.net));
    let cash = state.budget;
    let debt = state.economy.debt;
    const stadium = state.economy.stadiumBookValue;
    let players = Object.values(state.squad.players);
    const initialAges = players.map(player => player.age);
    for (let season = 1; season <= 20; season++) {
      for (let week = 1; week <= 22; week++) {
        players = players.map((player, index) =>
          developPlayerWeek(player, 1 + run % 5, index < 11 ? 'starter' : 'reserve'));
        const value = calculateSquadValue(players);
        const wages = calculateSquadWageBill(players);
        assert.ok(Number.isFinite(value) && value >= 0);
        assert.ok(Number.isFinite(wages) && wages >= 0);
        // Keep a transparent, deterministic weekly cash trajectory; the
        // baseline forecast is a reference, not a GameContext settlement.
        cash += initialForecast.net - (wages - calculateSquadWageBill(state.squad.players));
        const solvency = calculateClubSolvency(cash, value, stadium, debt);
        assert.equal(solvency.equity, cash + value + stadium - debt);
        assert.equal(solvency.isBankrupt, solvency.equity < 0 && solvency.equity <= solvency.bankruptcyThreshold);
        assert.ok(Number.isFinite(solvency.equity));
        totalWeeks++;
      }
      players = players.map(agePlayerAtSeasonEnd);
      assert.ok(players.every((player, i) => player.age === initialAges[i] + season));
      assert.ok(players.every(player => player.asi >= 1 && player.asi <= 100));
    }
  }
  assert.equal(totalWeeks, 60 * 20 * 22);
});
