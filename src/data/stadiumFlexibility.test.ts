import assert from 'node:assert/strict';
import { it } from 'node:test';
import { calculateStadiumChange, getStartingStadiumCapacity, STADIUM_CAPACITY_STEPS } from '../lib/economy';

it('AP3-U2 assigns starting stadium capacity by founding division', () => {
  assert.equal(getStartingStadiumCapacity('Superliga'), 3000);
  assert.equal(getStartingStadiumCapacity('1. division'), 1800);
  assert.equal(getStartingStadiumCapacity('2. division'), 1000);
  assert.equal(getStartingStadiumCapacity('3. division'), 500);
  assert.equal(getStartingStadiumCapacity('unknown'), 3000);
});

it('AP3-U2 prices each permitted expansion and reduction consistently', () => {
  for (const seats of STADIUM_CAPACITY_STEPS) {
    assert.deepEqual(calculateStadiumChange(5500, 'expand', seats), {
      nextCapacity: 5500 + seats, cost: seats * 1000, seats, direction: 'expand',
    });
    assert.deepEqual(calculateStadiumChange(5500, 'reduce', seats), {
      nextCapacity: 5500 - seats, cost: seats * 100, seats, direction: 'reduce',
    });
  }
});

it('AP3-U2 rejects reductions below 500 and invalid seat increments', () => {
  assert.equal(calculateStadiumChange(500, 'reduce', 500), null);
  assert.equal(calculateStadiumChange(1000, 'reduce', 1000), null);
  assert.equal(calculateStadiumChange(1000, 'reduce', 500)?.nextCapacity, 500);
  assert.equal(calculateStadiumChange(1000, 'expand', 750), null);
  assert.equal(calculateStadiumChange(-1, 'expand', 500), null);
});
