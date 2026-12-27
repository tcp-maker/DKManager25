import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calculateClubSolvency, calculateLoanOffer } from '../lib/economy';

// AP2.1: deterministic, isolated stress trajectories. No production saves are touched.
const squadValue = 7_000_000;
const stadiumBookValue = 3_000_000;
const solvency = (cash: number, debt: number) =>
  calculateClubSolvency(cash, squadValue, stadiumBookValue, debt);

describe('AP2.1 economic stress trajectories', () => {
  it('keeps a solvent club alive over 20 seasons with positive weekly net', () => {
    let cash = 2_000_000;
    for (let week = 0; week < 440; week++) {
      cash += 10_000;
      const result = solvency(cash, 0);
      assert.equal(result.isBankrupt, false, `week ${week + 1}`);
      assert.equal(result.equity, cash + squadValue + stadiumBookValue);
    }
  });

  it('does not declare bankruptcy before the exact negative 50 percent asset boundary', () => {
    const gross = squadValue + stadiumBookValue;
    assert.equal(solvency(-gross - gross / 2 + 1, 0).isBankrupt, false);
    assert.equal(solvency(-gross - gross / 2, 0).isBankrupt, true);
    assert.equal(solvency(-gross - gross / 2 - 1, 0).isBankrupt, true);
  });

  it('detects the first bankrupt week of a persistently loss-making club', () => {
    let cash = 0;
    let firstBankruptWeek: number | null = null;
    for (let week = 1; week <= 22; week++) {
      cash -= 1_000_000;
      const status = solvency(cash, 0);
      if (status.isBankrupt && firstBankruptWeek === null) firstBankruptWeek = week;
      if (week < 15) assert.equal(status.isBankrupt, false);
      if (week >= 15) assert.equal(status.isBankrupt, true);
    }
    assert.equal(firstBankruptWeek, 15);
  });

  it('distinguishes indebtedness from cash and blocks further borrowing after equity collapses', () => {
    const cash = 1_000_000;
    const debt = 17_000_000;
    const status = solvency(cash, debt);
    assert.equal(status.isBankrupt, true);
    assert.equal(status.equity, -6_000_000);
    assert.equal(calculateLoanOffer({ cash, debt, squadValue, stadiumBookValue }).amount, 0);
  });

  it('recognizes recovery before bankruptcy, without retroactively erasing a bankruptcy', () => {
    let cash = -14_000_000;
    assert.equal(solvency(cash, 0).isBankrupt, false);
    for (let week = 1; week <= 10; week++) {
      cash += 500_000;
      assert.equal(solvency(cash, 0).isBankrupt, false);
    }
    assert.equal(cash, -9_000_000);
    assert.equal(solvency(cash, 0).equity, 1_000_000);
    // Bankruptcy is a persistent game-state flag; a pure solvency calculation
    // must not be used to clear it after it has already been recorded.
  });
});

