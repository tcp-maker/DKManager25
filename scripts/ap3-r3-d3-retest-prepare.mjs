import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const arm=process.argv[2];assert.ok(['Y1','Y2','Y3'].includes(arm));
const stadium=['Y1','Y3'].includes(arm),staffing=['Y2','Y3'].includes(arm);
execFileSync(process.execPath,['scripts/ap3-r3-lifecycle-prepare.mjs','X1'],{stdio:'inherit'});
const path='scripts/economy-stress.ts';let stress=fs.readFileSync(path,'utf8');
const replace=(s,a,b)=>{assert.equal(s.split(a).length,2,'unexpected anchor '+a);return s.replace(a,()=>b)};
stress=replace(stress,"import assert from 'node:assert/strict';",
"import assert from 'node:assert/strict';\nimport {isViableStadiumStep,canPreserveStadiumStep,selectAffordableStaffing} from './ap3-r3-d3-retest.mjs';");
stress=replace(stress,'  const orderAudits={',
`  const d3Audits={stadiumChecks:0,stadiumEligible:0,stadiumEarmarkChecks:0,stadiumEarmarkRejected:0,stadiumExpansions:0,staffingChoices:0,staffingReduced:0,staffingFallback:0};
  const proposedStadium=()=>{
    const cost=500000;
    const before=getWeekForecast(state);
    const after=getWeekForecast(state,{stadiumCapacity:state.stadiumCapacity+500,cash:state.budget-cost,stadiumBookValue:state.economy.stadiumBookValue+cost});
    return {cost,netChange:after.averageWeekNet-before.averageWeekNet,eligible:isViableStadiumStep({cash:state.budget,reserve:profile.reserve,demand:state.fanCount,capacity:state.stadiumCapacity,stepCost:cost,netChange:after.averageWeekNet-before.averageWeekNet})};
  };
  const orderAudits={`);
if(stadium){
 stress=replace(stress,'if(!d.allowed){orderAudits.optionalReserveRejected++;return false;}',
 `if(!d.allowed){orderAudits.optionalReserveRejected++;return false;}
      const step=proposedStadium();
      if(step.eligible){
        d3Audits.stadiumEarmarkChecks++;
        if(!canPreserveStadiumStep({cash:state.budget,purchaseCost:price(candidate),required:d.required,stepCost:step.cost})){d3Audits.stadiumEarmarkRejected++;return false;}
      }`);
}
const staffingAnchor='      action(()=>actions.setCoachLevel(profile.coach));\n      action(()=>actions.setAcademyLevel(profile.academy));';
const earlyStadium=stadium?`      // Test-manager alternative: demand-led, positive-margin 500-seat step ahead of optional facilities.
      const step=proposedStadium();
      d3Audits.stadiumChecks++;
      if(step.eligible){
        d3Audits.stadiumEligible++;
        const oldCapacity=state.stadiumCapacity, oldCash=state.budget;
        actions=mount(state);
        assert.equal(action(()=>actions.changeStadium('expand',500)),null);
        assert.equal(state.stadiumCapacity,oldCapacity+500);
        assert.equal(state.budget,oldCash-step.cost);
        d3Audits.stadiumExpansions++;
        console.log(JSON.stringify({kind:'AP3-R3R4-D3-step-v1',season:state.season,week:state.week,oldCapacity,newCapacity:state.stadiumCapacity,cost:step.cost,netChange:step.netChange}));
      }
`:'';
stress=replace(stress,staffingAnchor,earlyStadium+(staffing?'      // Staffing choice is deferred until actual optional capital decisions have settled.':staffingAnchor));
if(stadium){
 const a='      // AP3-U2: compare stadium decisions under identical career seeds.';
 const b="    }\n    if(isGameOver(state))break;\n    if(recoveryMode==='cost-reduction'&&state.budget<0){";
 assert.equal(stress.split(a).length,2);assert.equal(stress.split(b).length,2);
 const start=stress.indexOf(a),end=stress.indexOf(b,start);
 assert.ok(end>start&&stress.slice(start,end).includes("action(()=>actions.upgradeStadium())")&&stress.slice(start,end).includes("actions.changeStadium('expand',500)"));
 stress=stress.slice(0,start)+'      // Alternative stadium decision already made before optional facilities.\n'+stress.slice(end);
}
if(staffing){
 stress=replace(stress,"    }\n    if(isGameOver(state))break;\n    if(recoveryMode==='cost-reduction'&&state.budget<0){",
 `      // Highest permitted equal coach/academy level affordable under the actual 22-week forecast.
      // No balance criterion is changed; if all choices fail, choose zero and log unmet reserve.
      const levels=[5,4,3,2,1,0] as const;
      const options=levels.filter(level=>level<=profile.coach&&level<=profile.academy).map(level=>({level,averageWeekNet:getWeekForecast(state,{coachLevel:level,academyLevel:level}).averageWeekNet}));
      const choice=selectAffordableStaffing(options,state.budget,profile.reserve);
      const level=choice.level as 0|1|2|3|4|5;
      d3Audits.staffingChoices++;
      if(level<Math.min(profile.coach,profile.academy))d3Audits.staffingReduced++;
      if(choice.fallback)d3Audits.staffingFallback++;
      console.log(JSON.stringify({kind:'AP3-R3-D3-staffing-v1',season:state.season,week:state.week,options,cash:state.budget,reserve:profile.reserve,choice}));
      assert.equal(action(()=>actions.setCoachLevel(level)),null);
      assert.equal(action(()=>actions.setAcademyLevel(level)),null);
      assert.equal(state.coachLevel,level);
      assert.equal(state.academy.level,level);
    }
    if(isGameOver(state))break;
    if(recoveryMode==='cost-reduction'&&state.budget<0){`);
}
stress=replace(stress,"  console.log(JSON.stringify({kind:'AP3-R2R3-lifecycle-summary-v1',",
`  console.log(JSON.stringify({kind:'AP3-R3R4-D3-retest-summary-v1',arm:'${arm}',base:'X1',stadium:${stadium},staffing:${staffing},counts:d3Audits}));
  console.log(JSON.stringify({kind:'AP3-R2R3-lifecycle-summary-v1',`);
