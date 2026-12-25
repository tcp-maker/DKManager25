import { getWeekForecast } from '../lib/economyPreview';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { GameProvider, createNewClubGameState, finishRoundMatch, getCurrentWeekMatch, loadGameState, MATCH_DURATION_MS, startRoundMatch, useGame } from '../context/GameContext';
import { buildLeagueStandings, createInitialLeagueMembership, getLeagueByTeamId, getLeagueSeasonSchedule, getSeasonFixtures, getTeamById, LEAGUES, normalizeLeagueMembership, type LeagueMatchRecord, type LeagueMembership } from './leagues';
import { completeLeagueSeason, getTableZone } from './promotion';
import { getTeamSquadRecord } from './players';
import { calculateStadiumBookValue, calculateWeeklyOperationsCost, calculateWeeklySponsorIncome } from '../lib/economy';
import LeagueTableCard from '../components/LeagueTableCard';
import LeagueTablesView from '../components/LeagueTablesView';
import MatchView from '../components/MatchView';
import type { Club } from '../types/clubs';

const validLineup = (players: ReturnType<typeof getTeamSquadRecord>) => {
  const ids = Object.keys(players);
  const anchors = (['GK', 'DF', 'MF', 'FW'] as const).map(position => ids.find(id => players[id].position === position)!);
  assert.ok(anchors.every(Boolean), 'Promotion fixture requires all four tactical lines');
  return [...new Set([...anchors, ...ids])].slice(0, 11);
};
const initial = createInitialLeagueMembership();
const club = LEAGUES[3].teams[0];
const allIds = Object.values(initial).flat().sort();
const seasonRecords = (team: Club, membership: LeagueMembership, season: number, userResult: 'win' | 'loss'): LeagueMatchRecord[] =>
  getLeagueSeasonSchedule(team, membership).map(fixture => {
    const isHome = fixture.homeTeamId === team.id;
    const isAway = fixture.awayTeamId === team.id;
    const isUserMatch = isHome || isAway;
    const homeWins = (isHome && userResult === 'win') || (isAway && userResult === 'loss');
    return {
      fixtureId: fixture.id, season, week: fixture.week, homeTeamId: fixture.homeTeamId, homeTeamName: fixture.homeTeamName,
      awayTeamId: fixture.awayTeamId, awayTeamName: fixture.awayTeamName, isUserMatch,
      homeGoals: isUserMatch ? (homeWins ? 3 : 0) : 1, awayGoals: isUserMatch ? (homeWins ? 0 : 3) : 1,
    };
  });

const assertMembership = (membership: LeagueMembership) => {
  assert.deepEqual(Object.values(membership).map(ids => ids.length), [12, 12, 12, 12]);
  assert.deepEqual(Object.values(membership).flat().sort(), allIds);
  for (const league of LEAGUES) {
    for (const id of membership[league.name]) {
      const team = getTeamById(id, membership)!;
      assert.equal(team.league, league.name);
      const fixtures = getSeasonFixtures(team, membership);
      assert.equal(fixtures.length, 22);
      assert.equal(fixtures.filter(fixture => fixture.isHome).length, 11);
      assert.equal(fixtures.filter(fixture => !fixture.isHome).length, 11);
      assert.equal(new Set(fixtures.map(fixture => fixture.opponentId)).size, 11);
      assert.ok(fixtures.every(fixture => membership[league.name].includes(fixture.opponentId)));
    }
  }
};

