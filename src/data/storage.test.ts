import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { Capacitor } from '@capacitor/core';

const storageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
const originalIsNative = Capacitor.isNativePlatform;
const runtime = Capacitor as typeof Capacitor & {
  PluginHeaders: Array<{ name: string; methods: Array<{ name: string; rtype: string }> }>;
  nativePromise: (plugin: string, method: string, options: { key: string; value?: string }) => Promise<unknown>;
};
const originalHeaders = runtime.PluginHeaders;
const originalNativePromise = runtime.nativePromise;
let native = false;
let browserValue: string | null = null;
let nativeValue: string | null = null;
let browserBackup: string | null = null;
let nativeBackup: string | null = null;
let nativeHistory: string | null = null;
let browserHistory: string | null = null;
const calls: string[] = [];
let storage: typeof import('../platform/storage');
let releaseWrite: (() => void) | undefined;
let failBrowserWrite = false;
let failBrowserRead = false;
let failNativeRead = false;
let failNativeBackup = false;
let failNativePrimary = false;
let browserQuota = Infinity;
const quotaError = () => Object.assign(new Error('Quota exceeded'), { name: 'QuotaExceededError' });
const storedLength = (...values: Array<string | null>) => values.reduce((total, value) => total + (value?.length ?? 0), 0);


before(async () => {
  Capacitor.isNativePlatform = () => native;
  runtime.PluginHeaders = [{
    name: 'Preferences',
    methods: ['get', 'set', 'remove'].map(name => ({ name, rtype: 'promise' })),
  }];
  runtime.nativePromise = async (plugin, method, options) => {
    assert.equal(plugin, 'Preferences');
    assert.ok(['dkmanager25_gamestate', 'dkmanager25_gamestate_backup', 'dkmanager25_gamestate_history_v1'].includes(options.key));
    const backup = options.key.endsWith('_backup');
    const history = options.key.endsWith('_history_v1');
    if (!backup && !history && method !== 'get') calls.push(method);
    if (method === 'get') {
      if (failNativeRead) throw new Error('Native storage unavailable');
      return { value: history ? nativeHistory : backup ? nativeBackup : nativeValue };
    }
    if (method === 'set') {
      if (backup && failNativeBackup) throw new Error('Native backup unavailable');
      if (!backup && !history && failNativePrimary) throw new Error('Native primary unavailable');
      if (releaseWrite) await new Promise<void>(resolve => { releaseWrite = resolve; });
      if (history) nativeHistory = options.value!;
      else if (backup) nativeBackup = options.value!;
      else nativeValue = options.value!;
    }
    if (method === 'remove') {
      if (history) nativeHistory = null;
      else if (backup) nativeBackup = null;
      else nativeValue = null;
    }
    return {};
  };
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => {
        if (failBrowserRead) throw new Error('Browser storage unavailable');
        return key.endsWith('_history_v1') ? browserHistory : key.endsWith('_backup') ? browserBackup : browserValue;
      },
      setItem: (key: string, value: string) => {
        if (failBrowserWrite) {
          failBrowserWrite = false;
          throw new Error('Storage full');
        }
        const size = key.endsWith('_history_v1') ? storedLength(value, browserValue, browserBackup)
          : key.endsWith('_backup') ? storedLength(value, browserValue, browserHistory)
          : storedLength(value, browserBackup, browserHistory);
        if (size > browserQuota) throw quotaError();
        if (key.endsWith('_history_v1')) browserHistory = value;
        else if (key.endsWith('_backup')) browserBackup = value;
        else browserValue = value;
      },
      removeItem: (key: string) => {
        if (key.endsWith('_history_v1')) browserHistory = null;
        else if (key.endsWith('_backup')) browserBackup = null;
        else browserValue = null;
      },
    },
  });
  storage = await import('../platform/storage');
});

after(() => {
  Capacitor.isNativePlatform = originalIsNative;
  runtime.PluginHeaders = originalHeaders;
  runtime.nativePromise = originalNativePromise;
  if (storageDescriptor) Object.defineProperty(globalThis, 'localStorage', storageDescriptor);
  else Reflect.deleteProperty(globalThis, 'localStorage');
});

