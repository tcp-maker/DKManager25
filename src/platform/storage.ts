import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { encodeGameSave, decodeGameSave } from './saveCodec';

const STORAGE_KEY = 'dkmanager25_gamestate';
const BACKUP_KEY = `${STORAGE_KEY}_backup`;
let pendingWrite = Promise.resolve();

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

export const saveStoredGameState = (state: unknown): Promise<void> => {
  const serializedState = encodeGameSave(state);
  if (!isNativePlatform()) {
    try {
      const previous = localStorage.getItem(STORAGE_KEY);
      // Keep the last valid committed career as a recovery point.
      if (previous !== null && decodeStoredSave(previous, 'browser').status === 'valid') {
        localStorage.setItem(BACKUP_KEY, previous);
      }
      localStorage.setItem(STORAGE_KEY, serializedState);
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
    } catch (error) {
      console.error('Fejl ved sletning af game state:', error);
      failure = error;
    }
    if (isNativePlatform()) {
      try {
        await Preferences.remove({ key: STORAGE_KEY });
        await Preferences.remove({ key: BACKUP_KEY });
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
