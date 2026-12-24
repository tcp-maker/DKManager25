import type { Player } from '../types/player';
import { createPlayer, getDeterministicPlayerName, selectMatchSquad } from '../data/players';
import { agePlayerAtSeasonEnd, developPlayerWeek } from './playerDevelopment';
import { DEVELOPMENT_WEEKS } from './developmentRules';

/**
 * Rebuild a deterministic AI squad for the current career week.
 * AI clubs currently have no persistent squad state, so this is a projection
 * from the canonical roster rather than an independent mutable player registry.
 * Training uses the same weekly rules as the human club, at facility level 1.
 */
export const projectAiSquad = (roster: Player[], season: number, week: number): Player[] => {
  const completedSeasons = Math.max(0, Math.min(20, Math.trunc(season) - 1));
  const completedWeeks = Math.max(0, Math.min(DEVELOPMENT_WEEKS, Math.trunc(week) - 1));
  let squad = roster;
  const advance = (weeks: number, ageAtEnd: boolean) => {
    const starters = new Set(selectMatchSquad(squad).map(player => player.id));
    squad = squad.map(player => {
      let next = player;
      for (let index = 0; index < weeks; index++) {
        next = developPlayerWeek(next, 1, starters.has(player.id) ? 'starter' : 'reserve');
      }
      return ageAtEnd ? agePlayerAtSeasonEnd(next) : next;
    });
  };
  for (let year = 0; year < completedSeasons; year++) {
    advance(DEVELOPMENT_WEEKS, true);
    // Replace retired players with deterministic academy graduates in the same roles.
    // Replacement IDs are stable across reloads and cannot collide with original IDs.
    squad = squad.map(player => {
      if (player.age < 39) return player;
      const id = `${player.id}-ai-youth-${year + 2}`;
      return createPlayer({
        id,
        name: getDeterministicPlayerName(id),
        age: 18 + ((year + player.id.length) % 4),
        position: player.position,
        primaryRole: player.primaryRole,
        secondaryRoles: player.secondaryRoles,
        base: Math.max(35, Math.min(80, player.asi - 8)),
      });
    });
  }
  advance(completedWeeks, false);
  return squad;
};
