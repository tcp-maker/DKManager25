import {
  LEAGUES, buildLeagueStandings, buildSeasonArchiveEntry, getLeagueSeasonSchedule,
  getTeamById, simulateScore,
  type LeagueFixture, type LeagueMatchRecord, type LeagueMembership, type SeasonArchiveEntry,
} from './leagues';
import type { Club } from '../types/clubs';

export const PROMOTION_PLACES = 2;

export const getMovementLabel = (from: string, to: string): string => {
  const oldIndex = LEAGUES.findIndex(league => league.name === from);
  const newIndex = LEAGUES.findIndex(league => league.name === to);
  if (oldIndex < 0 || newIndex < 0 || oldIndex === newIndex) return 'Bliver i divisionen';
  return newIndex < oldIndex ? 'Oprykning' : 'Nedrykning';
};

export const getTableZone = (leagueName: string, position: number, teamCount: number): 'up' | 'down' | null => {
  const index = LEAGUES.findIndex(league => league.name === leagueName);
  if (index < 0 || teamCount !== LEAGUES[index].teams.length) return null;
  if (index > 0 && position <= PROMOTION_PLACES) return 'up';
  if (index < LEAGUES.length - 1 && position > teamCount - PROMOTION_PLACES) return 'down';
  return null;
};

// A fixture-specific seed prevents other divisions being redrawn when the same save is reloaded.
const fixtureRng = (season: number, fixtureId: string): (() => number) => {
  let seed = 2166136261;
  for (const character of `${season}:${fixtureId}`) {
    seed = Math.imul(seed ^ character.charCodeAt(0), 16777619) >>> 0;
  }
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
};

const simulateFixture = (fixture: LeagueFixture, season: number): LeagueMatchRecord => ({
  fixtureId: fixture.id, season, week: fixture.week,
  homeTeamId: fixture.homeTeamId, homeTeamName: fixture.homeTeamName,
  awayTeamId: fixture.awayTeamId, awayTeamName: fixture.awayTeamName,
  ...simulateScore(
    getTeamById(fixture.homeTeamId)?.baseRating ?? 70,
    getTeamById(fixture.awayTeamId)?.baseRating ?? 70,
    fixtureRng(season, fixture.id),
  ),
  isUserMatch: false,
});

interface SeasonTransition {
  membership: LeagueMembership;
  selectedClub: Club;
  archive: SeasonArchiveEntry;
  matches: LeagueMatchRecord[];
  nextCupSeedIds: string[];
}

/** Finalize all four divisions simultaneously. Only the manager's league keeps match-by-match history. */
export const completeLeagueSeason = (
  selectedClub: Club | null,
  membership: LeagueMembership,
  season: number,
  matches: LeagueMatchRecord[],
): SeasonTransition | null => {
  if (!selectedClub) return null;
  const nextMembership: LeagueMembership = Object.fromEntries(LEAGUES.map(league => [league.name, []]));
  const completedUserLeague: LeagueMatchRecord[] = [];
  for (const [index, league] of LEAGUES.entries()) {
    const ids = membership[league.name];
    const isUserLeague = ids.includes(selectedClub.id);
    const representative = getTeamById(ids[0], membership);
    const schedule = getLeagueSeasonSchedule(representative, membership);
    if (schedule.length !== 132) return null;
    const existing = new Map(matches.filter(match => match.season === season).map(match => [match.fixtureId, match]));
    const records: LeagueMatchRecord[] = [];
    for (const fixture of schedule) {
      const isUserFixture = isUserLeague && (fixture.homeTeamId === selectedClub.id || fixture.awayTeamId === selectedClub.id);
      if (isUserLeague) {
        const match = existing.get(fixture.id);
        const valid = match && match.week === fixture.week && match.homeTeamId === fixture.homeTeamId
          && match.awayTeamId === fixture.awayTeamId && match.isUserMatch === isUserFixture;
        if (valid) { records.push(match); continue; }
        if (isUserFixture) return null;
      }
      records.push(simulateFixture(fixture, season));
    }
    if (isUserLeague) completedUserLeague.push(...records);
    const standings = buildLeagueStandings(representative, season, records, membership);
    if (standings.length !== ids.length || standings.some(team => team.played !== 22)) return null;
    // Calculate every movement from OLD standings, then assign simultaneously.
    for (const [position, standing] of standings.entries()) {
      const zone = getTableZone(league.name, position + 1, standings.length);
      const destination = zone === 'up' ? index - 1 : zone === 'down' ? index + 1 : index;
      nextMembership[LEAGUES[destination].name].push(standing.teamId);
    }
  }
  const nextCupSeedIds = [...nextMembership[LEAGUES[0].name], ...nextMembership[LEAGUES[1].name].slice(0,4)];
  // Preserve the canonical order of the 48 club IDs so new schedules are stable across reloads.
  const canonicalOrder = LEAGUES.flatMap(league => league.teams.map(team => team.id));
  for (const league of LEAGUES) {
    const ids = nextMembership[league.name];
    if (ids.length !== league.teams.length) return null;
    ids.sort((a, b) => canonicalOrder.indexOf(a) - canonicalOrder.indexOf(b));
  }
  if (new Set(Object.values(nextMembership).flat()).size !== canonicalOrder.length) return null;
  const nextClub = getTeamById(selectedClub.id, nextMembership);
  const archive = buildSeasonArchiveEntry(selectedClub, season, completedUserLeague, membership);
  if (!nextClub || !archive) return null;
  return {
    membership: nextMembership, selectedClub: nextClub, nextCupSeedIds,
    archive: { ...archive, nextLeagueName: nextClub.league },
    matches: [...matches.filter(match => match.season !== season), ...completedUserLeague],
  };
};
