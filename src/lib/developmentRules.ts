import type { PlayerDevelopment } from '../types/player';
import { MAX_SQUAD_SIZE } from '../types/squads';

export const DEVELOPMENT_UNITS = 22000;
export const DEVELOPMENT_WEEKS = 22;
export const RESERVE_DEVELOPMENT_FACTOR = 0.6;

/** Annual change in each skill (and hence ASI, before caps and display rounding). */
export const getAgeDevelopmentRate = (age: number): number =>
  age <= 20 ? 2.5
    : age <= 24 ? 1.5
    : age <= 27 ? 0.75
    : age <= 32 ? 0.25
    : age <= 35 ? -1
    : age <= 38 ? -2 : -3;

export const getTrainingDevelopmentFactor = (level: number): number =>
  1 + (Math.max(1, Math.min(5, Number.isFinite(level) ? Math.round(level) : 1)) - 1) * 0.1;

export type DevelopmentParticipation = 'starter' | 'reserve' | 'outside';

export const getAnnualDevelopmentRate = (age: number, level: number, participation: DevelopmentParticipation): number => {
  const ageRate = getAgeDevelopmentRate(age);
  // Decline is age-driven, not dependent on match participation or facility level.
  if (ageRate <= 0) return ageRate;
  const participationFactor = participation === 'starter' ? 1 : participation === 'reserve' ? RESERVE_DEVELOPMENT_FACTOR : 0;
  return ageRate * getTrainingDevelopmentFactor(level) * participationFactor;
};

export interface MatchDevelopmentContext {
  squadIds: string[];
  starterIds: string[];
  trainingLevel: number;
}

export const normalizePlayerDevelopment = (raw: unknown): PlayerDevelopment | undefined => {
  if (!raw || typeof raw !== 'object') return undefined;
  const value = raw as Partial<PlayerDevelopment>;
  if (!Number.isSafeInteger(value.remainder) || Math.abs(value.remainder!) >= DEVELOPMENT_UNITS
    || !Number.isSafeInteger(value.seasonStartAsi) || value.seasonStartAsi! < 1 || value.seasonStartAsi! > 100) return undefined;
  return {
    remainder: value.remainder!,
    seasonStartAsi: value.seasonStartAsi!,
    ...(Number.isSafeInteger(value.lastSeasonChange) && Math.abs(value.lastSeasonChange!) <= 99
      ? { lastSeasonChange: value.lastSeasonChange } : {}),
  };
};

export const normalizeMatchDevelopment = (raw: unknown): MatchDevelopmentContext | undefined => {
  if (!raw || typeof raw !== 'object') return undefined;
  const value = raw as Partial<MatchDevelopmentContext>;
  if (!Number.isSafeInteger(value.trainingLevel) || value.trainingLevel! < 1 || value.trainingLevel! > 5
    || !Array.isArray(value.squadIds) || !Array.isArray(value.starterIds)
    || value.squadIds.length > MAX_SQUAD_SIZE || value.starterIds.length > 11
    || !value.squadIds.every(id => typeof id === 'string' && id.length > 0)
    || !value.starterIds.every(id => typeof id === 'string' && id.length > 0)
    || new Set(value.squadIds).size !== value.squadIds.length
    || new Set(value.starterIds).size !== value.starterIds.length
    || !value.starterIds.every(id => value.squadIds!.includes(id))) return undefined;
  return { squadIds: [...value.squadIds], starterIds: [...value.starterIds], trainingLevel: value.trainingLevel! };
};
