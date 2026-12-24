import type { Player } from './player';

export const MAX_SQUAD_SIZE = 20;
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
export const hasPlayableMatchLineup = (players: ReadonlyArray<Pick<Player, 'position'>>): boolean => {
  if (players.length < MIN_MATCH_SQUAD_SIZE || players.length > 11) return false;
  return (['GK', 'DF', 'MF', 'FW'] as const).every(position =>
    players.some(player => player.position === position)
  );
};