describe('promotion and relegation across all four divisions', () => {
  it('keeps 48 unique clubs and 22 fixtures per team through three promotions, top boundary, three relegations and bottom boundary', () => {
    let membership = initial;
    let team = club;
    let records: LeagueMatchRecord[] = [];
    const expected = ['2. division', '1. division', 'Superliga', 'Superliga', '1. division', '2. division', '3. division', '3. division'];
    for (const [index, destination] of expected.entries()) {
      const season = index + 1;
      records = [...records, ...seasonRecords(team, membership, season, index < 4 ? 'win' : 'loss')];
      const result = completeLeagueSeason(team, membership, season, records)!;
      assert.ok(result);
      assert.equal(result.archive.finalPosition, index < 4 ? 1 : 12);
      assert.equal(result.archive.leagueName, team.league);
      assert.equal(result.archive.nextLeagueName, destination);
      assert.equal(result.archive.matchesPlayed, 22);
      assert.equal(result.selectedClub.id, club.id);
      assert.equal(result.selectedClub.league, destination);
      assert.equal(result.matches.length, season * 132);
      assertMembership(result.membership);
      for (let i = 0; i < LEAGUES.length; i++) {
        const name = LEAGUES[i].name;
        const previous = membership[name];
        const current = result.membership[name];
        assert.equal(previous.filter(id => !current.includes(id)).length, i === 0 || i === 3 ? 2 : 4);
        for (const id of previous) {
          const newIndex = LEAGUES.findIndex(league => result.membership[league.name].includes(id));
          assert.ok(Math.abs(newIndex - i) <= 1);
        }
      }
      membership = result.membership;
      team = result.selectedClub;
    }
  });

  it('is deterministic on replay and refuses an unfinished user season', () => {
    const records = seasonRecords(club, initial, 1, 'win');
    assert.deepEqual(completeLeagueSeason(club, initial, 1, records), completeLeagueSeason(club, initial, 1, records));
    assert.equal(completeLeagueSeason(club, initial, 1, records.filter(record => !record.isUserMatch || record.week !== 22)), null);
    const partialLegacy = records.filter(record => record.isUserMatch);
    const completed = completeLeagueSeason(club, initial, 1, partialLegacy)!;
    assert.equal(completed.matches.length, 132);
    assert.equal(completed.archive.finalPosition, 1);
  });

  it('migrates existing saves without changing a current schedule or retroactively promoting historical clubs', () => {
    const legacy = createNewClubGameState(club);
    const { leagueMembership: _unused, ...oldSave } = legacy;
    const state = loadGameState({ ...oldSave, season: 3, week: 7 })!;
    assert.deepEqual(state.leagueMembership, initial);
    assert.equal(state.selectedClub?.league, '3. division');
    assert.deepEqual(getSeasonFixtures(state.selectedClub, state.leagueMembership), getSeasonFixtures(club));
    const broken = structuredClone(initial);
    broken['3. division'][0] = broken.Superliga[0];
    assert.deepEqual(normalizeLeagueMembership(broken), initial);
  });

  it('adapts the sponsor and operating profile but never revalues stadium assets due to division movement', () => {
    const transition = completeLeagueSeason(club, initial, 1, seasonRecords(club, initial, 1, 'win'))!;
    const promoted = transition.selectedClub;
    assert.equal(calculateStadiumBookValue(club, 5500), calculateStadiumBookValue(promoted, 5500));
    assert.ok(calculateWeeklyOperationsCost(promoted, 1200, 3000) > calculateWeeklyOperationsCost(club, 1200, 3000));
    assert.notEqual(calculateWeeklySponsorIncome(promoted, 1200, 50, 3000, 'win'), calculateWeeklySponsorIncome(club, 1200, 50, 3000, 'win'));
    // AP3-U2 intentionally rebalances lower-division sponsorship and media income;
    // promotion must change the profile, but need not increase every component.
  });

  it('marks only eligible table slots and renders the new division in the fixture and standings UI', () => {
    assert.equal(getTableZone('Superliga', 1, 12), null);
    assert.equal(getTableZone('Superliga', 11, 12), 'down');
    assert.equal(getTableZone('3. division', 2, 12), 'up');
    assert.equal(getTableZone('3. division', 12, 12), null);
    assert.equal(getTableZone('2. division', 3, 12), null);
    const transition = completeLeagueSeason(club, initial, 1, seasonRecords(club, initial, 1, 'win'))!;
    const initialState = {
      ...createNewClubGameState(club),
      selectedClub: transition.selectedClub, season: 2, leagueMembership: transition.membership,
      seasonHistory: [transition.archive], leagueMatches: transition.matches,
    };
    const standings = buildLeagueStandings(transition.selectedClub, 2, transition.matches, transition.membership);
    const render = (child: React.ReactElement) => renderToString(createElement(GameProvider, { initialState, children: child })).replace(/<!--.*?-->/g, '');
    assert.match(render(createElement(LeagueTableCard, { leagueName: '2. division', season: 2, selectedTeamId: club.id, standings })), /Oprykningsplads.*Nedrykningsplads/);
    assert.match(render(createElement(LeagueTablesView, {currentStandings: standings})), /Oprykning til 2\. division/);
    assert.match(render(createElement(MatchView)), /2\. division • Sæson 2/);
  });

  it('runs the actual week settlement only once, preserves club assets and the coach, and reloads a match in the new league', () => {
    const players = getTeamSquadRecord(club);
    const baseline = createNewClubGameState(club);
    const state = {
      ...baseline, week: 22, budget: 100000000, coachLevel: 3,
      squad: { clubId: club.id, players }, startingLineup: validLineup(players),
      leagueMatches: seasonRecords(club, initial, 1, 'win'),
    };
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    let saved: string | null = null;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true, value: { getItem: () => saved, setItem: (_key: string, value: string) => { saved = value; }, removeItem: () => { saved = null; } },
    });
    try {
      let actions!: ReturnType<typeof useGame>;
      const Capture = () => { actions = useGame(); return null; };
      renderToString(createElement(GameProvider, { initialState: state, children: createElement(Capture) }));
      assert.notEqual(actions.handleNextWeek('1-22'), null);
      assert.equal(actions.handleNextWeek('1-22'), null);
      const promoted = loadGameState()!;
      assert.equal(promoted.selectedClub?.league, '2. division');
      assert.equal(promoted.season, 2);
      assert.equal(promoted.week, 1);
      assert.equal(promoted.coachLevel, 3);
      const before = loadGameState(state)!;
      assert.deepEqual(Object.keys(promoted.squad.players).sort(), Object.keys(before.squad.players).sort());
      assert.deepEqual(Object.keys(promoted.transferMarket).sort(), Object.keys(before.transferMarket).sort());
      for (const [id, player] of Object.entries(before.squad.players)) {
        assert.equal(promoted.squad.players[id].age, player.age + 1);
        assert.equal(promoted.squad.players[id].salary, player.salary);
        assert.deepEqual(promoted.squad.players[id].skills, player.skills);
      }
      for (const [id, player] of Object.entries(before.transferMarket)) assert.equal(promoted.transferMarket[id].age, player.age + 1);
      assert.equal(promoted.economy.stadiumBookValue, baseline.economy.stadiumBookValue);
      assert.equal(promoted.economy.transactions.filter(t => t.category === 'coach_wages').length, 1);
      assert.equal(promoted.economy.transactions.find(t=>t.category==='media_income')?.amount,80000);
      assert.equal(getWeekForecast(before).mediaIncome,80000);
      assert.equal(getWeekForecast(promoted).mediaIncome,60000);
      assert.equal(promoted.budget,getWeekForecast(before).cashAfterSettlement);
      assert.equal(promoted.seasonHistory[0].leagueName, '3. division');
      assert.equal(promoted.seasonHistory[0].nextLeagueName, '2. division');
      assert.equal(getLeagueByTeamId(club.id, promoted.leagueMembership)?.name, '2. division');
      const fixture = getSeasonFixtures(promoted.selectedClub, promoted.leagueMembership)[0];
      const pending = startRoundMatch(promoted, fixture.id, 1000);
      assert.ok(pending.pendingMatch);
      const reloaded = loadGameState(JSON.parse(JSON.stringify(pending)))!;
      assert.ok(reloaded.pendingMatch);
      const finished = finishRoundMatch(reloaded, reloaded.pendingMatch!, 1000 + MATCH_DURATION_MS);
      assert.ok(getCurrentWeekMatch(finished));
      assert.equal(finished.leagueMatches.filter(match => match.season === 2).length, 6);
      assert.deepEqual(finished.seasonHistory, promoted.seasonHistory);
      actions.restartCurrentClub();
      const restarted = loadGameState()!;
      assert.equal(restarted.selectedClub?.league, '3. division');
      assert.deepEqual(restarted.leagueMembership, initial);
    } finally {
      if (original) Object.defineProperty(globalThis, 'localStorage', original);
      else Reflect.deleteProperty(globalThis, 'localStorage');
    }
  });
});
