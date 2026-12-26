import assert from 'node:assert/strict';
import {test} from 'node:test';
import {referenceNeedsPosition,experimentNeedsPosition,referenceSustainablePurchase,experimentReserveOnly,type PurchaseEvidence} from './ap3-r2-policy.ts';

const market={naturalGK:true,price:200_000,cash:10_067_100,reserve:2_000_000,sustainable:true};
const canAttempt=(guard:boolean,m:typeof market)=>guard && m.naturalGK && m.price<=m.cash && m.cash-m.price>=m.reserve && m.sustainable;

test('A1.1 at target: reference skips missing natural GK; counterfactual admits eligible recruit',()=>{
  assert.equal(canAttempt(referenceNeedsPosition(0,1,13,13),market),false);
  assert.equal(canAttempt(experimentNeedsPosition(0,1,13,13,20),market),true);
});
test('A1.2 below target: identical positive control',()=>{
  assert.equal(referenceNeedsPosition(0,1,12,13),true);
  assert.equal(experimentNeedsPosition(0,1,12,13,20),true);
});
test('A1.3 covered chain: no extra keeper; no expansion of a merely underweight chain at target',()=>{
  assert.equal(experimentNeedsPosition(1,1,13,13,20),false);
  assert.equal(experimentNeedsPosition(1,4,13,13,20),false);
});
test('A1.4 capacity still binds',()=>assert.equal(experimentNeedsPosition(0,1,20,20,20),false));
test('A1.5 market and independent affordability constraints still bind',()=>{
  const guard=experimentNeedsPosition(0,1,13,13,20);
  for(const m of [{...market,naturalGK:false},{...market,cash:1},{...market,cash:2_100_000},{...market,sustainable:false}])
    assert.equal(canAttempt(guard,m),false);
});

const fixture:PurchaseEvidence={cash:1_167_842,price:100_000,wages:41_000,candidateWage:1_000,
  averageWeekIncome:50_000,weeklyNet:-10_000,headcount:10,candidateAge:22,reserve:2_000_000};
test('A2.1 below reserve but above independently retained 26-week runway',()=>{
  assert.ok(fixture.cash-fixture.price>=26*(fixture.candidateWage-fixture.weeklyNet));
  assert.equal(referenceSustainablePurchase(fixture),false);
  assert.equal(experimentReserveOnly(fixture),true);
});
test('A2.2 historical cash/net/headcount reference: candidate wage can independently exhaust runway',()=>{
  // Historical FC Helsingør state: 1,167,842 cash; -37,800 weekly net; 10 players.
  // Candidate price/wage are hypothetical, not recovered historical market evidence.
  const cheap={...fixture,weeklyNet:-37_800};
  const costly={...cheap,candidateWage:7_000};
  assert.equal(referenceSustainablePurchase(cheap),false);
  assert.equal(experimentReserveOnly(cheap),true);
  assert.equal(referenceSustainablePurchase(costly),false);
  assert.equal(experimentReserveOnly(costly),false);
});
test('A2.3 running losses remain binding even with no fixed reserve',()=>{
  const p={...fixture,weeklyNet:-100_000};
  assert.equal(referenceSustainablePurchase(p),false);
  assert.equal(experimentReserveOnly(p),false);
});
test('A2.4 no negative cash after purchase',()=>{
  assert.equal(experimentReserveOnly({...fixture,price:fixture.cash+1}),false);
});
test('A2.5 emergency exception does not open for age >=35 or headcount >=11',()=>{
  for(const p of [{...fixture,headcount:11},{...fixture,candidateAge:35}]){
    assert.equal(referenceSustainablePurchase(p),false);
    assert.equal(experimentReserveOnly(p),false);
  }
});
test('A2.6 normal wage pass unchanged, and ample reserve + runway pass unchanged',()=>{
  for(const p of [{...fixture,wages:30_000},{...fixture,cash:4_000_000}]){
    assert.equal(referenceSustainablePurchase(p),true);
    assert.equal(experimentReserveOnly(p),true);
  }
});