describe('platform save storage', () => {
  it('uses localStorage on web without calling Preferences', async () => {
    native = false;
    const write = storage.saveStoredGameState({ budget: 123 });
    assert.deepEqual(storage.loadStoredGameState(), { budget: 123 }, 'web save must exist before a reload or navigation');
    await write;
    assert.equal(await storage.loadNativeStoredGameState(), null);
    await storage.deleteStoredGameState();
    assert.equal(browserValue, null);
    assert.deepEqual(calls, []);
  });

  it('does not let a reset erase a subsequent synchronous web save', async () => {
    native = false;
    const write = storage.saveStoredGameState({ budget: 1 });
    const reset = storage.deleteStoredGameState();
    const replacement = storage.saveStoredGameState({ budget: 2 });
    assert.deepEqual(storage.loadStoredGameState(), { budget: 2 });
    await Promise.all([write, reset, replacement]);
    assert.deepEqual(storage.loadStoredGameState(), { budget: 2 });
  });

  it('loads native saves first and migrates legacy browser-only saves', async () => {
    native = true;
    browserValue = JSON.stringify({ budget: 111 });
    nativeValue = JSON.stringify({ budget: 222 });
    assert.deepEqual(await storage.loadNativeStoredGameState(), { budget: 222 });
    nativeValue = null;
    assert.deepEqual(await storage.loadNativeStoredGameState(), { budget: 111 });
    await storage.saveStoredGameState({ budget: 333 });
    assert.equal(nativeValue, JSON.stringify({ budget: 333 }));
    assert.equal(browserValue, JSON.stringify({ budget: 111 }));
  });

  it('orders pending native saves, reset and subsequent saves without resurrecting old state', async () => {
    native = true;
    const offset = calls.length;
    releaseWrite = () => undefined;
    const first = storage.saveStoredGameState({ budget: 1 });
    await new Promise(resolve => setTimeout(resolve, 0));
    const reset = storage.deleteStoredGameState();
    const last = storage.saveStoredGameState({ budget: 2 });
    const release = releaseWrite;
    releaseWrite = undefined;
    release();
    await Promise.all([first, reset, last]);
    assert.deepEqual(calls.slice(offset), ['set', 'remove', 'set']);
    assert.equal(nativeValue, JSON.stringify({ budget: 2 }));
    assert.equal(browserValue, null);
    await storage.deleteStoredGameState();
    assert.equal(nativeValue, null);
  });

  it('reports failed writes and keeps the save queue usable afterward', async () => {
    native = false;
    failBrowserWrite = true;
    await assert.rejects(storage.saveStoredGameState({ budget: 1 }), /Storage full/);
    await storage.saveStoredGameState({ budget: 2 });
    assert.equal(browserValue, JSON.stringify({ budget: 2 }));
  });
});

describe('U5 startup read guard', () => {
  it('distinguishes a missing browser save from a valid career', () => {
    native = false;
    browserValue = null;
    assert.deepEqual(storage.loadStoredGameResult(), { status: 'missing' });
    const career = { selectedClub: null, season: 1, week: 1 };
    browserValue = JSON.stringify(career);
    assert.deepEqual(storage.loadStoredGameResult(), { status: 'valid', state: career });
  });

  it('preserves invalid JSON and unrelated JSON without writing', () => {
    native = false;
    for (const raw of ['{broken', '{"budget":123}', 'null']) {
      browserValue = raw;
      assert.deepEqual(storage.loadStoredGameResult(), { status: 'corrupt', raw, source: 'browser' });
      assert.equal(browserValue, raw);
    }
  });

  it('preserves an invalid compressed save', () => {
    native = false;
    const raw = JSON.stringify({format:'dkm-dictionary-1',dictionary:['key'],data:{0:'99'}});
    browserValue = raw;
    assert.deepEqual(storage.loadStoredGameResult(), { status: 'corrupt', raw, source: 'browser' });
    assert.equal(browserValue, raw);
  });

  it('does not silently use stale browser data when native data is corrupt', async () => {
    native = true;
    browserValue = JSON.stringify({ selectedClub: null, season: 1, week: 1 });
    nativeValue = '{invalid native';
    assert.deepEqual(await storage.loadNativeStoredGameResult(),
      { status: 'corrupt', raw: nativeValue, source: 'native' });
    assert.equal(nativeValue, '{invalid native');
    nativeValue = null;
    assert.deepEqual(await storage.loadNativeStoredGameResult(),
      { status: 'valid', state: { selectedClub: null, season: 1, week: 1 } });
  });
});

describe('U5 legacy compatibility', () => {
  it('accepts a legacy save without explicit season and week', () => {
    native = false;
    const legacy = { selectedClub: { id: 'legacy-club' }, budget: 456789 };
    browserValue = JSON.stringify(legacy);
    assert.deepEqual(storage.loadStoredGameResult(), { status: 'valid', state: legacy });
  });
});

