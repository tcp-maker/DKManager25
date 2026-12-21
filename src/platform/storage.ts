import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { encodeGameSave, decodeGameSave } from './saveCodec';

const STORAGE_KEY = 'dkmanager25_gamestate';
let pendingWrite = Promise.resolve();

const isNativePlatform = () => Capacitor.isNativePlatform();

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
