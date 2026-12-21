import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import MatchScoreboard from '../components/MatchScoreboard';
import RoundOverview, { getRoundOverview } from '../components/RoundOverview';
import MatchView, { MatchDetailsPanel, summarizeUserMatch } from '../components/MatchView';
import { finishRoundMatch, GameProvider, loadGameState, MATCH_DURATION_MS, startRoundMatch, type GameState } from '../context/GameContext';
import { buildLeagueStandings, buildRoundMatchRecords, getLeagueSeasonSchedule, getSeasonFixtures, LEAGUES, simulateDetailedMatch, type LeagueMatchRecord } from './leagues';
import { getTeamSquadRecord } from './players';

const club = LEAGUES[0].teams[0];
const fixtures = getSeasonFixtures(club);
const home = fixtures.find(fixture => fixture.isHome)!;
const away = fixtures.find(fixture => !fixture.isHome)!;
const schedule = getLeagueSeasonSchedule(club);
const otherScores = () => ({ homeGoals: 1, awayGoals: 0 });
const teamPlayers = getTeamSquadRecord(club);
const stateForWeek = (week: number): GameState => loadGameState({
  selectedClub: club, squad: { clubId: club.id, players: teamPlayers },
  startingLineup: Object.keys(teamPlayers).slice(0, 11), week, budget: 100000000,
})!;
const renderView = (state: GameState) =>
  renderToStaticMarkup(createElement(GameProvider, { initialState: state, children: createElement(MatchView) }));
const played = (fixture: typeof home, homeGoals: number, awayGoals: number, season = 1): LeagueMatchRecord[] =>
  buildRoundMatchRecords(schedule, season, club.id, fixture.id, { homeGoals, awayGoals }, [], otherScores);