fs.writeFileSync(path,stress);
let verdict=fs.readFileSync('scripts/ap3-r3-lifecycle-verdict-runtime.mjs','utf8');
verdict=replace(verdict,"const report={kind:'AP3-R2R3-lifecycle-diagnostic-v1',",
`const gs=rows.filter(x=>x.kind==='AP3-R3R4-D3-retest-summary-v1');assert.equal(gs.length,1);const retest=gs[0];
assert.equal(retest.arm,'${arm}');assert.equal(retest.base,'X1');assert.equal(retest.stadium,${stadium});assert.equal(retest.staffing,${staffing});
const g=retest.counts;
assert.ok(g.stadiumChecks>=g.stadiumEligible&&g.stadiumEligible===g.stadiumExpansions&&g.stadiumEarmarkChecks>=g.stadiumEarmarkRejected&&g.staffingChoices>=g.staffingReduced&&g.staffingChoices>=g.staffingFallback);
assert.equal(rows.filter(x=>x.kind==='AP3-R3R4-D3-step-v1').length,g.stadiumExpansions);
assert.equal(rows.filter(x=>x.kind==='AP3-R3-D3-staffing-v1').length,g.staffingChoices);
if(!retest.stadium)assert.equal(g.stadiumChecks+g.stadiumEarmarkChecks+g.stadiumExpansions,0);
if(!retest.staffing)assert.equal(g.staffingChoices,0);
const report={kind:'AP3-R3R4-D3-retest-diagnostic-v1',retestArm:'${arm}',retest,`);
fs.writeFileSync('scripts/ap3-r3-d3-retest-verdict-runtime.mjs',verdict);
console.log(JSON.stringify({kind:'AP3-R3R4-D3-retest-prepare-v1',arm,base:'X1',stadium,staffing,scope:'temporary diagnostic manager only; fixed product rates and acceptance criteria'}));
