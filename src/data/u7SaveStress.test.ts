import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { performance } from 'node:perf_hooks';
import { decodeGameSave, encodeGameSave } from '../platform/saveCodec';

type Snapshot = {
  selectedClub: { id: string; name: string };
  season: number;
  week: number;
  seasonHistory: Array<{ season: number; points: number; description: string }>;
  leagueMatches: Array<{ season: number; week: number; home: string; away: string; score: string }>;
  notes: string[];
};

const snapshot = (): Snapshot => ({
  selectedClub: { id: 'stress-club', name: 'U7 Testklub' },
  season: 1,
  week: 1,
  seasonHistory: [],
  leagueMatches: [],
  notes: Array.from({ length: 150 }, (_, i) => `Historik og kampreferat ${i}: ${'langtidsdata '.repeat(24)}`),
});

describe('U7: long-career save codec stress and integrity', () => {
  it('survives 20 seasons, 440 rounds and repeated reloads without losing data', () => {
    const career = snapshot();
    let maxEncodedBytes = 0;
    let totalRoundtripMs = 0;
    let cycles = 0;
    for (let season = 1; season <= 20; season++) {
      for (let week = 1; week <= 22; week++) {
        career.season = season;
        career.week = week;
        career.leagueMatches.push({
          season, week, home: 'U7 Testklub', away: `Modstander ${week}`, score: '2-1',
        });
        // A save and reload after each round, using the production codec.
        const start = performance.now();
        const encoded = encodeGameSave(career);
        const restored = decodeGameSave(encoded) as Snapshot;
        totalRoundtripMs += performance.now() - start;
        cycles++;
        assert.deepEqual(restored, career, `Data loss in season ${season}, week ${week}`);
        maxEncodedBytes = Math.max(maxEncodedBytes, Buffer.byteLength(encoded, 'utf8'));
      }
      career.seasonHistory.push({
        season, points: 66, description: `Afsluttet sæson ${season}`,
      });
    }
    assert.equal(cycles, 440);
    assert.equal(career.leagueMatches.length, 440);
    assert.equal(career.seasonHistory.length, 20);
    assert.ok(maxEncodedBytes > 0);
    // Diagnostic output, not a flaky timing threshold tied to CI hardware.
    console.log(`U7 codec: ${cycles} roundtrips; largest save ${maxEncodedBytes} bytes; total ${totalRoundtripMs.toFixed(1)} ms`);
  });

  it('preserves the last valid serialized snapshot when a subsequent write is damaged', () => {
    const career = snapshot();
    const lastValid = encodeGameSave(career);
    assert.throws(() => decodeGameSave(lastValid.slice(0, -1)), SyntaxError);
    assert.deepEqual(decodeGameSave(lastValid), career);
  });

  it('handles at least 100 repeated saves of a large career snapshot', () => {
    const career = snapshot();
    career.notes.push(...Array.from({ length: 4000 }, (_, i) => `Runde ${i}: ${'gentaget kampbeskrivelse '.repeat(8)}`));
    const baseline = JSON.stringify(career);
    for (let i = 0; i < 100; i++) {
      const encoded = encodeGameSave(career);
      assert.equal(JSON.stringify(decodeGameSave(encoded)), baseline, `Mismatch after save ${i + 1}`);
    }
  });
});