describe('U5 malformed club identity', () => {
  it('blocks malformed club identities without changing the original bytes', () => {
    native = false;
    for (const club of [42, {}, { id: 123 }, [], { id: '' }]) {
      const raw = JSON.stringify({ selectedClub: club, season: 2, week: 4 });
      browserValue = raw;
      assert.deepEqual(storage.loadStoredGameResult(), { status: 'corrupt', raw, source: 'browser' });
      assert.equal(browserValue, raw);
    }
  });
});

describe('U5 storage read failures', () => {
  it('treats a browser read failure as an error, never a new career', () => {
    native = false;
    const raw = '{existing save that must not be overwritten';
    browserValue = raw;
    failBrowserRead = true;
    try {
      assert.deepEqual(storage.loadStoredGameResult(), { status: 'read-error', source: 'browser' });
      assert.equal(browserValue, raw);
    } finally {
      failBrowserRead = false;
    }
  });

  it('does not fall back to a stale browser career on native read failure', async () => {
    native = true;
    const raw = JSON.stringify({ selectedClub: { id: 'native-club' } });
    nativeValue = raw;
    browserValue = JSON.stringify({ selectedClub: { id: 'old-browser-club' } });
    failNativeRead = true;
    try {
      assert.deepEqual(await storage.loadNativeStoredGameResult(), { status: 'read-error', source: 'native' });
      assert.equal(nativeValue, raw);
    } finally {
      failNativeRead = false;
    }
  });
});

describe('U6 recovery backup', () => {
  it('keeps the previous valid browser career and restores it after corruption', async () => {
    native = false;
    browserValue = null;
    browserBackup = null;
    const first = { selectedClub: { id: 'club-1' }, season: 2, week: 3 };
    const second = { selectedClub: { id: 'club-1' }, season: 2, week: 4 };
    await storage.saveStoredGameState(first);
    assert.deepEqual(storage.loadStoredBackupResult(), { status: 'missing' });
    await storage.saveStoredGameState(second);
    assert.deepEqual(storage.loadStoredBackupResult(), { status: 'valid', state: first });
    browserValue = '{broken';
    assert.equal(await storage.restoreStoredBackup(), true);
    assert.deepEqual(storage.loadStoredGameResult(), { status: 'valid', state: first });
  });

  it('never promotes a corrupt current save to backup', async () => {
    native = false;
    browserValue = '{corrupt';
    browserBackup = JSON.stringify({ selectedClub: null, season: 1, week: 3 });
    await storage.saveStoredGameState({ selectedClub: null, season: 1, week: 4 });
    assert.deepEqual(storage.loadStoredBackupResult(),
      { status: 'valid', state: { selectedClub: null, season: 1, week: 3 } });
  });

  it('clears both browser saves when resetting a career', async () => {
    native = false;
    await storage.saveStoredGameState({ selectedClub: null, season: 1, week: 5 });
    await storage.saveStoredGameState({ selectedClub: null, season: 1, week: 6 });
    await storage.deleteStoredGameState();
    assert.deepEqual(storage.loadStoredGameResult(), { status: 'missing' });
    assert.deepEqual(storage.loadStoredBackupResult(), { status: 'missing' });
  });

  it('stores and restores native backup separately from browser storage', async () => {
    native = true;
    nativeValue = null;
    nativeBackup = null;
    const first = { selectedClub: { id: 'native-club' }, season: 4, week: 1 };
    const second = { selectedClub: { id: 'native-club' }, season: 4, week: 2 };
    await storage.saveStoredGameState(first);
    await storage.saveStoredGameState(second);
    assert.deepEqual(await storage.loadNativeStoredBackupResult(), { status: 'valid', state: first });
    nativeValue = '{bad native';
    assert.equal(await storage.restoreStoredBackup(), true);
    assert.deepEqual(await storage.loadNativeStoredGameResult(), { status: 'valid', state: first });
    await storage.deleteStoredGameState();
    assert.deepEqual(await storage.loadNativeStoredBackupResult(), { status: 'missing' });
  });

  it('refuses restoration when the backup is invalid or missing', async () => {
    native = false;
    browserBackup = '{invalid';
    assert.equal(await storage.restoreStoredBackup(), false);
    browserBackup = null;
    assert.equal(await storage.restoreStoredBackup(), false);
  });
});


