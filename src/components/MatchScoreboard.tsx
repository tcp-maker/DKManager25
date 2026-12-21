import React from 'react';
import { getTeamById } from '../data/leagues';
import TeamBadge from './TeamBadge';

export interface MatchSides {
  homeTeamId: string;
  homeTeamName: string;
  awayTeamId: string;
  awayTeamName: string;
}

interface MatchScoreboardProps {
  match: MatchSides;
  selectedTeamId: string;
  score?: { homeGoals: number; awayGoals: number };
  status: string;
  minute?: number;
  compact?: boolean;
}

const MatchScoreboard: React.FC<MatchScoreboardProps> = ({ match, selectedTeamId, score, status, minute, compact = false }) => {
  const side = (id: string, name: string, label: string) => (
    <div className="min-w-0 text-center">
      <p className="text-xs font-semibold text-slate-500">{label}</p>
      {!compact && (
        <div className="my-2 flex justify-center">
          <TeamBadge team={getTeamById(id) ?? { name, logo: '⚽' }} size="md" />
        </div>
      )}
      <p className="break-words text-sm font-bold text-slate-900 sm:text-base">{name}</p>
      {id === selectedTeamId && <p className="mt-1 text-xs font-semibold text-blue-700">Dit hold</p>}
    </div>
  );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:gap-4 sm:p-4">
      {side(match.homeTeamId, match.homeTeamName, 'Hjemmehold')}
      <div className="min-w-0 max-w-[105px] text-center sm:max-w-none">
        <p className="whitespace-nowrap text-2xl font-extrabold tabular-nums text-slate-900 sm:text-4xl">
          {score ? `${score.homeGoals} – ${score.awayGoals}` : '–'}
        </p>
        <p className="mt-1 text-xs font-semibold text-slate-600">{minute !== undefined ? `${minute}' · ` : ''}{status}</p>
      </div>
      {side(match.awayTeamId, match.awayTeamName, 'Udehold')}
    </div>
  );
};

export default MatchScoreboard;
