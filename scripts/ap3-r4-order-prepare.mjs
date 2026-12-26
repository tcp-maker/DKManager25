import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const arm=process.argv[2];
assert.ok(['T1','T2','T3','T4'].includes(arm),'unknown diagnostic arm');
const base=arm==='T4'?'C3':'G3';
const economicalXI=['T1','T3'].includes(arm), optionalReserve=['T2','T3'].includes(arm), stadiumPriority=arm==='T4';
execFileSync(process.execPath,['scripts/ap3-r4-behaviour-prepare.mjs',base],{stdio:'inherit'});
const path='scripts/economy-stress.ts';
let stress=fs.readFileSync(path,'utf8');
const replace=(s,a,b)=>{assert.equal(s.split(a).length,2,'unexpected anchor '+a);return s.replace(a,()=>b)};
if(economicalXI)stress=replace(stress,
".sort((a,b)=>(strategy==='balancedYouth'||strategy==='balanced')&&squad().length<11",
".sort((a,b)=>(strategy==='balancedYouth'||strategy==='balanced'||strategy==='aggressive')&&squad().length<11");
stress=replace(stress,'  const sustainablePurchase=(candidate:Player)=>{',
`  const orderAudits={optionalReserveChecks:0,optionalReserveRejected:0,stadiumPriorityChecks:0,stadiumPriorityRejected:0};
  const sustainablePurchase=(candidate:Player)=>{
    const optional=Object.keys(state.squad.players).length>=11;
    if(${optionalReserve}&&strategy==='aggressive'&&optional){
      const f=getWeekForecast(state);
      const d=projectedReserve({cash:state.budget,price:price(candidate),averageWeekIncome:f.averageWeekIncome,
        averageWeekNet:f.averageWeekNet,interestCost:f.interestCost,principalRepayment:f.principalRepayment,
        extraWeeklyCost:estimateWeeklySalary(candidate),fixedReserve:profile.reserve});
      orderAudits.optionalReserveChecks++;
      if(!d.allowed){orderAudits.optionalReserveRejected++;return false;}
    }
    // A real, currently affordable 500-seat investment receives priority only over OPTIONAL purchases.
    // The existing 3m reserve, legal emergency purchases, stadium action and capacity-demand rule are unchanged.
    if(${stadiumPriority}&&strategy==='cautious'&&optional&&state.fanCount>state.stadiumCapacity&&state.budget-500000>=profile.reserve){
      orderAudits.stadiumPriorityChecks++;
      if(state.budget-price(candidate)-500000<profile.reserve){orderAudits.stadiumPriorityRejected++;return false;}
    }`);
stress=replace(stress,"  console.log(JSON.stringify({kind:'AP3-R4-factorial-guard-summary',",
`  console.log(JSON.stringify({kind:'AP3-R3R4-order-summary-v1',arm:'${arm}',base:'${base}',economicalXI:${economicalXI},optionalReserve:${optionalReserve},stadiumPriority:${stadiumPriority},counts:orderAudits}));
  console.log(JSON.stringify({kind:'AP3-R4-factorial-guard-summary',`);
fs.writeFileSync(path,stress);
let verdict=fs.readFileSync('scripts/ap3-r4-behaviour-verdict-runtime.mjs','utf8');
verdict=replace(verdict,"const report={kind:'AP3-R3-behaviour-diagnostic-v1',",
`const ordering=rows.filter(x=>x.kind==='AP3-R3R4-order-summary-v1');assert.equal(ordering.length,1);const order=ordering[0];
assert.equal(order.arm,'${arm}');assert.equal(order.base,'${base}');assert.equal(order.economicalXI,${economicalXI});
assert.equal(order.optionalReserve,${optionalReserve});assert.equal(order.stadiumPriority,${stadiumPriority});
for(const k of ['optionalReserve','stadiumPriority']){
 const checks=order.counts[k+'Checks'],rejected=order.counts[k+'Rejected'];
 assert.ok(Number.isInteger(checks)&&Number.isInteger(rejected)&&checks>=rejected&&rejected>=0);
 if(!order[k])assert.equal(checks,0);
}
const report={kind:'AP3-R3R4-order-diagnostic-v1',testArm:'${arm}',order,`);
fs.writeFileSync('scripts/ap3-r4-order-verdict-runtime.mjs',verdict);
console.log(JSON.stringify({kind:'AP3-R3R4-order-prepare-v1',arm,base,economicalXI,optionalReserve,stadiumPriority,scope:'temporary test-manager behaviour only; 5A and frozen metrics unchanged'}));
