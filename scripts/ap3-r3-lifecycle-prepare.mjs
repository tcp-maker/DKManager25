import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const arm=process.argv[2];assert.ok(['X1','X2','X3'].includes(arm));
const lifetimeRank=['X1','X3'].includes(arm), retirementReserve=['X2','X3'].includes(arm);
execFileSync(process.execPath,['scripts/ap3-r4-order-prepare.mjs','T3'],{stdio:'inherit'});
const path='scripts/economy-stress.ts';let stress=fs.readFileSync(path,'utf8');
const replace=(s,a,b)=>{assert.equal(s.split(a).length,2,'unexpected anchor '+a);return s.replace(a,()=>b)};
stress=replace(stress,"import assert from 'node:assert/strict';",
"import assert from 'node:assert/strict';\nimport {RETIREMENT_AGE} from '../src/lib/academyRules';\nimport {annualizedRecruitmentCost,replacementProvision} from './ap3-r3-lifecycle.mjs';");
if(lifetimeRank)stress=replace(stress,"?price(a)-price(b)||estimateWeeklySalary(a)-estimateWeeklySalary(b)||a.id.localeCompare(b.id)",
"?annualizedRecruitmentCost(price(a),estimateWeeklySalary(a),a.age,RETIREMENT_AGE)-annualizedRecruitmentCost(price(b),estimateWeeklySalary(b),b.age,RETIREMENT_AGE)||price(a)-price(b)||a.id.localeCompare(b.id)");
stress=replace(stress,'  const orderAudits={',
`  const lifecycleAudits={checks:0,rejected:0,positiveProvision:0,unpriced:0,peakProvision:0};
  const lifecycleInvestmentAllowed=(cost:number,required:number,candidate?:Player)=>{
    if(!${retirementReserve})return true;
    const project=(p:Player)=>({id:p.id,position:p.position,age:p.age,price:price(p)});
    const owned=Object.values(state.squad.players).map(project);
    if(candidate)owned.push(project(candidate));
    const provision=replacementProvision(owned,Object.values(state.transferMarket).map(project),RETIREMENT_AGE,lineupTargets,2);
    lifecycleAudits.checks++;
    if(provision.cost>0)lifecycleAudits.positiveProvision++;
    if(provision.unpriced>0)lifecycleAudits.unpriced++;
    lifecycleAudits.peakProvision=Math.max(lifecycleAudits.peakProvision,provision.cost);
    const allowed=provision.unpriced===0&&state.budget-cost>=required+provision.cost;
    if(!allowed)lifecycleAudits.rejected++;
    return allowed;
  };
  const orderAudits={`);
stress=replace(stress,'if(!d.allowed){orderAudits.optionalReserveRejected++;return false;}',
'if(!d.allowed){orderAudits.optionalReserveRejected++;return false;}\n      if(!lifecycleInvestmentAllowed(price(candidate),d.required,candidate))return false;');
if(retirementReserve){
 stress=replace(stress,'state.budget-cost>=profile.reserve&&guardOptional(\'facility\',cost,',
 "state.budget-cost>=profile.reserve&&lifecycleInvestmentAllowed(cost,profile.reserve)&&guardOptional('facility',cost,");
 stress=replace(stress,'if(state.budget-STADIUM_UPGRADE_COST>=profile.reserve&&',
 'if(state.budget-STADIUM_UPGRADE_COST>=profile.reserve&&lifecycleInvestmentAllowed(STADIUM_UPGRADE_COST,profile.reserve)&&');
}
stress=replace(stress,"  console.log(JSON.stringify({kind:'AP3-R3R4-order-summary-v1',",
`  console.log(JSON.stringify({kind:'AP3-R2R3-lifecycle-summary-v1',arm:'${arm}',retirementAge:RETIREMENT_AGE,lifetimeRank:${lifetimeRank},retirementReserve:${retirementReserve},horizon:2,counts:lifecycleAudits}));
  console.log(JSON.stringify({kind:'AP3-R3R4-order-summary-v1',`);
fs.writeFileSync(path,stress);
let verdict=fs.readFileSync('scripts/ap3-r4-order-verdict-runtime.mjs','utf8');
verdict=replace(verdict,"const report={kind:'AP3-R3R4-order-diagnostic-v1',",
`const life=rows.filter(x=>x.kind==='AP3-R2R3-lifecycle-summary-v1');assert.equal(life.length,1);const lifecycle=life[0];
assert.equal(lifecycle.arm,'${arm}');assert.equal(lifecycle.retirementAge,40);assert.equal(lifecycle.lifetimeRank,${lifetimeRank});assert.equal(lifecycle.retirementReserve,${retirementReserve});
assert.equal(lifecycle.horizon,2);const lc=lifecycle.counts;
assert.ok(lc.checks>=lc.rejected&&lc.checks>=lc.positiveProvision&&lc.checks>=lc.unpriced&&lc.peakProvision>=0);
if(!lifecycle.retirementReserve)assert.equal(lc.checks,0);
const report={kind:'AP3-R2R3-lifecycle-diagnostic-v1',lifecycleArm:'${arm}',lifecycle,`);
fs.writeFileSync('scripts/ap3-r3-lifecycle-verdict-runtime.mjs',verdict);
console.log(JSON.stringify({kind:'AP3-R2R3-lifecycle-prepare-v1',arm,lifetimeRank,retirementReserve,base:'T3',scope:'temporary diagnostic manager only; no altered product rules or thresholds'}));
