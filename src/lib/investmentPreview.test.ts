import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createNewClubGameState } from '../context/GameContext';
import { LEAGUES } from '../data/leagues';
import { getInvestmentOptions } from './investmentPreview';

it('shows existing first-upgrade prices and weekly maintenance without changing the state', () => {
  const state = createNewClubGameState(LEAGUES[0].teams[0]);
  const before = JSON.stringify(state);
  const options = getInvestmentOptions(state);
  assert.equal(options.training.cost, 750000);
  assert.equal(options.medical.cost, 600000);
  assert.equal(options.training.weeklyExtraCost, 3000);
  assert.equal(options.medical.weeklyExtraCost, 2000);
  assert.equal(options.stadium.cost, 2500000);
  assert.equal(options.academy.currentWeeklyCost, 0);
  assert.equal(options.academy.nextWeeklyCost, 10000);
  assert.equal(JSON.stringify(state), before);
});

it('does not offer a facility or academy upgrade beyond maximum level', () => {
  const base = createNewClubGameState(LEAGUES[0].teams[0]);
  const state = { ...base, trainingFacilityLevel: 5, medicalFacilityLevel: 5,
    academy: { ...base.academy, level: 5 as const } };
  const options = getInvestmentOptions(state);
  assert.equal(options.training.available, false);
  assert.equal(options.training.cost, null);
  assert.equal(options.medical.available, false);
  assert.equal(options.medical.cost, null);
  assert.equal(options.academy.nextWeeklyCost, null);
});

it('reports investment affordability using cash without treating borrowing capacity as cash', () => {
  const base = createNewClubGameState(LEAGUES[0].teams[0]);
  const options = getInvestmentOptions({ ...base, budget: 650000 });
  assert.equal(options.training.affordable, false);
  assert.equal(options.medical.affordable, true);
  assert.equal(options.stadium.affordable, false);
});