describe('consistent matchday presentation', () => {
  it('uses the home-and-away order even for an away win, with the correct manager-perspective result', () => {
    for (const [fixture, homeGoals, awayGoals] of [[home, 3, 1], [away, 1, 3]] as const) {
      const match = played(fixture, homeGoals, awayGoals).find(m => m.isUserMatch)!;
      const summary = summarizeUserMatch(match, club.id);
      assert.equal(summary.result, 'WIN');
      assert.equal(summary.userGoals, 3);
      assert.equal(summary.opponentGoals, 1);
      assert.equal(summary.record, match);
      const html = renderToStaticMarkup(createElement(MatchScoreboard, { match, selectedTeamId: club.id, score: match, status: 'Slut' }));
      assert.ok(html.indexOf('Hjemmehold') < html.indexOf(`${homeGoals} – ${awayGoals}`));
      assert.ok(html.indexOf(`${homeGoals} – ${awayGoals}`) < html.indexOf('Udehold'));
      assert.ok(html.indexOf(match.homeTeamName) < html.lastIndexOf(match.awayTeamName));
      assert.equal(html.match(/Dit hold/g)?.length, 1);
    }
    const loss = played(away, 3, 1).find(m => m.isUserMatch)!;
    assert.equal(summarizeUserMatch(loss, club.id).result, 'LOSS');
    assert.equal(summarizeUserMatch({...loss, homeGoals: 1}, club.id).result, 'DRAW');
  });

  it('labels the correct team for upcoming home and away fixtures without revealing results', () => {
    for (const fixture of [home, away]) {
      const html = renderView(stateForWeek(fixture.week));
      assert.match(html, /Hjemmehold/);
      assert.match(html, /Udehold/);
      const scoreboard = html.slice(html.indexOf('Hjemmehold'));
      assert.equal(scoreboard.indexOf(club.name) < scoreboard.indexOf(fixture.opponent), fixture.isHome);
      assert.doesNotMatch(html, /Ligastilling efter runde|Kamp Resultat/);
    }
  });

  it('keeps the original home/away statistics and labels in the detailed report', () => {
    const match = played(away, 1, 3).find(m => m.isUserMatch)!;
    const simulated = simulateDetailedMatch(50, 70, match.homeTeamName, match.awayTeamName);
    match.details = {...simulated.details, stats: {...simulated.details.stats, chancesHome: 4, chancesAway: 11, possessionHome: 35, possessionAway: 65}};
    const summary = summarizeUserMatch(match, club.id);
    assert.deepEqual(summary.details, match.details);
    const html = renderToStaticMarkup(createElement(MatchDetailsPanel, {
      details: summary.details, homeLabel: match.homeTeamName, awayLabel: match.awayTeamName, compact: true,
    }));
    assert.ok(html.includes('Hjemme: ' + match.homeTeamName));
    assert.ok(html.includes('Ude: ' + match.awayTeamName));
    assert.match(html, /Chancer: hjemme 4, ude 11/);
    assert.match(html, /Boldbesiddelse: hjemme 35%, ude 65%/);
  });

  it('does not disclose the precomputed round during live play, then shows all six saved results after reload', () => {
    const state = stateForWeek(home.week);
    const pending = startRoundMatch(state, home.id, Date.now());
    assert.ok(pending.pendingMatch);
    assert.equal(pending.pendingMatch!.records.length, 6);
    const live = renderView(pending);
    assert.match(live, /Kamp i gang/);
    assert.doesNotMatch(live, /Ligastilling efter runde|Runde \d+ · resultater|Gå til næste uge/);
    const finished = finishRoundMatch(pending, pending.pendingMatch!, pending.pendingMatch!.startedAt + MATCH_DURATION_MS);
    const html = renderView(JSON.parse(JSON.stringify(finished)));
    assert.match(html, /Kamp Resultat/);
    assert.match(html, /Ligastilling efter runde/);
    const roundHtml = html.slice(html.indexOf('round-overview-heading'), html.indexOf('Ligastilling efter runde'));
    assert.equal((roundHtml.match(/<li /g) ?? []).length, 6);
    for (const result of finished.leagueMatches) {
      assert.ok(roundHtml.includes(result.homeTeamName) && roundHtml.includes(result.awayTeamName));
      assert.ok(roundHtml.includes(`${result.homeGoals} – ${result.awayGoals}`));
    }
    assert.match(html, /Gå til næste uge/);
  });

  it('computes standings through each round, excluding future rounds and other seasons', () => {
    for (const league of LEAGUES) {
      const selected = league.teams[0];
      const scheduled = getLeagueSeasonSchedule(selected);
      let matches: LeagueMatchRecord[] = [];
      const own = getSeasonFixtures(selected);
      for (const fixture of own) matches.push(...buildRoundMatchRecords(scheduled, 1, selected.id, fixture.id, { homeGoals: 1, awayGoals: 0 }, matches, otherScores));
      matches.push(...buildRoundMatchRecords(scheduled, 2, selected.id, own[0].id, { homeGoals: 9, awayGoals: 0 }, matches, otherScores));
      for (let week = 1; week <= 22; week++) {
        const round = getRoundOverview(selected, 1, week, matches);
        assert.equal(round.round.length, 6);
        assert.ok(round.standings.every(team => team.played === week));
        const expected = buildLeagueStandings(selected, 1, matches.filter(m => m.week <= week));
        assert.deepEqual(round.standings, expected);
        assert.equal(round.selected?.teamId, selected.id);
        assert.equal(round.position, expected.findIndex(t => t.teamId === selected.id) + 1);
        assert.equal(round.placementChange === null, week === 1);
      }
    }
  });

  it('handles a legacy match without report or a partial round without inventing fixtures', () => {
    const match = played(away, 0, 2).find(m => m.isUserMatch)!;
    const html = renderToStaticMarkup(createElement(RoundOverview, { club, season: 1, week: away.week, matches: [match] }));
    assert.equal((html.match(/<li /g) ?? []).length, 1);
    assert.doesNotMatch(html, /Kampreferat/);
    const details = renderToStaticMarkup(createElement(MatchDetailsPanel, { homeLabel: match.homeTeamName, awayLabel: match.awayTeamName }));
    assert.match(details, /ikke et detaljeret referat/);
  });
});
