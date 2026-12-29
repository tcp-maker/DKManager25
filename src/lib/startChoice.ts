import { PLAYER_REGISTRY, TRANSFER_MARKET_PLAYERS, SKILL_KEYS } from '../data/players';
import { calculateSquadValue, estimateWeeklySalary } from './economy';
import type { GameState } from '../context/GameContext';
import type { Player, PlayerPosition, PlayerRole, PlayerSkills } from '../types/player';
import variedMarket from '../data/startMarketC2.json';
import rosterIds from '../data/startRosterIds.json';

export type StartMode = 'A' | 'B';
export const START_ROSTER_SIZE: Readonly<Record<string, number>> = {
  Superliga: 18, '1. division': 17, '2. division': 16, '3. division': 15,
};
const allocations: Readonly<Record<string, readonly string[]>> = rosterIds;
// Compact frozen gameplay tuples, in the canonical SKILL_KEYS order.
type MarketRow = [id:string, age:number, position:PlayerPosition, role:PlayerRole, secondary:PlayerRole[], asi:number, value:number, salary:number, skills:number[]];
const marketRows = variedMarket as unknown as MarketRow[];
const sharedIds = new Set(TRANSFER_MARKET_PLAYERS.filter(player => PLAYER_REGISTRY.playersById[player.id].source === 'synthetic').map(player => player.id));
const sourceIds = new Set(marketRows.map(row => row[0]));
const roles: Readonly<Record<PlayerPosition, number>> = {GK:2,DF:5,MF:5,FW:3};

// Only called for new careers: preserve canonical real/seed players and never
// rewrite a saved career's transfer market. Clone nested fields per opening.
export const createCareerMarket = (market: Record<string, Player>): Record<string, Player> => {
  if (sourceIds.size !== marketRows.length || sourceIds.size !== sharedIds.size
    || [...sourceIds].some(id => !sharedIds.has(id) || !market[id])) {
    throw new Error('Startmarkedets spillerdata er ikke konsistente.');
  }
  const result = {...market};
  for (const [id, age, position, primaryRole, secondaryRoles, asi, value, salary, values] of marketRows) {
    if (values.length !== SKILL_KEYS.length || values.some(value => !Number.isInteger(value))) throw new Error('Startmarkedets spillerfærdigheder er ikke konsistente.');
    const skills = SKILL_KEYS.reduce((result,key,i) => {result[key]=values[i];return result;}, {} as PlayerSkills);
    result[id] = {id, name:market[id].name, age, position, primaryRole, secondaryRoles:[...secondaryRoles], skills, asi, value, salary, isForSale:false};
  }
  return result;
};

// Opening allocation at book value, not a transfer fee or season expense.
export const allocateStartRoster = (state: GameState): GameState => {
  const club = state.selectedClub;
  const ids = club && allocations[club.id];
  const count = club && START_ROSTER_SIZE[club.league];
  if (!ids || !count || ids.length !== count || new Set(ids).size !== count
    || Object.keys(state.squad.players).length || state.economy.debt !== 0) {
    throw new Error('Klubbens starttrup kunne ikke klargøres.');
  }
  const market = {...state.transferMarket};
  const players: Record<string, Player> = {};
  for (const id of ids) {
    const player = market[id];
    if (!player || player.age >= 40) throw new Error('En spiller i starttruppen mangler.');
    players[id] = {...player, isForSale:false, askingPrice:undefined};
    delete market[id];
  }
  const list = Object.values(players);
  const value = calculateSquadValue(players);
  if (value > Math.floor(state.budget * .75)
    || (Object.entries(roles) as [PlayerPosition, number][]).some(([position, min]) => list.filter(p => p.position === position).length < min)) {
    throw new Error('Starttruppens økonomi eller positionsdækning er ikke gyldig.');
  }
  return {...state, budget:state.budget-value, squad:{...state.squad, players}, transferMarket:market};
};

export const summarizeOpening = (state: GameState) => {
  const players = Object.values(state.squad.players);
  const squadValue = calculateSquadValue(players);
  return {
    cash:state.budget, count:players.length, squadValue,
    wages:players.reduce((n,p) => n + estimateWeeklySalary(p), 0),
    equity:state.budget+squadValue+state.economy.stadiumBookValue-state.economy.debt,
  };
};
