import type { Player, PlayerPosition, PlayerRole } from '../types/player';
import { createPlayer, getDeterministicPlayerName, selectMatchSquad } from '../data/players';
import { agePlayerAtSeasonEnd, developPlayerWeek } from './playerDevelopment';
import { DEVELOPMENT_WEEKS } from './developmentRules';
import { RETIREMENT_AGE } from './academyRules';

export const AI_MIN_SQUAD_SIZE = 14;
const positions = ['GK', 'DF', 'MF', 'FW'] as const;
const targets: Record<PlayerPosition, number> = { GK: 1, DF: 4, MF: 4, FW: 2 };
const roles: Record<PlayerPosition, PlayerRole> = { GK: 'goalkeeper', DF: 'center-back', MF: 'central-midfielder', FW: 'striker' };
export const hasAiNaturalXI = (players: readonly Player[]) =>
  positions.every(position => players.filter(p => p.position === position).length >= targets[position]);

/**
 * Deterministic projection, not a second mutable player registry. Starts with
 * genuinely available canonical players; AI-only replacement identities have
 * a club-scoped namespace and cannot reuse current human/market/roster IDs.
 * Fill natural XI gaps first, then only enough depth to reach the AI minimum.
 */
export const projectAiSquad = (
  roster: Player[], season: number, week: number,
  clubId: string, clubRating: number, unavailableIds: ReadonlySet<string>,
): Player[] => {
  const completedSeasons = Math.max(0, Math.min(20, Math.trunc(season) - 1));
  const completedWeeks = Math.max(0, Math.min(DEVELOPMENT_WEEKS, Math.trunc(week) - 1));
  const used = new Set(unavailableIds);
  let squad = roster.filter(p => {
    if (used.has(p.id)) return false;
    used.add(p.id);
    return true;
  });
  const replenish = (position: PlayerPosition, origin: string, year: number, template?: Player): Player => {
    const prefix = 'ap3-ai:' + encodeURIComponent(clubId) + ':' + position + ':' + encodeURIComponent(origin) + ':' + year;
    let id = prefix;
    for (let suffix = 1; used.has(id); suffix++) id = prefix + ':' + suffix;
    used.add(id);
    return createPlayer({
      id, name: getDeterministicPlayerName(id),
      age: 18 + ((year + id.length) % 4), position,
      primaryRole: template?.primaryRole ?? roles[position],
      secondaryRoles: template?.secondaryRoles ?? [],
      base: Math.max(35, Math.min(80, (template?.asi ?? clubRating) - 8)),
    });
  };
  const ensureDepth = (year: number) => {
    for (const position of positions) {
      const missing = targets[position] - squad.filter(p => p.position === position).length;
      for (let i = 0; i < missing; i++) squad.push(replenish(position, 'gap-' + i, year));
    }
    for (let i = 0; squad.length < AI_MIN_SQUAD_SIZE; i++) {
      const position = [...positions].sort((a,b) =>
        (squad.filter(p=>p.position===a).length - targets[a]) -
        (squad.filter(p=>p.position===b).length - targets[b]) || positions.indexOf(a) - positions.indexOf(b))[0];
      squad.push(replenish(position, 'depth-' + i, year));
    }
  };
  ensureDepth(1);
  const advance = (weeks: number, ageAtEnd: boolean) => {
    const starters = new Set(selectMatchSquad(squad).map(p => p.id));
    squad = squad.map(player => {
      let next = player;
      for (let i = 0; i < weeks; i++) next = developPlayerWeek(next, 1, starters.has(player.id) ? 'starter' : 'reserve');
      return ageAtEnd ? agePlayerAtSeasonEnd(next) : next;
    });
  };
  for (let year = 0; year < completedSeasons; year++) {
    advance(DEVELOPMENT_WEEKS, true);
    squad = squad.map(player => player.age < RETIREMENT_AGE ? player :
      replenish(player.position, player.id, year + 2, player));
    ensureDepth(year + 2);
  }
  advance(completedWeeks, false);
  return squad;
};