describe('U16 release regression: versioned save history', () => {
  const career = (week: number) => ({ selectedClub: { id: 'bk-frem' }, season: 3, week, budget: 1200 + week });

  it('keeps only the latest three manual snapshots and restores their exact state', async () => {
    native = false;
    await storage.deleteStoredGameState();
    for (let week = 1; week <= 12; week++) {
      await storage.saveStoredGameState(career(week));
      await storage.createInternalSnapshot();
    }
    const versions = await storage.listVersionedSaves();
    assert.equal(versions.length, 3);
    assert.deepEqual(versions[1].state, career(11));
    assert.equal(JSON.parse(browserHistory!).length, 3);
    assert.deepEqual(versions[0].state, career(12));
    assert.deepEqual(versions[2].state, career(10));
    assert.ok(versions.every(item => item.status === 'valid' && item.sizeBytes > 0));
    assert.deepEqual(storage.loadStoredGameState(), career(12));
    await storage.saveStoredGameState(versions[2].state);
    assert.deepEqual(storage.loadStoredGameState(), career(10));
  });

  it('does not duplicate automatic snapshots for rapid consecutive saves', async () => {
    native = false;
    await storage.deleteStoredGameState();
    await Promise.all([storage.saveStoredGameState(career(1)), storage.saveStoredGameState(career(2)), storage.saveStoredGameState(career(3))]);
    assert.equal((await storage.listVersionedSaves()).length, 1);
    assert.deepEqual(storage.loadStoredGameState(), career(3));
  });

  it('clears history on career reset without restoring an old career', async () => {
    native = false;
    await storage.deleteStoredGameState();
    const save = storage.saveStoredGameState(career(5));
    const snapshot = storage.createInternalSnapshot();
    const reset = storage.deleteStoredGameState();
    await Promise.all([save, snapshot, reset]);
    assert.equal((await storage.listVersionedSaves()).length, 0);
    assert.deepEqual(storage.loadStoredGameResult(), { status: 'missing' });
  });

  it('rejects manual snapshots without a valid active career', async () => {
    native = false;
    await storage.deleteStoredGameState();
    await assert.rejects(storage.createInternalSnapshot(), /Ingen aktiv gemning/);
  });
});

