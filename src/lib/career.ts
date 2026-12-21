import type { GameState } from '../context/GameContext';
import { getCupChampion } from '../data/cup';
import { getMovementLabel } from '../data/promotion';

export const MAX_CAREER_SEASONS = 20;
export const MATCHES_PER_SEASON = 22;

/** Completion follows the final week's settlement, not merely the last final whistle.
 * Older saves beyond the new limit remain readable, but the career cannot advance. */
export const isCareerComplete = (state: GameState): boolean =>
  Boolean(state.selectedClub && (state.season > MAX_CAREER_SEASONS ||
    (state.season === MAX_CAREER_SEASONS && state.week === MATCHES_PER_SEASON &&
      state.economy.lastProcessedWeekKey === `${MAX_CAREER_SEASONS}-${MATCHES_PER_SEASON}`)));

export const isGameOver = (state: GameState): boolean =>
  state.economy.isBankrupt || isCareerComplete(state);

/** Count only recorded results, never infer missing wins or trophies in legacy saves. */
export const getCareerSummary = (state: GameState) => {
  const id = state.selectedClub?.id;
  const seen = new Set<string>();
  let wins = 0, draws = 0, losses = 0;
  if (id) for (const match of state.leagueMatches) {
    if (!match.isUserMatch || (match.homeTeamId !== id && match.awayTeamId !== id)) continue;
    const key = `${match.season}:${match.fixtureId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const difference = (match.homeGoals - match.awayGoals) * (match.homeTeamId === id ? 1 : -1);
    if (difference > 0) wins++; else if (difference < 0) losses++; else draws++;
  }
  const finishedSeasons = state.seasonHistory.filter(entry => entry.teamId === id && entry.matchesPlayed === MATCHES_PER_SEASON);
  return {
    completedSeasons: state.season > MAX_CAREER_SEASONS ? state.season - 1
      : isCareerComplete(state) ? MAX_CAREER_SEASONS : Math.max(0, state.season - 1),
    matches: seen.size, wins, draws, losses,
    cupTitles: id ? state.cupSeasons.filter(cup=>getCupChampion(cup)===id).length : 0,
    championships: finishedSeasons.filter(entry => entry.leagueName === 'Superliga' && entry.finalPosition === 1).length,
    promotions: finishedSeasons.filter(entry => entry.nextLeagueName && getMovementLabel(entry.leagueName, entry.nextLeagueName) === 'Oprykning').length,
  };
};
