import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createNewClubGameState } from '../context/GameContext';
import { LEAGUES } from './leagues';
import { addManagerArchiveEntry, makeManagerArchiveEntry, normalizeManagerArchive } from '../lib/managerArchive';

it('does not archive an active career and ignores malformed archive data', () => {
  const state = createNewClubGameState(LEAGUES[3].teams[0]);
  assert.equal(makeManagerArchiveEntry(state, '2026-12-22T00:00:00.000Z', 'career-1'), null);
  assert.deepEqual(normalizeManagerArchive([{ id: 'broken' }, null, 123]), []);
});

it('archives a bankrupt career with a compact financial and sporting snapshot', () => {
  const state = createNewClubGameState(LEAGUES[3].teams[0]);
  state.economy.isBankrupt = true;
  const entry = makeManagerArchiveEntry(state, '2026-12-22T00:00:00.000Z', 'career-1');
  assert.ok(entry);
  assert.equal(entry.clubId, state.selectedClub!.id);
  assert.equal(entry.reason, 'bankruptcy');
  assert.equal(entry.matches, 0);
  assert.equal(entry.completedAt, '2026-12-22T00:00:00.000Z');
  assert.deepEqual(addManagerArchiveEntry([entry], entry), [entry]);
  assert.deepEqual(normalizeManagerArchive([entry, entry]), [entry]);
});
