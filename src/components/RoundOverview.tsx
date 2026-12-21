import { buildLeagueStandings, getLeagueSeasonSchedule, type LeagueMatchRecord, type LeagueMembership } from '../data/leagues';
import type { Club } from '../types/clubs';

export const getRoundOverview = (club: Club, season: number, week: number, matches: LeagueMatchRecord[], membership?: LeagueMembership) => {
  const round = matches.filter(match => match.season === season && match.week === week);
  const completed = matches.filter(match => match.season === season && match.week <= week);
  const standings = buildLeagueStandings(club, season, completed, membership);
  const previous = buildLeagueStandings(club, season, completed.filter(match => match.week < week), membership);
  const position = standings.findIndex(team => team.teamId === club.id);
  const previousPosition = previous.findIndex(team => team.teamId === club.id);
  const playedBefore = previous.find(team => team.teamId === club.id)?.played ?? 0;
  const placementChange = playedBefore > 0 && position >= 0 && previousPosition >= 0 ? previousPosition - position : null;
  return { round, standings, position: position + 1, placementChange, selected: standings[position] };
};

export const RoundResultsList = ({ matches, selectedTeamId }: { matches: LeagueMatchRecord[]; selectedTeamId: string }) => (
  <div className="rounded-lg border border-slate-200 bg-white">
    <div className="grid grid-cols-[minmax(0,1fr)_4.25rem_minmax(0,1fr)] gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
      <span className="text-right">Hjemmehold</span><span className="text-center">Resultat</span><span>Udehold</span>
    </div>
    <ul className="divide-y divide-slate-100">
      {matches.map(match => (
        <li key={match.fixtureId} className={`grid grid-cols-[minmax(0,1fr)_4.25rem_minmax(0,1fr)] items-center gap-2 px-3 py-3 text-sm ${match.isUserMatch ? 'bg-blue-50 font-semibold' : ''}`}>
          <span className={`break-words text-right ${match.homeTeamId === selectedTeamId ? 'font-bold text-blue-800' : ''}`}>{match.homeTeamName}{match.homeTeamId === selectedTeamId && <span className="block text-xs">Dit hold</span>}</span>
          <span className="whitespace-nowrap text-center font-bold tabular-nums">{match.homeGoals} – {match.awayGoals}</span>
          <span className={`break-words ${match.awayTeamId === selectedTeamId ? 'font-bold text-blue-800' : ''}`}>{match.awayTeamName}{match.awayTeamId === selectedTeamId && <span className="block text-xs">Dit hold</span>}</span>
        </li>
      ))}
    </ul>
  </div>
);

const RoundOverview = ({ club, season, week, matches, membership }: { club: Club; season: number; week: number; matches: LeagueMatchRecord[]; membership?: LeagueMembership }) => {
  const { round, selected, position, placementChange } = getRoundOverview(club, season, week, matches, membership);
  if (!round.length || !selected) return null;
  const expectedMatches = getLeagueSeasonSchedule(club, membership).filter(fixture => fixture.week === week).length;
  const isComplete = round.length === expectedMatches;
  return (
    <section aria-labelledby="round-overview-heading" className="mt-5 space-y-3">
      <h4 id="round-overview-heading" className="text-lg font-bold text-slate-900">Runde {week} · resultater</h4>
      {!isComplete && <p className="text-sm text-slate-600">{round.length} af {expectedMatches} resultater registreret.</p>}
      <RoundResultsList matches={round} selectedTeamId={club.id} />
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
        <p className="text-sm font-semibold text-slate-700">{isComplete ? 'Ligastilling efter runde' : 'Foreløbig ligastilling · runde'} {week}</p>
        <div className="mt-2 grid grid-cols-3 gap-2 text-center">
          <div><p className="text-xl font-bold tabular-nums">{position}.</p><p className="text-xs text-slate-600">Placering</p></div>
          <div><p className="text-xl font-bold tabular-nums">{selected.points}</p><p className="text-xs text-slate-600">Point</p></div>
          <div><p className="text-xl font-bold tabular-nums">{selected.goalDifference > 0 ? '+' : ''}{selected.goalDifference}</p><p className="text-xs text-slate-600">Målforskel</p></div>
        </div>
        {isComplete && placementChange !== null && <p className="mt-2 text-center text-xs text-slate-600">
          {placementChange === 0 ? 'Uændret placering' : `${placementChange > 0 ? 'Op' : 'Ned'} ${Math.abs(placementChange)} ${Math.abs(placementChange) === 1 ? 'plads' : 'pladser'} siden sidste runde`}
        </p>}
      </div>
    </section>
  );
};

export default RoundOverview;
