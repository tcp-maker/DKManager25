import fs from 'node:fs';
import assert from 'node:assert/strict';
import {evaluateCareer,parseRows} from './ap3-material-metrics.mjs';
const refs={
 '2:ap3-balance-02':{club:'Næstved BK',cash:107184350,stadium:8500,fans:7890,players:14},
 '3:ap3-balance-01':{club:'FC Helsingør',cash:119732950,stadium:10500,fans:9510,players:15},
 '3:ap3-balance-02':{club:'FC Helsingør',cash:132750755,stadium:10500,fans:9540,players:15},
 '3:ap3-balance-03':{club:'FC Helsingør',cash:133160750,stadium:10500,fans:9750,players:15},
};
const [file,mode,divisionText,seed]=process.argv.slice(2);
const fee=mode==='A120'?120:0,division=Number(divisionText);
assert.ok(['reference','A120'].includes(mode));
const ref=refs[division+':'+seed];assert.ok(ref,'no approved diagnostic scenario');
const rows=parseRows(fs.readFileSync(file,'utf8'));
const r=rows.find(x=>x.result)?.result;
assert.ok(r,'no terminal result; see raw log');
assert.equal(r.seed,seed);assert.equal(r.division,['Superliga','1. division','2. division','3. division'][division]);
assert.equal(r.strategy,'balanced');assert.equal(r.stadiumPolicy,'legacy');assert.equal(r.club,ref.club);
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
}
for(const l of ledgers)assert.equal(l.byCategory['expense:operations'],charges.filter(c=>c.season===l.season).reduce((a,c)=>a+c.posted,0),'actual operation ledger reconciliation');
if(mode==='reference'){
 assert.equal(r.status,'complete');assert.equal(r.weeks,440);assert.equal(r.finalDebt,0);assert.equal(r.negativeWeeks,0);
 for(const [k,v] of Object.entries(ref))assert.equal(r[k],v,'reference replay mismatch: '+k);
}
const report={kind:'AP3-R4-matched-diagnostic-v1',mode,division,seed,club:r.club,technicalEvidence:'verified',materialDiagnostic:evalResult.status,
  status:r.status,season:r.season,weeks:r.weeks,cash:r.cash,minCash:r.minCash,negativeWeeks:r.negativeWeeks,maxConsecutiveNegative:r.liquidityDiagnostic.maxConsecutiveNegative,finalDebt:r.finalDebt,
  stadium:r.stadium,baseCapacity,expansionOccurred:charges.some(c=>c.capacity>baseCapacity),chargedWeeks:charges.filter(c=>c.extra>0).length,totalExtra:charges.reduce((n,c)=>n+c.extra,0),
  annual:ledgers.map(l=>({season:l.season,cash:l.closingCash,capacity:l.stadiumCapacity,extra:charges.filter(c=>c.season===l.season).reduce((n,c)=>n+c.extra,0)})),windows:evalResult.windows,B3:evalResult.B3,
  note:'reused matched seeds, diagnostic only; not AP3 acceptance, not promotion to production; green run means valid evidence not material balance'};
fs.writeFileSync('diagnostic-verdict.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({...report,annual:undefined,windows:undefined}));
