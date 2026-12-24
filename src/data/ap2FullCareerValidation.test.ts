import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { createNewClubGameState, GameProvider, getCurrentWeekMatch, getUpcomingCupFixture, loadGameState, useGame } from '../context/GameContext';
import { getSeasonFixtures, LEAGUES } from './leagues';
import { getTeamSquadRecord } from './players';
import { playRequiredCupMatch } from './cupTestHelper';
import { calculateClubSolvency, calculateSquadValue, calculateSquadWageBill } from '../lib/economy';

// Unlike the earlier league-only 60-run suite, this uses the actual GameProvider
// weekly settlement, cup, aging, economy and persistence for every round.
// This deliberately uses a large initial cash reserve to prevent premature
// bankruptcy; bankruptcy and borrowing require separate adverse scenarios.
const selectedRun = Number(process.env.AP2_CAREER_INDEX ?? '0');
assert.ok(Number.isInteger(selectedRun) && selectedRun >= 0 && selectedRun < 60, 'AP2_CAREER_INDEX must be 0..59');

it(`AP2 extended: full GameProvider career ${selectedRun + 1}/60 (440 weeks)`, { timeout: 600_000 }, () => {
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const storage = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => { storage.set(key, value); },
      removeItem: (key: string) => { storage.delete(key); },
    },
  });
  try {
    let actions!: ReturnType<typeof useGame>;
    const Capture = () => { actions = useGame(); return null; };
    const mount = (state: unknown) =>
      renderToString(createElement(GameProvider, { initialState: state, children: createElement(Capture) }));
    for (const run of [selectedRun]) {
      storage.clear();
      const league = LEAGUES[run % LEAGUES.length];
      const club = league.teams[Math.floor(run / LEAGUES.length) % league.teams.length];
      const baseline = createNewClubGameState(club);
      // Keep the initial squad below retirement age throughout the 20-season no-transfer scenario.
      // Older squads require replacement transfers, which this isolated test deliberately does not simulate.
      const players = Object.fromEntries(Object.entries(getTeamSquadRecord(club)).map(([id, p]) =>
        [id, { ...p, age: 19, salary: 1000 }]));
      const ids = Object.keys(players);
      let current = loadGameState({
        ...baseline, budget: 1_000_000_000,
        squad: { clubId: club.id, players }, startingLineup: ids.slice(0, 11),
      })!;
      mount(current);
      for (let season = 1; season <= 20; season++) {
        assert.ok(Object.keys(current.squad.players).length >= 11, `run ${run + 1}, season ${season}: starting squad retired below 11`);
        const fixtures = getSeasonFixtures(current.selectedClub, current.leagueMembership);
        assert.equal(fixtures.length, 22);
        for (const fixture of fixtures) {
          actions.recordMatchResult(fixture, (run + season + fixture.week) % 4, (run + fixture.week) % 3);
          playRequiredCupMatch(actions);
          const settlement = actions.handleNextWeek(`${season}-${fixture.week}`);
          const observed = loadGameState();
          assert.notEqual(settlement, null, `settlement blocked: run=${run + 1}/60 club=${club.id} season=${season} fixtureWeek=${fixture.week} actualSeason=${observed?.season} actualWeek=${observed?.week} bankrupt=${observed?.economy.isBankrupt} history=${observed?.seasonHistory.length} pending=${observed?.pendingMatch?.fixtureId ?? 'none'} leagueMatch=${observed ? Boolean(getCurrentWeekMatch(observed)) : 'unknown'} cupPending=${observed ? getUpcomingCupFixture(observed)?.id ?? 'none' : 'unknown'} lastSettled=${observed?.economy.lastProcessedWeekKey ?? 'none'}`);
          const settled = loadGameState()!;
          assert.ok(Number.isFinite(settled.budget));
          assert.ok(Number.isFinite(calculateSquadValue(settled.squad.players)));
          assert.ok(Number.isFinite(calculateSquadWageBill(settled.squad.players)));
          assert.equal(settled.economy.isBankrupt, false, `run ${run}, season ${season}, week ${fixture.week}`);
          const solvency = calculateClubSolvency(
            settled.budget, calculateSquadValue(settled.squad.players),
            settled.economy.stadiumBookValue, settled.economy.debt,
          );
          assert.equal(solvency.isBankrupt, false);
        }
        current = loadGameState()!;
        assert.equal(current.seasonHistory.length, season);
        assert.ok(Object.values(current.squad.players).every(p => p.age === 19 + season));
        // Recreate the provider from serialized storage to verify continuity.
        mount(current);
      }
      assert.equal(current.leagueMatches.length, 20 * 132);
      assert.equal(current.cupSeasons.length, 20);
      assert.equal(current.economy.lastProcessedWeekKey, '20-22');
    }
  } finally {
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});
