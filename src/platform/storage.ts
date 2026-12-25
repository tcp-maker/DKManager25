import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { encodeGameSave, decodeGameSave } from './saveCodec';

const STORAGE_KEY = 'dkmanager25_gamestate';
const BACKUP_KEY = `${STORAGE_KEY}_backup`;
const HISTORY_KEY = `${STORAGE_KEY}_history_v1`;
// Keep at most three uncompressed historical career snapshots; older entries rotate out.
const HISTORY_LIMIT = 3;
const HISTORY_INTERVAL_MS = 24 * 60 * 60 * 1000;
// Conservative browser-localStorage budget used only to avoid optional writes
// that would crowd out the active career. Actual quota exceptions remain handled.
const BROWSER_STORAGE_BUDGET_BYTES = 5 * 1024 * 1024;
const fitsBrowserBudget = (key: string, value: string): boolean => {
  if (isNativePlatform()) return true;
  const keys = [STORAGE_KEY, BACKUP_KEY, HISTORY_KEY];
  const occupied = keys.reduce((total, existingKey) =>
    total + (existingKey === key ? 0 : (localStorage.getItem(existingKey)?.length ?? 0) * 2), 0);
  return occupied + value.length * 2 <= BROWSER_STORAGE_BUDGET_BYTES;
};

// A quota rejection disables automatic history writes for this session.
// Explicit snapshots still attempt a write and report any failure.
let automaticHistoryQuotaFull = false;
type HistoryItem = { id: string; createdAt: string; raw: string };
const parseHistory = (raw: string | null): HistoryItem[] => {
  if (!raw) return [];
  const data: unknown = JSON.parse(raw);
  if (!Array.isArray(data)) throw new Error('Ugyldigt historikformat');
  return data.filter((item): item is HistoryItem => !!item && typeof item === 'object' && typeof item.id === 'string' && typeof item.createdAt === 'string' && typeof item.raw === 'string').slice(0, HISTORY_LIMIT);
};
const readHistoryRaw = async () => isNativePlatform() ? (await Preferences.get({ key: HISTORY_KEY })).value : localStorage.getItem(HISTORY_KEY);
const writeHistoryRaw = async (value: string) => isNativePlatform() ? Preferences.set({ key: HISTORY_KEY, value }) : (localStorage.setItem(HISTORY_KEY, value), undefined);
const appendHistory = async (raw: string, force: boolean) => {
  // When automatic history is disabled by quota, avoid decoding a large save
  // that cannot be archived. Explicit snapshots still validate the full save.
  if (!force && automaticHistoryQuotaFull) return;
  if (decodeStoredSave(raw, isNativePlatform() ? 'native' : 'browser').status !== 'valid') throw new Error('Ugyldig spilfil');
  const history = parseHistory(await readHistoryRaw());
  const now = Date.now();
  if (!force && history.length && now - Date.parse(history[0].createdAt) < HISTORY_INTERVAL_MS) return;
  const item: HistoryItem = { id: `${now}-${Math.random().toString(36).slice(2, 8)}`, createdAt: new Date(now).toISOString(), raw };
  try {
    await writeHistoryRaw(JSON.stringify([item, ...history].slice(0, HISTORY_LIMIT)));
  } catch (error) {
    if (!force && isQuotaError(error)) {
      automaticHistoryQuotaFull = true;
      console.warn('Automatisk gemmehistorik sat på pause: lagergrænsen er nået');
      return;
    }
    throw error;
  }
};
// Browser writes are synchronous. Keep automatic history synchronous too, so
// rapid game actions cannot queue thousands of pending promises holding full saves.
const appendBrowserHistory = (raw: string): void => {
  if (automaticHistoryQuotaFull) return;
  try {
    const history = parseHistory(localStorage.getItem(HISTORY_KEY));
    const now = Date.now();
    if (history.length && now - Date.parse(history[0].createdAt) < HISTORY_INTERVAL_MS) return;
    if (decodeStoredSave(raw, 'browser').status !== 'valid') throw new Error('Ugyldig spilfil');
    const item: HistoryItem = { id: `${now}-${Math.random().toString(36).slice(2, 8)}`, createdAt: new Date(now).toISOString(), raw };
    const historyValue = JSON.stringify([item, ...history].slice(0, HISTORY_LIMIT));
    if (!fitsBrowserBudget(HISTORY_KEY, historyValue)) { automaticHistoryQuotaFull = true; return; }
    localStorage.setItem(HISTORY_KEY, historyValue);
  } catch (error) {
    if (isQuotaError(error)) {
      automaticHistoryQuotaFull = true;
      console.warn('Automatisk gemmehistorik sat på pause: lagergrænsen er nået');
      return;
    }
    console.warn('Historik kunne ikke gemmes', error);
  }
};
export const createInternalSnapshot = async (): Promise<void> => {
  await pendingWrite.catch(() => undefined);
  const raw = isNativePlatform() ? (await Preferences.get({ key: STORAGE_KEY })).value : localStorage.getItem(STORAGE_KEY);
  if (!raw) throw new Error('Ingen aktiv gemning fundet');
  await appendHistory(raw, true);
};
export type VersionedSaveEntry = { id: string; createdAt: string; sizeBytes: number; status: SaveLoadResult['status']; state: unknown | null };
export const listVersionedSaves = async (): Promise<VersionedSaveEntry[]> => {
  await pendingWrite.catch(() => undefined);
  return parseHistory(await readHistoryRaw()).map(item => {
    const result = decodeStoredSave(item.raw, isNativePlatform() ? 'native' : 'browser');
    return { id: item.id, createdAt: item.createdAt, sizeBytes: new TextEncoder().encode(item.raw).byteLength, status: result.status, state: result.status === 'valid' ? result.state : null };
  });
};
let pendingWrite = Promise.resolve();

