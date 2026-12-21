export const MATCH_SPEEDS = [0.5, 1, 5] as const;
export type MatchSpeed = typeof MATCH_SPEEDS[number];
export const DEFAULT_MATCH_SPEED: MatchSpeed = 1;
export const MATCH_TICK_DURATION_MS = 1000;
export const MATCH_CLOCK_POLL_MS = 100;
const LEGACY_MATCH_TICK_DURATION_MS = 250;

export const MATCH_SPEED_LABELS: Record<MatchSpeed,string> = {
  0.5:'×0,5',1:'×1',5:'×5',
};
export const MATCH_SPEED_NAMES: Record<MatchSpeed,string> = {0.5:'Langsom',1:'Normal',5:'Hurtig'};

export interface MatchPlayback {
  /** Elapsed simulated milliseconds at the last speed change, not real milliseconds. */
  elapsedMs: number;
  updatedAt: number;
  speed: MatchSpeed;
}
interface MatchClock {startedAt:number;playback?:MatchPlayback}

export const isMatchSpeed = (value:unknown):value is MatchSpeed =>
  MATCH_SPEEDS.some(speed=>value===speed);
export const normalizeMatchSpeed = (value:unknown):MatchSpeed =>
  isMatchSpeed(value)?value:DEFAULT_MATCH_SPEED;

/** Missing playback denotes a pre-upgrade live match. Preserve its original
 * 250 ms tick until the user explicitly selects one of the new speeds. */
export const normalizeMatchPlayback = (raw:unknown,startedAt:number,durationMs:number): MatchPlayback|undefined => {
  if (!raw || typeof raw!=='object') return undefined;
  const p=raw as Partial<MatchPlayback>;
  if (!isMatchSpeed(p.speed) || typeof p.elapsedMs!=='number' || !Number.isFinite(p.elapsedMs) ||
      p.elapsedMs<0 || p.elapsedMs>durationMs || typeof p.updatedAt!=='number' ||
      !Number.isSafeInteger(p.updatedAt) || p.updatedAt<startedAt) return undefined;
  return {elapsedMs:p.elapsedMs,updatedAt:p.updatedAt,speed:p.speed};
};

export const getElapsedMatchMs = (clock:MatchClock,now:number):number => {
  if (!Number.isFinite(now)) return 0;
  if (clock.playback) {
    return clock.playback.elapsedMs+Math.max(0,now-clock.playback.updatedAt)*clock.playback.speed;
  }
  return Math.max(0,now-clock.startedAt)*MATCH_TICK_DURATION_MS/LEGACY_MATCH_TICK_DURATION_MS;
};
export const getLiveMatchTick = (clock:MatchClock,now:number):number =>
  Math.floor(getElapsedMatchMs(clock,now)/MATCH_TICK_DURATION_MS);

/** The already elapsed fractional minute is captured before a speed change;
 * the new speed applies only to future wall-clock time. */
export const changePlaybackSpeed = (clock:MatchClock,speed:MatchSpeed,now:number,durationMs:number):MatchPlayback => {
  const updatedAt=Math.max(now,clock.playback?.updatedAt??clock.startedAt);
  return {elapsedMs:Math.min(durationMs,getElapsedMatchMs(clock,updatedAt)),updatedAt,speed};
};
