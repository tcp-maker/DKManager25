import fs from 'node:fs';
import assert from 'node:assert/strict';
import {evaluateCareer,parseRows} from './ap3-material-metrics.mjs';
const refs={
 '2:ap3-balance-02':{club:'Næstved BK',cash:107184350,stadium:8500,fans:7890,players:14},
 '3:ap3-balance-01':{club:'FC Helsingør',cash:119732950,stadium:10500,fans:9510,players:15},
 '3:ap3-balance-02':{club:'FC Helsingør',cash:132750755,stadium:10500,fans:9540,players:15},
 '3:ap3-balance-03':{club:'FC Helsingør',cash:133160750,stadium:10500,fans:9750,players:15},
};
const [file,variant,divisionText,seed]=process.argv.slice(2);
const fee=120,mode='A120',division=Number(divisionText);
assert.ok(['5A','5B','5C','5D'].includes(variant));
const reserveEnabled=['5B','5D'].includes(variant),mediaEnabled=['5C','5D'].includes(variant);
const ref=refs[division+':'+seed];assert.ok(ref,'no approved diagnostic scenario');
const rows=parseRows(fs.readFileSync(file,'utf8'));
const r=rows.find(x=>x.result)?.result;
assert.ok(r,'no terminal result; see raw log');
assert.equal(r.seed,seed);assert.equal(r.division,['Superliga','1. division','2. division','3. division'][division]);
assert.equal(r.strategy,'balanced');assert.equal(r.stadiumPolicy,'expand');assert.equal(r.club,ref.club);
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
if(reserveEnabled)assert.ok(guardEvaluations>0,'missing reserve exposure');
const d2Weeks=charges.filter(c=>c.actualLeague==='2. division').length;
if(variant==='5A'){
 const baseline={
   '2:ap3-balance-02':[45912750,8000,7000000,78483600],
   '3:ap3-balance-01':[4997528,4500,4000000,41580000],
   '3:ap3-balance-02':[8801242,5500,5000000,49500000],
   '3:ap3-balance-03':[8731392,4500,4000000,46200000],
 }[division+':'+seed];
 assert.deepEqual([r.cash,r.stadium,ledgers.reduce((a,l)=>a+(l.byCategory['expense:stadium_upgrade']??0),0),charges.reduce((n,c)=>n+c.extra,0)],baseline,'5A historical A120 expansion baseline mismatch');
}

// New matched expand-policy diagnostic. Legacy-policy terminal numbers are not expected here.
const capex=ledgers.reduce((a,l)=>a+(l.byCategory['expense:stadium_upgrade']??0),0);
const expansionOccurred=charges.some(c=>c.capacity>baseCapacity);
const chargedWeeks=charges.filter(c=>c.extra>0).length;
const exposureComplete=expansionOccurred&&capex>0&&(mode==='A120'?chargedWeeks>0:chargedWeeks===0);

const report={kind:'AP3-R4-factorial-diagnostic-v1',variant,mode,reserveEnabled,mediaEnabled,guardEvaluations,guardCounts:guard.counts,d2Weeks,mediaEffectExposed:mediaEnabled&&d2Weeks>0,division,seed,club:r.club,policy:'expand',exposureComplete,capex,technicalEvidence:'verified',materialDiagnostic:evalResult.status,
  status:r.status,season:r.season,weeks:r.weeks,cash:r.cash,minCash:r.minCash,negativeWeeks:r.negativeWeeks,maxConsecutiveNegative:r.liquidityDiagnostic.maxConsecutiveNegative,finalDebt:r.finalDebt,
  stadium:r.stadium,baseCapacity,expansionOccurred,chargedWeeks,totalExtra:charges.reduce((n,c)=>n+c.extra,0),
  annual:ledgers.map(l=>({season:l.season,cash:l.closingCash,capacity:l.stadiumCapacity,extra:charges.filter(c=>c.season===l.season).reduce((n,c)=>n+c.extra,0)})),windows:evalResult.windows,B3:evalResult.B3,
  note:'A120 2x2 diagnostic only; reused seeds; expansion exposure required; optional guard/media exposure recorded; green job is evidence, not material acceptance'};
fs.writeFileSync('diagnostic-verdict.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({...report,annual:undefined,windows:undefined}));

if(!exposureComplete){console.error('INCOMPLETE: actual expansion and alternative marginal cost exposure required');process.exitCode=1;}
