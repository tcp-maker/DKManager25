import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { encodeGameSave, decodeGameSave } from './saveCodec';

const STORAGE_KEY = 'dkmanager25_gamestate';
const BACKUP_KEY = `${STORAGE_KEY}_backup`;
const HISTORY_KEY = `${STORAGE_KEY}_history_v1`;
export const HISTORY_LIMIT = 3;
const HISTORY_INTERVAL_MS = 24 * 60 * 60 * 1000;
type HistoryItem = { id: string; createdAt: string; raw: string };
let pendingWrite = Promise.resolve();
let backupLimited = false;
let historyLimited = false;
let automaticHistoryPaused = false;

// A successful primary write is distinct from optional recovery protection.
export const getSaveProtectionWarning = (): string | null => {
  const limits = [backupLimited && 'reservekopien', historyLimited && 'versionshistorikken'].filter(Boolean);
  return limits.length ? `Beskyttelsen er reduceret: ${limits.join(' og ')}. Eksportér en ekstern JSON-sikkerhedskopi.` : null;
};
const clearProtectionWarnings = () => {
  backupLimited = false;
  historyLimited = false;
  automaticHistoryPaused = false;
};
const parseHistory = (raw: string | null): HistoryItem[] => {
  if (!raw) return [];
  const data: unknown = JSON.parse(raw);
  if (!Array.isArray(data)) throw new Error('Ugyldigt historikformat');
  return data.filter((item): item is HistoryItem => !!item && typeof item === 'object' && typeof item.id === 'string' && typeof item.createdAt === 'string' && typeof item.raw === 'string');
};
const readHistoryRaw = async () => isNativePlatform() ? (await Preferences.get({ key: HISTORY_KEY })).value : localStorage.getItem(HISTORY_KEY);
const nextHistory = (existing: string | null, raw: string, force: boolean, source: 'browser' | 'native'): string | undefined => {
  if (!force && automaticHistoryPaused) return;
  const history = parseHistory(existing);
  const now = Date.now();
  if (!force && history.length && now - Date.parse(history[0].createdAt) < HISTORY_INTERVAL_MS) {
    return history.length > HISTORY_LIMIT ? JSON.stringify(history.slice(0, HISTORY_LIMIT)) : undefined;
  }
  if (decodeStoredSave(raw, source).status !== 'valid') throw new Error('Ugyldig spilfil');
  const item: HistoryItem = { id: `${now}-${Math.random().toString(36).slice(2, 8)}`, createdAt: new Date(now).toISOString(), raw };
  return JSON.stringify([item, ...history].slice(0, HISTORY_LIMIT));
};
const appendBrowserHistory = (raw: string, force: boolean) => {
  const next = nextHistory(localStorage.getItem(HISTORY_KEY), raw, force, 'browser');
  if (next !== undefined) localStorage.setItem(HISTORY_KEY, next);
  if (force) automaticHistoryPaused = false;
};
const appendNativeHistory = async (raw: string, force: boolean) => {
  const next = nextHistory((await Preferences.get({ key: HISTORY_KEY })).value, raw, force, 'native');
  if (next !== undefined) await Preferences.set({ key: HISTORY_KEY, value: next });
  if (force) automaticHistoryPaused = false;
};
const reportHistoryFailure = (error: unknown) => {
  historyLimited = true;
  automaticHistoryPaused = true;
  console.warn('Historik kunne ikke gemmes', error);
};
export const createInternalSnapshot = async (): Promise<void> => {
  if (!isNativePlatform()) {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) throw new Error('Ingen aktiv gemning fundet');
    try { appendBrowserHistory(raw, true); } catch (error) { reportHistoryFailure(error); throw error; }
    return;
  }
  // Serialize manual history writes with native save/reset operations.
  pendingWrite = pendingWrite.catch(() => undefined).then(async () => {
    const raw = (await Preferences.get({ key: STORAGE_KEY })).value;
    if (!raw) throw new Error('Ingen aktiv gemning fundet');
    try { await appendNativeHistory(raw, true); } catch (error) { reportHistoryFailure(error); throw error; }
  });
  return pendingWrite;
};
export type VersionedSaveEntry = { id: string; createdAt: string; sizeBytes: number; status: SaveLoadResult['status']; state: unknown | null };
export const listVersionedSaves = async (): Promise<VersionedSaveEntry[]> => {
  await pendingWrite.catch(() => undefined);
  return parseHistory(await readHistoryRaw()).slice(0, HISTORY_LIMIT).map(item => {
    const result = decodeStoredSave(item.raw, isNativePlatform() ? 'native' : 'browser');
    return { id: item.id, createdAt: item.createdAt, sizeBytes: new TextEncoder().encode(item.raw).byteLength, status: result.status, state: result.status === 'valid' ? result.state : null };
  });
};

