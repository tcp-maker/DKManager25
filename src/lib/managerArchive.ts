import type { GameState } from '../context/GameContext';
import { getCareerSummary, isCareerComplete } from './career';
import { calculateClubSolvency, calculateSquadValue } from './economy';

export interface ManagerArchiveEntry {
  id: string;
  clubId: string;
  clubName: string;
  completedAt: string;
  reason: 'completed' | 'bankruptcy';
  completedSeasons: number;
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  championships: number;
  cupTitles: number;
  promotions: number;
  cash: number;
  squadValue: number;
  clubValue: number;
  equity: number;
}

/** Compact career snapshots: never archive the full game state or player records. */
export const makeManagerArchiveEntry = (state: GameState, completedAt: string, id: string): ManagerArchiveEntry | null => {
  const club = state.selectedClub;
  if (!club || (!state.economy.isBankrupt && !isCareerComplete(state))) return null;
  const summary = getCareerSummary(state);
  const squadValue = calculateSquadValue(state.squad.players);
  const solvency = calculateClubSolvency(state.budget, squadValue, state.economy.stadiumBookValue, state.economy.debt);
  return {
    id, clubId: club.id, clubName: club.name, completedAt,
    reason: state.economy.isBankrupt ? 'bankruptcy' : 'completed',
    ...summary, cash: state.budget, squadValue,
    clubValue: solvency.clubValue, equity: solvency.equity,
  };
};

export const addManagerArchiveEntry = (entries: readonly ManagerArchiveEntry[], entry: ManagerArchiveEntry): ManagerArchiveEntry[] =>
  entries.some(existing => existing.id === entry.id) ? [...entries] : [...entries, entry];

export const normalizeManagerArchive = (value: unknown): ManagerArchiveEntry[] => {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: ManagerArchiveEntry[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Partial<ManagerArchiveEntry>;
    if (typeof entry.id !== 'string' || !entry.id || seen.has(entry.id)
      || typeof entry.clubId !== 'string' || typeof entry.clubName !== 'string'
      || typeof entry.completedAt !== 'string'
      || (entry.reason !== 'completed' && entry.reason !== 'bankruptcy')) continue;
    const numbers: (keyof ManagerArchiveEntry)[] = [
      'completedSeasons','matches','wins','draws','losses','championships',
      'cupTitles','promotions','cash','squadValue','clubValue','equity',
    ];
    if (!numbers.every(key => typeof entry[key] === 'number' && Number.isFinite(entry[key]))) continue;
    seen.add(entry.id);
    result.push(entry as ManagerArchiveEntry);
  }
  return result;
};
