import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const variant=process.argv[2];
if(!['5A','5B','5C','5D'].includes(variant))throw Error('unknown frozen variant');
const reserve=['5B','5D'].includes(variant),media=['5C','5D'].includes(variant);
execFileSync(process.execPath,['scripts/ap3-r4-diagnostic-prepare.mjs','A120'],{stdio:'inherit'});
const e='src/lib/economy.ts',s='scripts/economy-stress.ts';
const replace=(text,old,next)=>{
 if(text.split(old).length!==2)throw Error('unexpected patch anchor: '+old);
 return text.replace(old,()=>next);
};
if(media){
 let code=fs.readFileSync(e,'utf8');
 code=replace(code,`  '2. division': {
    sponsorBase: 28000,
    mediaIncome: 60000,`,`  '2. division': {
    sponsorBase: 28000,
    // AP3 diagnostic only: isolate the D3→D2 media inversion, no new approved rate.
    mediaIncome: 80000,`);
 fs.writeFileSync(e,code);
}
let stress=fs.readFileSync(s,'utf8');
stress=replace(stress,"import assert from 'node:assert/strict';","import assert from 'node:assert/strict';\nimport {projectedReserve} from './ap3-r4-projected-reserve.mjs';");
stress=replace(stress,'  const sustainablePurchase=(candidate:Player)=>{',
`  const diagnosticReserveCounts={playerEvaluations:0,playerRejected:0,facilityEvaluations:0,facilityRejected:0,stadiumEvaluations:0,stadiumRejected:0};
  const guardOptional=(kind:'player'|'facility'|'stadium',cost:number,forecast:ReturnType<typeof getWeekForecast>,extraWeeklyCost=0)=>{
    if(!${reserve})return true;
    const d=projectedReserve({cash:state.budget,price:cost,averageWeekIncome:forecast.averageWeekIncome,
      averageWeekNet:forecast.averageWeekNet,interestCost:forecast.interestCost,principalRepayment:forecast.principalRepayment,
      extraWeeklyCost,fixedReserve:profile.reserve});
    diagnosticReserveCounts[kind+'Evaluations']++;
    if(!d.allowed)diagnosticReserveCounts[kind+'Rejected']++;
    if(kind!=='player')console.log(JSON.stringify({kind:'AP3-R4-forward-reserve-decision',variant:'${variant}',asset:kind,club:club.name,season:state.season,week:state.week,cost,...d}));
    return d.allowed;
  };
  const sustainablePurchase=(candidate:Player)=>{`);
stress=replace(stress,"    const wages=Object.values(state.squad.players).reduce((sum,p)=>sum+estimateWeeklySalary(p),0);\n    return referenceSustainablePurchase",
`    const wages=Object.values(state.squad.players).reduce((sum,p)=>sum+estimateWeeklySalary(p),0);
    // Emergency <XI continues under all ORIGINAL requirements; this added guard only applies to optional recruitment.
    if(Object.keys(state.squad.players).length>=11&&!guardOptional('player',price(candidate),forecast,estimateWeeklySalary(candidate)))return false;
    return referenceSustainablePurchase`);
stress=replace(stress,'if(level<profile.facility&&cost!==null&&state.budget-cost>=profile.reserve){',
`if(level<profile.facility&&cost!==null&&state.budget-cost>=profile.reserve&&guardOptional('facility',cost,getWeekForecast(state,
          which==='training'?{trainingFacilityLevel:level+1}:{medicalFacilityLevel:level+1}))){`);
stress=replace(stress,"}else if(demand>capacity&&state.budget-500000>=profile.reserve){",
`}else if(demand>capacity&&state.budget-500000>=profile.reserve&&guardOptional('stadium',500000,getWeekForecast(state,{stadiumCapacity:capacity+500}))){`);
stress=replace(stress,'    const diagnosticCapacity=state.stadiumCapacity, diagnosticFans=state.fanCount;',
'    const diagnosticCapacity=state.stadiumCapacity, diagnosticFans=state.fanCount;\n    const diagnosticActualLeague=state.selectedClub?.league, diagnosticMedia=forecast.mediaIncome;');
stress=replace(stress,"    assert.equal(posted.find(t=>t.category==='operations')?.amount,diagnosticBaseOp+diagnosticExtra,'R4 diagnostic actual charge mismatch '+key);",
`    assert.equal(posted.find(t=>t.category==='operations')?.amount,diagnosticBaseOp+diagnosticExtra,'R4 diagnostic actual charge mismatch '+key);
    assert.equal(posted.find(t=>t.category==='media_income')?.amount,diagnosticMedia,'media actual weekly posting mismatch '+key);`);
stress=replace(stress,'fee:120,baselineOperations:diagnosticBaseOp,extra:diagnosticExtra,posted:',
'fee:120,variant:"'+variant+'",actualLeague:diagnosticActualLeague,media:diagnosticMedia,baselineOperations:diagnosticBaseOp,extra:diagnosticExtra,posted:');
stress=replace(stress,'  return {club:club.name,division:LEAGUES[division].name,strategy,status:',
`  console.log(JSON.stringify({kind:'AP3-R4-factorial-guard-summary',variant:'${variant}',reserveEnabled:${reserve},mediaEnabled:${media},counts:diagnosticReserveCounts}));
  return {club:club.name,division:LEAGUES[division].name,strategy,status:`);
fs.writeFileSync(s,stress);
console.log(JSON.stringify({kind:'AP3-R4-factorial-patch',variant,reserve,media,scope:'temporary CI worktree only; A120 in all arms',mediaD2:media?80000:60000}));
