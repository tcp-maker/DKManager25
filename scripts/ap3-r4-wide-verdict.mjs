import fs from 'node:fs';
import assert from 'node:assert/strict';
import {evaluateCareer,parseRows} from './ap3-material-metrics.mjs';
const [file,variant,divisionText,strategy,seed]=process.argv.slice(2);
const fee=120,mode='A120',division=Number(divisionText);
assert.ok(['5A','5D'].includes(variant));
assert.ok([0,1,2,3].includes(division));
assert.ok(['cautious','balanced','aggressive'].includes(strategy));
assert.equal(seed,'ap3-r3r4-wide-diagnostic-01');
const policy=strategy==='aggressive'?'legacy':'expand';
const reserveEnabled=variant==='5D',mediaEnabled=variant==='5D';
const ref={club:['FC København','AaB','Næstved BK','FC Helsingør'][division]};
const rows=parseRows(fs.readFileSync(file,'utf8'));
const r=rows.find(x=>x.result)?.result;
assert.ok(r,'no terminal result; see raw log');
assert.equal(r.seed,seed);assert.equal(r.division,['Superliga','1. division','2. division','3. division'][division]);
assert.equal(r.strategy,strategy);assert.equal(r.stadiumPolicy,policy);assert.equal(r.club,ref.club);
const evalResult=evaluateCareer(rows,{historical:true});
const charges=rows.filter(x=>x.kind==='AP3-R4-dynamic-charge-v1');
assert.equal(charges.length,r.weeks);
assert.equal(new Set(charges.map(c=>c.season+':'+c.week)).size,charges.length);
const ledgers=rows.filter(x=>x.kind==='AP3-season-ledger-v1');
const baseCapacity=[3000,1800,1000,500][division];
for(const c of charges){
 assert.equal(c.mode,mode);assert.equal(c.fee,fee);assert.equal(c.referenceCapacity,baseCapacity);
 assert.equal(c.attendance,c.home?Math.min(c.fans,c.capacity):0);
 assert.equal(c.extra,Math.max(0,c.attendance-baseCapacity)*fee);
 assert.equal(c.posted,c.baselineOperations+c.extra);
 assert.equal(c.variant,variant);
 const expectedMedia=({'Superliga':90000,'1. division':75000,'2. division':mediaEnabled?80000:60000,'3. division':80000})[c.actualLeague];
 assert.ok(expectedMedia!==undefined);assert.equal(c.media,expectedMedia);
}
for(const l of ledgers){
 assert.equal(l.byCategory['expense:operations'],charges.filter(c=>c.season===l.season).reduce((a,c)=>a+c.posted,0),'actual operation ledger reconciliation');
 assert.equal(l.byCategory['income:media_income'],charges.filter(c=>c.season===l.season).reduce((a,c)=>a+c.media,0),'actual media ledger reconciliation');
}
const summaries=rows.filter(x=>x.kind==='AP3-R4-factorial-guard-summary');
assert.equal(summaries.length,1);const guard=summaries[0];
assert.equal(guard.variant,variant);assert.equal(guard.reserveEnabled,reserveEnabled);assert.equal(guard.mediaEnabled,mediaEnabled);
const guardKeys=['player','facility','stadium'];
for(const k of guardKeys){
 assert.ok(Number.isInteger(guard.counts[k+'Evaluations'])&&Number.isInteger(guard.counts[k+'Rejected']));
 assert.ok(guard.counts[k+'Evaluations']>=guard.counts[k+'Rejected']&&guard.counts[k+'Rejected']>=0);
 if(!reserveEnabled)assert.equal(guard.counts[k+'Evaluations'],0);
}
const guardEvaluations=guardKeys.reduce((n,k)=>n+guard.counts[k+'Evaluations'],0);
// Guard exposure is recorded separately; cautious/aggressive player ranking remains unchanged.
const d2Weeks=charges.filter(c=>c.actualLeague==='2. division').length;
const capex=ledgers.reduce((a,l)=>a+(l.byCategory['expense:stadium_upgrade']??0),0);
const expansionOccurred=charges.some(c=>c.capacity>baseCapacity);
const chargedWeeks=charges.filter(c=>c.extra>0).length;
const exposureComplete=expansionOccurred&&capex>0&&(mode==='A120'?chargedWeeks>0:chargedWeeks===0);

const report={kind:'AP3-R4-wide-diagnostic-v1',variant,mode,reserveEnabled,mediaEnabled,strategy,guardEvaluations,guardCounts:guard.counts,d2Weeks,mediaEffectExposed:mediaEnabled&&d2Weeks>0,division,seed,club:r.club,policy,exposureComplete,capex,technicalEvidence:'verified',materialDiagnostic:evalResult.status,
  status:r.status,season:r.season,weeks:r.weeks,cash:r.cash,minCash:r.minCash,negativeWeeks:r.negativeWeeks,maxConsecutiveNegative:r.liquidityDiagnostic.maxConsecutiveNegative,finalDebt:r.finalDebt,
  stadium:r.stadium,baseCapacity,expansionOccurred,chargedWeeks,totalExtra:charges.reduce((n,c)=>n+c.extra,0),
  annual:ledgers.map(l=>({season:l.season,cash:l.closingCash,capacity:l.stadiumCapacity,extra:charges.filter(c=>c.season===l.season).reduce((n,c)=>n+c.extra,0)})),windows:evalResult.windows,B3:evalResult.B3,
  note:'new wider diagnostic seed, not frozen acceptance seed; optional expansion/guard/media exposure reported, legitimate aggressive bankruptcy separately classified; green job indicates valid evidence only'};
fs.writeFileSync('diagnostic-verdict.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({...report,annual:undefined,windows:undefined}));

if(!exposureComplete)console.log('OBSERVATION: no verified stadium expansion/charge exposure; not evidence of B5 dynamic exposure');