const isNativePlatform = () => Capacitor.isNativePlatform();

export type SaveLoadResult =
  | { status: 'missing' }
  | { status: 'valid'; state: unknown }
  | { status: 'corrupt'; raw: string; source: 'browser' | 'native' }
  | { status: 'read-error'; source: 'browser' | 'native' };

const decodeStoredSave = (raw: string, source: 'browser' | 'native'): SaveLoadResult => {
  try {
    const state = decodeGameSave(raw);
    // Do not mistake a syntactically valid but unrelated JSON document for a game save.
    if (!state || typeof state !== 'object' || Array.isArray(state)
      || !('selectedClub' in state || 'selectedTeam' in state)) {
      return { status: 'corrupt', raw, source };
    }
    const candidate = state as Record<string, unknown>;
    const club = candidate.selectedClub !== undefined ? candidate.selectedClub : candidate.selectedTeam;
    // A selected club must be null (new game) or carry a usable identity.
    if (club !== null && (typeof club !== 'object' || Array.isArray(club)
      || typeof (club as Record<string, unknown>).id !== 'string'
      || !(club as Record<string, unknown>).id)) {
      return { status: 'corrupt', raw, source };
    }
    return { status: 'valid', state };
  } catch {
    return { status: 'corrupt', raw, source };
  }
};

export const loadStoredBackupResult = (): SaveLoadResult => {
  try {
    const raw = localStorage.getItem(BACKUP_KEY);
    return raw === null ? { status: 'missing' } : decodeStoredSave(raw, 'browser');
  } catch {
    return { status: 'read-error', source: 'browser' };
  }
};

export const loadNativeStoredBackupResult = async (): Promise<SaveLoadResult> => {
  if (!isNativePlatform()) return loadStoredBackupResult();
  try {
    const { value } = await Preferences.get({ key: BACKUP_KEY });
    return value === null ? { status: 'missing' } : decodeStoredSave(value, 'native');
  } catch {
    return { status: 'read-error', source: 'native' };
  }
};

export const restoreStoredBackup = async (): Promise<boolean> => {
  const backup = isNativePlatform() ? await loadNativeStoredBackupResult() : loadStoredBackupResult();
  if (backup.status !== 'valid') return false;
  // Saving through the normal path preserves ordering and checks write failures.
  await saveStoredGameState(backup.state);
  return true;
};

export const loadStoredGameResult = (): SaveLoadResult => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw === null ? { status: 'missing' } : decodeStoredSave(raw, 'browser');
  } catch {
    return { status: 'read-error', source: 'browser' };
  }
};

export const loadNativeStoredGameResult = async (): Promise<SaveLoadResult> => {
  if (!isNativePlatform()) return loadStoredGameResult();
  try {
    const { value } = await Preferences.get({ key: STORAGE_KEY });
    return value === null ? loadStoredGameResult() : decodeStoredSave(value, 'native');
  } catch {
    // A native read error must not silently fall back to a potentially stale browser save.
    return { status: 'read-error', source: 'native' };
  }
};

