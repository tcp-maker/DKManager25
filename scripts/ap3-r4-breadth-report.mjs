import fs from 'node:fs';
import assert from 'node:assert/strict';
import {parseRows,manifest} from './ap3-material-metrics.mjs';
import {requireIdentity,validateCupRows,policies,managerArms} from './ap3-r4-breadth.mjs';
const [log,strategy,divisionArg,scope]=process.argv.slice(2),division=Number(divisionArg);
const rows=parseRows(fs.readFileSync(log,'utf8'));
const identity=requireIdentity(rows,strategy,division,scope);
const v=JSON.parse(fs.readFileSync('diagnostic-verdict.json','utf8'));
assert.equal(v.strategy,strategy);assert.equal(v.division,division);assert.equal(v.variant,'5A');assert.equal(v.mode,'A120');assert.equal(v.policy,policies[strategy]);assert.equal(v.chargeReferenceCapacity,500);
const result=rows.filter(x=>x.result);assert.equal(result.length,1);const r=result[0].result;
assert.equal(r.seed,identity.seed);assert.equal(r.strategy,strategy);assert.equal(r.stadiumPolicy,identity.policy);assert.equal(r.recoveryMode,'cost-reduction');assert.equal(r.r2Recruitment,'position');
assert.equal(r.weeks,r.win+r.draw+r.loss);assert.equal(r.weeks,r.r2Balance.leagueKickoffs);assert.ok(r.r2Balance.minimumStarters>=4&&r.r2Balance.minimumStarters<=11);
const cup=validateCupRows(rows,r,scope);
// Underlying prudent verifier retains exact GT10.4 rules, expanded only
// to the two missing founding divisions. Y3 verifier retains prior
// G3/T3/X1/Y3 identity and all lifecycle/guard checks.
let p=v;
if(strategy!=='aggressive'){
 const {report}=await import('./ap3-r4-cup-scope-report-runtime.mjs');
 p=report(rows,v,managerArms[strategy],strategy,division);
 assert.deepEqual(p.profile,identity.profile);
}else{
 assert.equal(v.comparisonArm,'Y3');assert.deepEqual(v.profile.profile,identity.profile);
 assert.equal(v.retest.arm,'Y3');assert.equal(v.lifecycleArm,'X1');assert.equal(v.testArm,'T3');
 assert.ok(v.windows.every(w=>(w.B1?.status===undefined||w.B1.status==='N/A')&&(w.B2?.status===undefined||w.B2.status==='N/A')),'aggressive B1/B2 must remain observation only');
 // Match each actual Y3 staff decision (including fallback) to existing reserve policy.
 const staff=rows.filter(x=>x.kind==='AP3-R3-D3-staffing-v1');
 for(const s of staff){
   assert.equal(s.reserve,identity.profile.reserve);
   assert.deepEqual(s.options.map(o=>o.level).sort((a,b)=>a-b),[0,1,2,3,4,5]);
   const valid=s.options.filter(o=>s.cash+22*o.averageWeekNet>=s.reserve).sort((a,b)=>b.level-a.level);
   const chosen=valid[0]??s.options.find(o=>o.level===0);
   assert.equal(s.choice.level,chosen.level);assert.equal(s.choice.projectedCash,s.cash+22*chosen.averageWeekNet);assert.equal(s.choice.fallback,valid.length===0);
 }
 const steps=rows.filter(x=>x.kind==='AP3-R3R4-D3-step-v1');
 for(const s of steps)assert.ok(s.newCapacity===s.oldCapacity+500&&s.cost===500000&&s.netChange>0);
}
assert.equal(v.B3.actual,cup.maxNegativeStreak);assert.equal(v.B3.max,strategy==='aggressive'?manifest.thresholds.B3.aggressiveMaxNegativeWeeks:manifest.thresholds.B3.prudentMaxNegativeWeeks);
const annual=rows.filter(x=>x.kind==='AP3-season-ledger-v1').sort((a,b)=>a.season-b.season);
const sporting={win:r.win,draw:r.draw,loss:r.loss,pointsPerLeagueMatch:(3*r.win+r.draw)/r.weeks,finalDivision:r.finalDivision,promotions:r.promotions,relegations:r.relegations,championships:r.championships,cupTitles:r.cupTitles,fans:r.fans,finalSquad:r.players,stadium:r.stadium,leaguePath:r.leaguePath};
const storage=rows.filter(x=>x.storageRecovery===true);assert.equal(storage.length,1);
const runtime=parseRows(fs.readFileSync('runtime-patch.log','utf8')).filter(x=>x.kind==='AP3-R4-breadth-prepare-v1');assert.equal(runtime.length,1);
for(const k of ['manager','strategy','scope','fee','referenceCapacity','seed','policy','profile'])assert.deepEqual(runtime[0][k],identity[k]);
const out={kind:'AP3-R4-breadth-diagnostic-v1',identity,division,technicalEvidence:'verified',materialDiagnostic:p.materialDiagnostic,status:r.status,season:r.season,weeks:r.weeks,cash:r.cash,minCash:r.minCash,negativeWeeks:r.negativeWeeks,finalDebt:r.finalDebt,stadium:r.stadium,cup,B3:v.B3,windows:v.windows,annual,sporting,r2:r.r2Balance,storage:storage[0],sourceHashes:runtime[0].sourceHashes,sharedSourceHashes:runtime[0].sharedSourceHashes,protectedHashes:runtime[0].hashes,
  note:'Diagnostic only. Material balance, scope exposure and technical evidence are separate. Legitimate aggressive bankruptcy may be a valid terminal outcome, not a passing liquidity result by itself.'};
fs.writeFileSync('breadth-verdict.json',JSON.stringify(out,null,2));
console.log(JSON.stringify({...out,annual:undefined,sporting:{...out.sporting,leaguePath:undefined}}));
