import type { Player } from './player';

export const MAX_SQUAD_SIZE = 20;
export const MIN_MATCH_SQUAD_SIZE = 8;

export interface Squad {
  clubId: string;
  players: Player[];
}

export interface SquadState {
  clubId: Squad['clubId'];
  players: Record<string, Player>;
}