const isNativePlatform = () => Capacitor.isNativePlatform();
const isQuotaError = (error: unknown): boolean =>
  error instanceof Error && (error.name === 'QuotaExceededError' || error.message.includes('QuotaExceededError'));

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

export const saveStoredGameState = (state: unknown): Promise<void> => {
  const serializedState = encodeGameSave(state);
  if (!isNativePlatform()) {
    try {
      const previous = localStorage.getItem(STORAGE_KEY);
      // Backups are best-effort; never let a backup quota error block the active career.
      if (previous !== null && decodeStoredSave(previous, 'browser').status === 'valid') {
        try { if (fitsBrowserBudget(BACKUP_KEY, previous)) localStorage.setItem(BACKUP_KEY, previous); }
        catch (error) { console.warn('Sikkerhedskopi kunne ikke gemmes', error); }
      }
      // Evict optional copies before a predictable quota rejection.
      if (!fitsBrowserBudget(STORAGE_KEY, serializedState)) {
        localStorage.removeItem(HISTORY_KEY);
        automaticHistoryQuotaFull = true;
        if (!fitsBrowserBudget(STORAGE_KEY, serializedState)) localStorage.removeItem(BACKUP_KEY);
      }
      try {
        localStorage.setItem(STORAGE_KEY, serializedState);
      } catch (error) {
        // Release historical snapshots first, then the redundant backup, before
        // retrying the indispensable active save. Never discard the active save.
        if (!isQuotaError(error)) throw error;
        localStorage.removeItem(HISTORY_KEY);
        automaticHistoryQuotaFull = true;
        try {
          localStorage.setItem(STORAGE_KEY, serializedState);
        } catch (retryError) {
          if (!isQuotaError(retryError)) throw retryError;
          localStorage.removeItem(BACKUP_KEY);
          localStorage.setItem(STORAGE_KEY, serializedState);
        }
      }
      // History is best-effort: a full quota must not prevent the primary save.
      appendBrowserHistory(serializedState);
      return Promise.resolve();
    } catch (error) {
      console.error('Fejl ved gemning af game state:', error);
      return Promise.reject(error);
    }
  }
  pendingWrite = pendingWrite.catch(() => undefined).then(async () => {
    try {
      const { value: previous } = await Preferences.get({ key: STORAGE_KEY });
      if (previous !== null && decodeStoredSave(previous, 'native').status === 'valid') {
        await Preferences.set({ key: BACKUP_KEY, value: previous });
      }
      await Preferences.set({ key: STORAGE_KEY, value: serializedState });
      try { await appendHistory(serializedState, false); } catch (error) { console.warn('Historik kunne ikke gemmes', error); }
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
      automaticHistoryQuotaFull = false;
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
