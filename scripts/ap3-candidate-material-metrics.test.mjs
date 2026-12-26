import assert from 'node:assert/strict';
import {test} from 'node:test';
import {balance,annualAmounts,economicWindow,liquidity,payback,manifest,evaluateCareer} from './ap3-candidate-material-metrics.mjs';
function ledger(season,I,E,closing=1000,extra={}){
  return {season,week:22,openingCash:closing-(I-E),closingCash:closing,cashDelta:I-E,ledgerNet:I-E,deltaVsSeasonLabel:0,debt:0,byCategory:{'income:sponsor':I,'expense:wages':E},...extra};
}
test('balance neutral / signed / invalid',()=>{
  assert.equal(balance(100,100),0);
  assert.equal(balance(110,90),0.1);
  assert.equal(balance(95,105),-0.05);
  assert.equal(balance(0,0),null);
  assert.equal(balance(-1,1),null);
});
test('category ledger excludes one-off financing from ordinary balance but reconciles all cash',()=>{
  const row=ledger(1,100,100,1000,{openingCash:900,cashDelta:100,ledgerNet:100,byCategory:{'income:sponsor':100,'expense:wages':100,'income:loan':110,'expense:interest':10}});
  assert.deepEqual(annualAmounts(row),{I:100,E:100,wages:100,ledgerNet:100,loan:110,principal:0});
});
test('ledger tampering and missing evidence never pass',()=>{
  assert.throws(()=>annualAmounts(ledger(1,100,100,100,{cashDelta:1})),/ledger mismatch/);
  assert.throws(()=>annualAmounts(ledger(1,100,100,100,{byCategory:{'income:unknown':100}})),/unknown/);
  assert.throws(()=>annualAmounts(ledger(1,0,0)),/missing/);
  assert.throws(()=>annualAmounts(ledger(1,100,100,100,{debt:NaN})),/invalid/);
});
test('balanced lower and upper inclusive boundaries / one unit outside',()=>{
  const w=(I,E)=>economicWindow([1,2,3,4,5].map(s=>ledger(s,I,E,E)), 'balanced',5);
  assert.equal(w(95,105).B1.status,'PASS');
  assert.equal(w(94,106).B1.status,'FAIL');
  assert.equal(w(110,90).B1.status,'PASS');
  assert.equal(w(111,89).B1.status,'FAIL');
});
test('cautious upper boundary and zero, negative rejected',()=>{
  const w=(I,E)=>economicWindow([1,2,3,4,5].map(s=>ledger(s,I,E,E)), 'cautious',5);
  assert.equal(w(115,85).B1.status,'PASS');
  assert.equal(w(116,84).B1.status,'FAIL');
  assert.equal(w(100,100).B1.status,'PASS');
  assert.equal(w(99,101).B1.status,'FAIL');
});
test('reserve boundaries per club, denominator last complete year',()=>{
  const w=(cash)=>economicWindow([1,2,3,4,5].map(s=>ledger(s,100,100,cash)), 'balanced',5);
  assert.equal(w(25).B2.status,'PASS');
  assert.equal(w(24).B2.status,'FAIL');
  assert.equal(w(300).B2.status,'PASS');
  assert.equal(w(301).B2.status,'FAIL');
});
test('five unique annual observations required',()=>{
  assert.equal(economicWindow([1,2,3,4,4].map(s=>ledger(s,100,100)), 'balanced',5).status,'INCOMPLETE');
  assert.equal(economicWindow([1,2,3,4].map(s=>ledger(s,100,100)), 'aggressive',5,{requireAll:false}).status,'N/A');
});
test('liquidity limits, not automatic bankruptcy target',()=>{
  const l=(strategy,w)=>liquidity({strategy,liquidityDiagnostic:{maxConsecutiveNegative:w}}).status;
  assert.equal(l('balanced',22),'PASS');
  assert.equal(l('balanced',23),'FAIL');
  assert.equal(l('cautious',undefined),'INCOMPLETE');
  assert.equal(l('aggressive',44),'PASS');
  assert.equal(l('aggressive',45),'FAIL');
});
test('stadium payback inclusive boundaries and adverse outcomes',()=>{
  assert.equal(payback(1200,600,1).status,'PASS');
  assert.equal(payback(1200,150,1).status,'PASS');
  assert.equal(payback(1200,601,1).status,'FAIL');
  assert.equal(payback(1200,149,1).status,'FAIL');
  assert.equal(payback(1200,400,.5).status,'PASS');
  assert.equal(payback(1200,100,.5).status,'PASS');
  assert.equal(payback(1200,401,.5).status,'FAIL');
  assert.equal(payback(1200,99,.5).status,'FAIL');
  assert.equal(payback(1200,0,1).status,'FAIL');
  assert.equal(payback(1200,-1,0).status,'PASS');
  assert.equal(payback(1200,1,0).status,'FAIL');
  assert.equal(payback(1200,1,.25).status,'OBSERVATION');
  assert.equal(payback(0,1,1).status,'INCOMPLETE');
});
test('planned matrix sizes and distinct stage seeds',()=>{
  const m=manifest.plannedMatrices;
  assert.equal(m.economy.divisions.length*m.economy.strategies.length*m.economy.seeds.length,36);
  assert.equal(m.stadium.divisions.length*m.stadium.policies.length*m.stadium.seeds.length,36);
  assert.equal(m.H5.divisions.length*m.H5.strategies.length*m.H5.horizons.length,36);
  assert.equal(m.P10.divisions.length*m.P10.strategies.length,12);
  assert.equal(Object.values(m).reduce((a,v)=>a+v.count,0),120);
  assert.equal(new Set([...m.economy.seeds,m.H5.seed,m.P10.seed]).size,5);
});
test('new career requires frozen seed and rejects missing independent evidence',()=>{
  const expected={division:0,strategy:'balanced',seed:manifest.plannedMatrices.economy.seeds[0],stadiumPolicy:'legacy'};
  const r={division:'Superliga',club:'Example',strategy:expected.strategy,seed:expected.seed,stadiumPolicy:'legacy',status:'complete',season:20,weeks:440,cash:100,finalDebt:0,r2Recruitment:'position',recoveryMode:'reference',liquidityDiagnostic:{maxConsecutiveNegative:0},r2Balance:{leagueKickoffs:440,minimumStarters:11,naturalGapWeeks:0}};
  const l=Array.from({length:20},(_,i)=>({...ledger(i+1,100,100,100),kind:'AP3-season-ledger-v1'}));
  const evidence=[...l,{storageRecovery:true,independentMemoryReference:true,activeSaveReadable:true,committedSavePoints:2,verifiedCommittedSavePoints:2,primaryWriteCompletions:2},{regression:'browser-save-history-backup-restore-reset',status:'passed'},{result:r}];
  assert.equal(evaluateCareer(evidence,{expected}).status,'PASS');
  assert.throws(()=>evaluateCareer(evidence,{expected:{...expected,seed:'historical'}}),/not a frozen/);
  assert.throws(()=>evaluateCareer(evidence.filter(x=>!x.storageRecovery),{expected}),/storage evidence/);
  assert.throws(()=>evaluateCareer(evidence.filter(x=>x.season!==4),{expected}),/ledger/);
  assert.throws(()=>evaluateCareer(evidence.map(x=>x.result?{result:{...r,status:'partial'}}:x),{expected}),/career status/);
});
test('cup operations is a real one-off debit without changing ordinary B1/B2 denominator',()=>{
  const row=ledger(1,100,100,980,{openingCash:1000,cashDelta:-20,ledgerNet:-20,byCategory:{'income:sponsor':100,'expense:wages':100,'expense:cup_operations':20}});
  assert.deepEqual(annualAmounts(row),{I:100,E:100,wages:100,ledgerNet:-20,loan:0,principal:0});
  assert.throws(()=>annualAmounts({...row,byCategory:{...row.byCategory,'expense:cup_operations':21}}),/ledger mismatch/);
  assert.throws(()=>annualAmounts({...row,byCategory:{...row.byCategory,'income:cup_operations':20}}),/unknown/);
});
