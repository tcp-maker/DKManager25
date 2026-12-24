import { canChangeTactics, getActiveMatchPlayers, getCurrentWeekMatch, getUpcomingCupFixture, type GameState } from '../context/GameContext';
import { isCareerComplete } from './career';
import { MIN_MATCH_SQUAD_SIZE, hasPlayableMatchLineup } from '../types/squads';

export type MatchDayStage = 'unavailable' | 'recruit' | 'lineup' | 'ready' | 'live' | 'penalties' | 'cup-recruit' | 'cup-lineup' | 'cup-ready' | 'settlement';

/** Read-only navigation guidance. The game engine remains the authority for
 * starting matches, penalties and week settlement. Never expose a pending score. */
export function getMatchDayStage(state: GameState): MatchDayStage {
  if (!state.selectedClub || state.economy.isBankrupt || isCareerComplete(state) ||
      state.economy.lastProcessedWeekKey === `${state.season}-${state.week}`) return 'unavailable';
  if (state.pendingMatch) return state.pendingMatch.shootout ? 'penalties' : 'live';
  const playedLeague = Boolean(getCurrentWeekMatch(state));
  const cup = playedLeague && Boolean(getUpcomingCupFixture(state));
  if (playedLeague && !cup) return 'settlement';
  if (!canChangeTactics(state)) return 'unavailable';
  if (Object.keys(state.squad.players).length < MIN_MATCH_SQUAD_SIZE) return cup ? 'cup-recruit' : 'recruit';
  if (!hasPlayableMatchLineup(getActiveMatchPlayers(state))) return cup ? 'cup-lineup' : 'lineup';
  return cup ? 'cup-ready' : 'ready';
}

export const MATCH_DAY_STATUS: Record<Exclude<MatchDayStage,'unavailable'>, {label:string; action:string; view:'matches'|'transfers'}> = {
  recruit: {label:'Truppen mangler spillere til ligakampen', action:'Åbn transfermarkedet', view:'transfers'},
  lineup: {label:'Vælg formation og startopstilling', action:'Gå til kampforberedelse', view:'matches'},
  ready: {label:'Holdet er klar til ligakamp', action:'Gå til kampforberedelse', view:'matches'},
  live: {label:'Kampen er i gang', action:'Se livekampen', view:'matches'},
  penalties: {label:'Straffespark afventer dine valg', action:'Spil straffespark', view:'matches'},
  'cup-recruit': {label:'Truppen mangler spillere til pokalkampen', action:'Åbn transfermarkedet', view:'transfers'},
  'cup-lineup': {label:'Ligakampen er spillet · vælg opstilling til pokalkampen', action:'Forbered pokalkampen', view:'matches'},
  'cup-ready': {label:'Ligakampen er spillet · pokalkampen afventer', action:'Forbered pokalkampen', view:'matches'},
  settlement: {label:'Ugens kampe er spillet · ugeafregning afventer', action:'Se resultat og ugeafregning', view:'matches'},
};