export const loadStoredGameState = (): unknown => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (!saved) {
      return null;
    }

    return decodeGameSave(saved);
  } catch (error) {
    console.error('Fejl ved indlæsning af game state:', error);
    return null;
  }
};

export const loadNativeStoredGameState = async (): Promise<unknown> => {
  if (!isNativePlatform()) {
    return null;
  }

  try {
    const { value } = await Preferences.get({ key: STORAGE_KEY });

    if (!value) {
      return loadStoredGameState();
    }

    return decodeGameSave(value);
  } catch (error) {
    console.error('Fejl ved indlæsning af native game state:', error);
    return loadStoredGameState();
  }
};

const isQuotaError = (error: unknown): boolean =>
  !!error && typeof error === 'object' && 'name' in error && error.name === 'QuotaExceededError';

// Try the actual primary write first. On quota pressure remove only optional
// copies, oldest history first. A failed setItem must never delete the primary.
const writeBrowserPrimary = (raw: string) => {
  try {
    localStorage.setItem(STORAGE_KEY, raw);
    return;
  } catch (error) {
    if (!isQuotaError(error)) throw error;
  }
  const oldHistory = localStorage.getItem(HISTORY_KEY);
  const oldBackup = localStorage.getItem(BACKUP_KEY);
  let historyChanged = false;
  let backupChanged = false;
  try {
    let history: HistoryItem[];
    try { history = parseHistory(oldHistory); } catch { history = []; }
    if (oldHistory !== null) {
      // If the history is malformed, it is still an optional copy. Keep the
      // exact original bytes available for rollback if the primary won't fit.
      do {
        history.pop();
        history = history.slice(0, HISTORY_LIMIT);
        if (history.length) {
          try { localStorage.setItem(HISTORY_KEY, JSON.stringify(history)); }
          catch (error) {
            // A reduced quota can be smaller than even the shortened history.
            // No mutation occurred: continue pruning rather than abort the primary.
            if (!isQuotaError(error)) throw error;
            continue;
          }
        } else localStorage.removeItem(HISTORY_KEY);
        historyChanged = true;
        try {
          localStorage.setItem(STORAGE_KEY, raw);
          historyLimited = true;
          automaticHistoryPaused = true;
          return;
        } catch (error) {
          if (!isQuotaError(error)) throw error;
        }
      } while (history.length);
    }
    if (oldBackup !== null) {
      localStorage.removeItem(BACKUP_KEY);
      backupChanged = true;
    }
    localStorage.setItem(STORAGE_KEY, raw);
    if (historyChanged) {
      historyLimited = true;
      automaticHistoryPaused = true;
    }
    if (backupChanged) backupLimited = true;
  } catch (error) {
    // Primary did not commit. Restore any evicted optional originals where
    // possible; a restoration error must not mask the primary write failure.
    if (backupChanged && oldBackup !== null) {
      try { localStorage.setItem(BACKUP_KEY, oldBackup); }
      catch { backupLimited = true; }
    }
    if (historyChanged && oldHistory !== null) {
      try { localStorage.setItem(HISTORY_KEY, oldHistory); }
      catch { historyLimited = true; automaticHistoryPaused = true; }
    }
    throw error;
  }
};

