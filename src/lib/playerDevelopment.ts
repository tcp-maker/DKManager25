import { calculateASI, estimatePlayerValue, SKILL_KEYS, MAX_SKILL_INDEX } from '../data/players';
import type { Player } from '../types/player';
import { DEVELOPMENT_UNITS, DEVELOPMENT_WEEKS, getAnnualDevelopmentRate, type DevelopmentParticipation, type MatchDevelopmentContext } from './developmentRules';

const getDevelopment = (player: Player) => player.development ?? { remainder: 0, seasonStartAsi: player.asi };

/** Revalue relative to the existing valuation so legacy or imported values do not jump to a new base.
 * Salary remains the agreed amount; development alone generates no cash or salary transaction. */
const adjustValuation = (before: Player, after: Player): Player => {
  const previousEstimate = estimatePlayerValue(before);
  const nextEstimate = estimatePlayerValue(after);
  if (previousEstimate === nextEstimate || previousEstimate <= 0 || !Number.isSafeInteger(before.value) || before.value < 0) return after;
  const value = Math.max(0, Math.round(before.value * nextEstimate / previousEstimate));
  const askingPrice = before.askingPrice === before.value ? value : before.askingPrice;
  return { ...after, value, askingPrice };
};

/** One settled training week. Fixed point prevents losing fractional points each week. */
export const developPlayerWeek = (player: Player, level: number, participation: DevelopmentParticipation): Player => {
  const rate = getAnnualDevelopmentRate(player.age, level, participation);
  if (rate === 0) return player;
  const previous = getDevelopment(player);
  const accumulated = previous.remainder + Math.round(rate * DEVELOPMENT_UNITS / DEVELOPMENT_WEEKS);
  const whole = Math.trunc(accumulated / DEVELOPMENT_UNITS);
  const development = { ...previous, remainder: accumulated - whole * DEVELOPMENT_UNITS };
  if (whole === 0) return { ...player, development };
  const skills = { ...player.skills };
  for (const key of SKILL_KEYS) skills[key] = Math.max(1, Math.min(MAX_SKILL_INDEX, skills[key] + whole));
  const asi = calculateASI(skills);
  return adjustValuation(player, { ...player, skills, asi, development });
};

/** Aging happens after the final week is settled; keep fractional training across seasons. */
export const agePlayerAtSeasonEnd = (player: Player): Player => {
  const previous = getDevelopment(player);
  const aged = {
    ...player, age: player.age + 1,
    development: {
      remainder: previous.remainder, seasonStartAsi: player.asi,
      lastSeasonChange: player.asi - previous.seasonStartAsi,
    },
  };
  return adjustValuation(player, aged);
};

/**
 * Both owned and listed players age, and older players decline regardless of ownership.
 * Positive development is earned only by the kickoff squad. Moving a player between
 * the squad and market during a round cannot reset, repeat, or manufacture training.
 * A legacy week with no kickoff snapshot is never awarded retroactive training.
 */
export const developPlayerPool = (
  owned: Record<string, Player>,
  market: Record<string, Player>,
  context: MatchDevelopmentContext | undefined,
  seasonFinished: boolean,
): { players: Record<string, Player>; market: Record<string, Player> } => {
  if (!context && !seasonFinished) return { players: owned, market };
  const starters = new Set(context?.starterIds);
  const squad = new Set(context?.squadIds);
  const develop = (player: Player) => {
    const participation = starters.has(player.id) ? 'starter' : squad.has(player.id) ? 'reserve' : 'outside';
    const trained = context ? developPlayerWeek(player, context.trainingLevel, participation) : player;
    return seasonFinished ? agePlayerAtSeasonEnd(trained) : trained;
  };
  const nextOwned = Object.fromEntries(Object.entries(owned).map(([id, player]) => [id, develop(player)]));
  const nextMarket = Object.fromEntries(Object.entries(market).filter(([id]) => !Object.prototype.hasOwnProperty.call(owned, id))
    .map(([id, player]) => [id, develop(player)]));
  return { players: nextOwned, market: nextMarket };
};
