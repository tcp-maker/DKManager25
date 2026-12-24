import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInitialLeagueMembership, getLeagueSeasonSchedule, getSeasonFixtures, LEAGUES, type LeagueMatchRecord } from './leagues';
import { completeLeagueSeason } from './promotion';

// AP2.3: 60 reproducible league-career trajectories. Full game-state
// economics, transfers and bankruptcy are covered separately in AP2.4.
describe('AP2.3: 60 long-running league career trajectories', () => {
  it('completes 60 careers of 20 seasons with no lost or duplicated clubs', () => {
    const originalIds = Object.values(createInitialLeagueMembership()).flat().sort();
    let completed = 0;
    for (let run = 0; run < 60; run++) {
      let membership = createInitialLeagueMembership();
      let team = LEAGUES[run % LEAGUES.length].teams[Math.floor(run / LEAGUES.length) % 12];
      let records: LeagueMatchRecord[] = [];
      for (let season = 1; season <= 20; season++) {
        const fixtures = getSeasonFixtures(team, membership);
        assert.equal(fixtures.length, 22, `run ${run}, season ${season}`);
        const schedule = getLeagueSeasonSchedule(team, membership);
        assert.equal(schedule.length, 132);
        const seasonRecords: LeagueMatchRecord[] = schedule.map(f => {
          const userHome = f.homeTeamId === team.id;
          const userAway = f.awayTeamId === team.id;
          const userWins = (run + season) % 3 !== 0;
          return {
            fixtureId: f.id, season, week: f.week,
            homeTeamId: f.homeTeamId, homeTeamName: f.homeTeamName,
            awayTeamId: f.awayTeamId, awayTeamName: f.awayTeamName,
            homeGoals: userHome ? (userWins ? 2 : 0) : userAway ? (userWins ? 0 : 2) : 1,
            awayGoals: userAway ? (userWins ? 2 : 0) : userHome ? (userWins ? 0 : 2) : 0,
            isUserMatch: userHome || userAway,
          };
        });
        records = [...records, ...seasonRecords];
        const transition = completeLeagueSeason(team, membership, season, records);
        assert.ok(transition, `run ${run}, season ${season}`);
        assert.equal(transition.archive.season, season);
        assert.equal(transition.archive.matchesPlayed, 22);
        assert.equal(transition.matches.length, 132 * season);
        membership = transition.membership;
        team = transition.selectedClub;
        assert.deepEqual(Object.values(membership).map(ids => ids.length), [12, 12, 12, 12]);
        assert.deepEqual(Object.values(membership).flat().sort(), originalIds);
      }
      assert.equal(records.length, 20 * 132);
      completed++;
    }
    assert.equal(completed, 60);
  });
});