export const saveStoredGameState = (state: unknown): Promise<void> => {
  const serializedState = encodeGameSave(state);
  if (!isNativePlatform()) {
    try {
      const previous = localStorage.getItem(STORAGE_KEY);
      writeBrowserPrimary(serializedState);
      // The active state has committed. Optional reserve/history must not
      // turn this success into a false primary failure.
      if (previous !== null && decodeStoredSave(previous, 'browser').status === 'valid') {
        try {
          localStorage.setItem(BACKUP_KEY, previous);
          backupLimited = false;
        } catch (error) {
          backupLimited = true;
          console.warn('Reservekopi kunne ikke gemmes', error);
        }
      }
      try { appendBrowserHistory(serializedState, false); } catch (error) { reportHistoryFailure(error); }
      return Promise.resolve();
    } catch (error) {
      console.error('Fejl ved gemning af game state:', error);
      return Promise.reject(error);
    }
  }
  pendingWrite = pendingWrite.catch(() => undefined).then(async () => {
    try {
      const { value: previous } = await Preferences.get({ key: STORAGE_KEY });
      await Preferences.set({ key: STORAGE_KEY, value: serializedState });
      if (previous !== null && decodeStoredSave(previous, 'native').status === 'valid') {
        try {
          await Preferences.set({ key: BACKUP_KEY, value: previous });
          backupLimited = false;
        } catch (error) {
          backupLimited = true;
          console.warn('Reservekopi kunne ikke gemmes', error);
        }
      }
      try { await appendNativeHistory(serializedState, false); } catch (error) { reportHistoryFailure(error); }
    } catch (error) {
      console.error('Fejl ved gemning af game state:', error);
      throw error;
    }
  });
  return pendingWrite;
};

export const deleteStoredGameState = (): Promise<void> => {
  if (!isNativePlatform()) {
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(BACKUP_KEY);
      localStorage.removeItem(HISTORY_KEY);
      clearProtectionWarnings();
      return Promise.resolve();
    } catch (error) {
      console.error('Fejl ved sletning af game state:', error);
      return Promise.reject(error);
    }
  }
  pendingWrite = pendingWrite.catch(() => undefined).then(async () => {
    let failure: unknown;
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(BACKUP_KEY);
      localStorage.removeItem(HISTORY_KEY);
    } catch (error) {
      console.error('Fejl ved sletning af game state:', error);
      failure = error;
    }
    if (isNativePlatform()) {
      try {
        await Preferences.remove({ key: STORAGE_KEY });
        await Preferences.remove({ key: BACKUP_KEY });
        await Preferences.remove({ key: HISTORY_KEY });
      } catch (error) {
        console.error('Fejl ved sletning af native game state:', error);
        failure ??= error;
      }
    }
    if (failure !== undefined) {
      throw failure;
    }
    clearProtectionWarnings();
  });
  return pendingWrite;
};


export type InternalSaveEntry = {
  kind: 'active' | 'backup';
  status: SaveLoadResult['status'];
  sizeBytes: number | null;
  state: unknown | null;
};

const readBrowserEntry = (key: string, kind: InternalSaveEntry['kind']): InternalSaveEntry => {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return { kind, status: 'missing', sizeBytes: null, state: null };
    const result = decodeStoredSave(raw, 'browser');
    return { kind, status: result.status, sizeBytes: new TextEncoder().encode(raw).byteLength, state: result.status === 'valid' ? result.state : null };
  } catch {
    return { kind, status: 'read-error', sizeBytes: null, state: null };
  }
};

export const listInternalSaves = async (): Promise<InternalSaveEntry[]> => {
  if (!isNativePlatform()) {
    return [readBrowserEntry(STORAGE_KEY, 'active'), readBrowserEntry(BACKUP_KEY, 'backup')];
  }
  const readNative = async (key: string, kind: InternalSaveEntry['kind']): Promise<InternalSaveEntry> => {
    try {
      const { value } = await Preferences.get({ key });
      if (value === null) return { kind, status: 'missing', sizeBytes: null, state: null };
      const result = decodeStoredSave(value, 'native');
      return { kind, status: result.status, sizeBytes: new TextEncoder().encode(value).byteLength, state: result.status === 'valid' ? result.state : null };
    } catch {
      return { kind, status: 'read-error', sizeBytes: null, state: null };
    }
  };
  return [await readNative(STORAGE_KEY, 'active'), await readNative(BACKUP_KEY, 'backup')];
};

export const isUsingNativeStorage = () => isNativePlatform();
