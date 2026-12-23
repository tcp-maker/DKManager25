import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { encodeGameSave, decodeGameSave } from './saveCodec';

const STORAGE_KEY = 'dkmanager25_gamestate';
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
      localStorage.setItem(STORAGE_KEY, serializedState);
      return Promise.resolve();
    } catch (error) {
      console.error('Fejl ved gemning af game state:', error);
      return Promise.reject(error);
    }
  }
  pendingWrite = pendingWrite.catch(() => undefined).then(async () => {
    try {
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
    } catch (error) {
      console.error('Fejl ved sletning af game state:', error);
      failure = error;
    }
    if (isNativePlatform()) {
      try {
        await Preferences.remove({ key: STORAGE_KEY });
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

export const isUsingNativeStorage = () => isNativePlatform();
