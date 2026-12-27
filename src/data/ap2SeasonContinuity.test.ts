import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createInitialLeagueMembership, getLeagueSeasonSchedule, getSeasonFixtures, LEAGUES, type LeagueMatchRecord } from './leagues';
import { completeLeagueSeason } from './promotion';

describe('AP2.2: 20-season league continuity stress', () => {
  it('preserves all 48 clubs, complete schedules and exactly one archive per season', () => {
    let membership = createInitialLeagueMembership();
    let team = LEAGUES[3].teams[0];
    const originalIds = Object.values(membership).flat().sort();
    const records: LeagueMatchRecord[] = [];
    for (let season = 1; season <= 20; season++) {
      const schedule = getLeagueSeasonSchedule(team, membership);
      assert.equal(schedule.length, 132, `season ${season} league schedule`);
      const fixtures = getSeasonFixtures(team, membership);
      assert.equal(fixtures.length, 22);
      assert.equal(fixtures.filter(f => f.isHome).length, 11);
      assert.equal(fixtures.filter(f => !f.isHome).length, 11);
      const played: LeagueMatchRecord[] = schedule.map(f => {
        const isUserMatch = f.homeTeamId === team.id || f.awayTeamId === team.id;
        const homeGoals = f.homeTeamId === team.id ? 2 : 1;
        const awayGoals = f.awayTeamId === team.id ? 2 : 0;
        return { fixtureId: f.id, season, week: f.week,
          homeTeamId: f.homeTeamId, homeTeamName: f.homeTeamName,
          awayTeamId: f.awayTeamId, awayTeamName: f.awayTeamName,
          homeGoals, awayGoals, isUserMatch };
      });
      records.push(...played);
      const transition = completeLeagueSeason(team, membership, season, records);
      assert.ok(transition, `season ${season} should complete`);
      assert.equal(transition.archive.season, season);
      assert.equal(transition.archive.matchesPlayed, 22);
      assert.equal(transition.matches.length, season * 132);
      assert.equal(transition.selectedClub.id, team.id);
      membership = transition.membership;
      team = transition.selectedClub;
      assert.deepEqual(Object.values(membership).map(ids => ids.length), [12, 12, 12, 12]);
      assert.deepEqual(Object.values(membership).flat().sort(), originalIds);
      for (const league of LEAGUES) {
        const ids = membership[league.name];
        assert.equal(new Set(ids).size, 12);
      }
    }
    assert.equal(records.length, 20 * 132);
  });
});

