/**
 * AP1 regression fixture: a browser stores each key independently.
 * Retain existing tests' explicit primary-state seeds and assertions through
 * the supplied accessors; reserve, history and all other keys use a distinct map.
 */
const PRIMARY_KEY = 'dkmanager25_gamestate';

export const createKeyedTestStorage = (
  readPrimary: () => string | null,
  writePrimary: (value: string | null) => void,
): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> => {
  const otherKeys = new Map<string, string>();
  return {
    getItem: key => key === PRIMARY_KEY ? readPrimary() : otherKeys.get(key) ?? null,
    setItem: (key, value) => {
      if (key === PRIMARY_KEY) writePrimary(String(value));
      else otherKeys.set(key, String(value));
    },
    removeItem: key => {
      if (key === PRIMARY_KEY) writePrimary(null);
      else otherKeys.delete(key);
    },
  };
};