describe('AP1: primary save priority under storage limits', () => {
  const career = (week: number, notes = '') => ({ selectedClub: { id: 'bk-frem' }, season: 3, week, notes });
  const historical = (week: number) => ({ id: String(week), createdAt: new Date().toISOString(), raw: JSON.stringify(career(week, 'history'.repeat(100))) });

  it('commits the primary when only the optional browser reserve cannot fit', async () => {
    native = false;
    await storage.deleteStoredGameState();
    const first = career(1, 'a'.repeat(1000));
    const second = career(2, 'b'.repeat(1000));
    browserValue = JSON.stringify(first);
    browserBackup = JSON.stringify(career(0));
    const previousReserve = browserBackup;
    browserHistory = JSON.stringify([historical(0)]);
    browserQuota = storedLength(JSON.stringify(second), browserHistory, previousReserve);
    try {
      await storage.saveStoredGameState(second);
      assert.deepEqual(JSON.parse(browserValue!), second);
      assert.equal(browserBackup, previousReserve);
      assert.match(storage.getSaveProtectionWarning() ?? '', /reservekopien/);
    } finally { browserQuota = Infinity; await storage.deleteStoredGameState(); }
  });

  it('evicts the oldest optional history first and retains a valid latest reserve', async () => {
    native = false;
    await storage.deleteStoredGameState();
    const first = career(3, 'a'.repeat(100));
    // Large representative packed state, not a second career simulation.
    const next = { ...career(4), results: Array.from({ length: 7000 }, () => ({ description: 'Gentaget kampreferat '.repeat(5), score: '2-1' })) };
    const { encodeGameSave, decodeGameSave } = await import('../platform/saveCodec');
    const packed = encodeGameSave(next);
    assert.ok(JSON.stringify(next).length > 600000);
    assert.equal(JSON.parse(packed).format, 'dkm-lz-1');
    browserValue = JSON.stringify(first);
    browserBackup = JSON.stringify(career(2, 'a'.repeat(100)));
    browserHistory = JSON.stringify([historical(3), historical(2), historical(1)]);
    const retained = JSON.stringify([historical(3), historical(2)]);
    browserQuota = storedLength(packed, retained, JSON.stringify(first));
    try {
      await storage.saveStoredGameState(next);
      assert.deepEqual(decodeGameSave(browserValue!), next);
      assert.deepEqual(JSON.parse(browserHistory!).map((item: { id: string }) => item.id), ['3', '2']);
      assert.deepEqual(JSON.parse(browserBackup!), first);
      assert.match(storage.getSaveProtectionWarning() ?? '', /versionshistorikken/);
    } finally { browserQuota = Infinity; await storage.deleteStoredGameState(); }
  });

  it('continues pruning if a reduced quota rejects even the shortened history', async () => {
    native = false;
    await storage.deleteStoredGameState();
    const first = career(3, 'a'.repeat(100));
    const next = career(4, 'b'.repeat(140));
    browserValue = JSON.stringify(first);
    browserBackup = JSON.stringify(career(2));
    browserHistory = JSON.stringify([historical(3), historical(2), historical(1)]);
    browserQuota = JSON.stringify(next).length;
    try {
      await storage.saveStoredGameState(next);
      assert.deepEqual(JSON.parse(browserValue!), next);
      assert.equal(browserHistory, null);
      assert.match(storage.getSaveProtectionWarning() ?? '', /versionshistorikken/);
      assert.match(storage.getSaveProtectionWarning() ?? '', /reservekopien/);
    } finally { browserQuota = Infinity; await storage.deleteStoredGameState(); }
  });

  it('preserves active bytes when a reduced quota rejects shortened history and the primary', async () => {
    native = false;
    await storage.deleteStoredGameState();
    const first = career(3, 'a'.repeat(100));
    const next = career(4, 'b'.repeat(140));
    const original = JSON.stringify(first);
    browserValue = original;
    browserBackup = JSON.stringify(career(2));
    browserHistory = JSON.stringify([historical(3), historical(2), historical(1)]);
    browserQuota = JSON.stringify(next).length - 1;
    try {
      await assert.rejects(storage.saveStoredGameState(next), /Quota exceeded/);
      assert.equal(browserValue, original);
      assert.deepEqual(storage.loadStoredGameResult(), { status: 'valid', state: first });
      assert.match(storage.getSaveProtectionWarning() ?? '', /versionshistorikken/);
    } finally { browserQuota = Infinity; await storage.deleteStoredGameState(); }
  });

  it('rejects an oversized primary and restores original optional data, without losing the active career', async () => {
    native = false;
    await storage.deleteStoredGameState();
    const first = career(3, 'a'.repeat(100));
    browserValue = JSON.stringify(first);
    browserBackup = JSON.stringify(career(2));
    browserHistory = JSON.stringify([historical(1)]);
    const original = [browserValue, browserBackup, browserHistory];
    browserQuota = storedLength(...original);
    try {
      await assert.rejects(storage.saveStoredGameState(career(4, 'b'.repeat(browserQuota * 2))), /Quota exceeded/);
      assert.deepEqual([browserValue, browserBackup, browserHistory], original);
      assert.deepEqual(storage.loadStoredGameResult(), { status: 'valid', state: first });
    } finally { browserQuota = Infinity; await storage.deleteStoredGameState(); }
  });

  it('prunes a legacy ten-entry history without changing the new primary', async () => {
    native = false;
    await storage.deleteStoredGameState();
    browserHistory = JSON.stringify(Array.from({ length: 10 }, (_, index) => historical(10 - index)));
    await storage.saveStoredGameState(career(11));
    assert.deepEqual(JSON.parse(browserValue!), career(11));
    assert.deepEqual(JSON.parse(browserHistory!).map((item: { id: string }) => item.id), ['10', '9', '8']);
  });

  it('orders a queued native manual snapshot before reset and leaves no old history', async () => {
    native = true;
    await storage.deleteStoredGameState();
    const save = storage.saveStoredGameState(career(1));
    const snapshot = storage.createInternalSnapshot();
    const reset = storage.deleteStoredGameState();
    await Promise.all([save, snapshot, reset]);
    assert.equal(nativeValue, null);
    assert.equal(nativeBackup, null);
    assert.equal(nativeHistory, null);
  });

  it('separates native reserve failure from primary failure and keeps the queue usable', async () => {
    native = true;
    await storage.deleteStoredGameState();
    const first = career(1), second = career(2), third = career(3);
    await storage.saveStoredGameState(first);
    try {
      failNativeBackup = true;
      await storage.saveStoredGameState(second);
      assert.deepEqual(JSON.parse(nativeValue!), second);
      assert.match(storage.getSaveProtectionWarning() ?? '', /reservekopien/);
      failNativeBackup = false;
      failNativePrimary = true;
      await assert.rejects(storage.saveStoredGameState(third), /Native primary unavailable/);
      assert.deepEqual(JSON.parse(nativeValue!), second);
      failNativePrimary = false;
      await storage.saveStoredGameState(third);
      assert.deepEqual(JSON.parse(nativeValue!), third);
      assert.deepEqual(JSON.parse(nativeBackup!), second);
    } finally { failNativeBackup = failNativePrimary = false; await storage.deleteStoredGameState(); }
  });
});
