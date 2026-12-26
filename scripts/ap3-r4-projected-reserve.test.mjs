import assert from 'node:assert/strict';
import {test} from 'node:test';
import {projectedReserve} from './ap3-r4-projected-reserve.mjs';
const m={cash:3000000,price:500000,averageWeekIncome:400000,averageWeekNet:10000,fixedReserve:2000000};
test('fixed reserve remains and equality is accepted',()=>{
  const r=projectedReserve(m);assert.equal(r.annualOrdinaryExpense,8580000);assert.equal(r.required,2145000);assert.equal(r.allowed,true);
  assert.equal(projectedReserve({...m,cash:2645000}).allowed,true);
  assert.equal(projectedReserve({...m,cash:2644999}).allowed,false);
  assert.equal(projectedReserve({...m,averageWeekIncome:100000,averageWeekNet:10000}).required,2000000);
});
test('expected losses and extra wage are charged once; interest/principal removed only from ordinary denominator',()=>{
  const r=projectedReserve({...m,averageWeekNet:-20000,extraWeeklyCost:10000,interestCost:5000,principalRepayment:5000});
  assert.equal(r.annualOrdinaryExpense,9240000);assert.equal(r.projected22WeekLoss,660000);assert.equal(r.required,2970000);assert.equal(r.allowed,false);
});
test('invalid inputs never silently pass',()=>assert.throws(()=>projectedReserve({...m,cash:NaN})));
