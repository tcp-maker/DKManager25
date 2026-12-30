import type { Player } from './player';

export const MAX_SQUAD_SIZE = 22;
export const MIN_MATCH_SQUAD_SIZE = 4;

export interface Squad {
  clubId: string;
  players: Player[];
}

export interface SquadState {
  clubId: Squad['clubId'];
  players: Record<string, Player>;
}

/** A playable reduced lineup requires one player in every tactical line. */
export const hasPlayableMatchLineup = (players: ReadonlyArray<Pick<Player, 'position'>>): boolean =>
  players.length >= MIN_MATCH_SQUAD_SIZE && players.length <= 11 &&
  (['GK', 'DF', 'MF', 'FW'] as const).every(position =>
    players.some(player => player.position === position));

/** Kickoff coverage follows occupied formation slots, not players' nominal positions. */
export const hasPlayableFormationLineup = (
  slots: ReadonlyArray<{position: Player['position']}>,
  lineup: ReadonlyArray<Player | undefined>,
): boolean => {
  const occupied = lineup.filter((player): player is Player => Boolean(player));
  return slots.length === lineup.length &&
    occupied.length >= MIN_MATCH_SQUAD_SIZE && occupied.length <= 11 &&
    new Set(occupied.map(player => player.id)).size === occupied.length &&
    (['GK', 'DF', 'MF', 'FW'] as const).every(position =>
      slots.some((slot, index) => slot.position === position && Boolean(lineup[index])));
};
