import fs from 'node:fs';
import assert from 'node:assert/strict';
import {parseRows} from './ap3-material-metrics.mjs';
import {report} from './ap3-r4-cup-scope-report-runtime.mjs';
import {arms,seed,fee,referenceCapacity,validateCupRows} from './ap3-r4-cup-scope.mjs';
const [log,strategy,divisionArg]=process.argv.slice(2),division=Number(divisionArg);
assert.ok(Object.hasOwn(arms,strategy)&&[0,3].includes(division));
const baseline=JSON.parse(fs.readFileSync(new URL('./ap3-r4-cup-scope-baseline.json',import.meta.url),'utf8'));
assert.equal(baseline.seed,seed);assert.equal(baseline.fee,fee);assert.equal(baseline.chargeReferenceCapacity,referenceCapacity);
const matches=baseline.cases.filter(c=>c.division===division&&c.strategy===strategy);assert.equal(matches.length,1);const ref=matches[0];
assert.equal(ref.arm,arms[strategy]);assert.equal(ref.weeks,440);
const rows=parseRows(fs.readFileSync(log,'utf8')),v=JSON.parse(fs.readFileSync('diagnostic-verdict.json','utf8'));
assert.equal(v.chargeReferenceCapacity,referenceCapacity);
const p=report(rows,v,arms[strategy],strategy,division);
assert.deepEqual(p.profile,ref.profile);
const r=rows.find(x=>x.result).result;
const cup=validateCupRows(rows,r);
const windows=p.windows.map(w=>{
  const old=ref.windows.find(x=>x.end===w.end);
  assert.ok(old);
  return {end:w.end,B1:w.B1,baselineB1:old.B1,B2:w.B2,baselineB2:old.B2,
    deltaB1:Number.isFinite(w.B1?.actual)?w.B1.actual-old.B1.actual:null,
    deltaB2:Number.isFinite(w.B2?.actual)?w.B2.actual-old.B2.actual:null};
});
const out={...p,kind:'AP3-R4-cup-scope-diagnostic-v1',cup,reference:ref,comparison:{cashDelta:p.cash-ref.cash,stadiumDelta:p.stadium-ref.stadium,minimumCashDelta:p.minCash-ref.minCash,pointsPerLeagueMatchDelta:p.sporting.pointsPerLeagueMatch-ref.pointsPerLeagueMatch,cupPlayedDelta:cup.played-ref.cupPlayed,cupRevenueDelta:cup.totalTickets-ref.cupRevenue,leagueChargeDelta:p.totalExtra-ref.totalLeagueMarginalCharge,windows},
  note:'One-factor diagnostic. Cup cost is actual nonordinary cash outflow, not B1/B2 ordinary expense. Report exposure and material balance separately; no product acceptance.'};
fs.writeFileSync('cup-scope-verdict.json',JSON.stringify(out,null,2));
console.log(JSON.stringify({...out,annual:undefined,seasonalDecomposition:undefined,windowDecomposition:undefined,sporting:{...out.sporting,leaguePath:undefined,annualRetirement:undefined,seasonOpeningRecruitment:undefined}}));
