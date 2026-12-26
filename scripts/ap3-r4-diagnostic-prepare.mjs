// TEST ONLY: applies a single uncommitted forecast experiment to a CI checkout.
// Baseline/variant use otherwise identical product code, stress manager and seeds.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const mode=process.argv[2];
if(!['reference','A120'].includes(mode))throw Error('reference | A120 required');
const fee=mode==='A120'?120:0;
const e='src/lib/economy.ts',s='scripts/economy-stress.ts';
const blob=p=>execFileSync('git',['hash-object',p],{encoding:'utf8'}).trim();
if(blob(e)!=='3a02e6ab5613aa99f015573d098dc848ba6a1897'||blob(s)!=='83b8c61c5e5ba81e2aa22e09a6ea2dc001fa134e')
  throw Error('experiment requires exact previously verified source and stress hashes');
const replace=(text,old,next)=>{
  if(text.split(old).length!==2)throw Error('unexpected number of patch anchors: '+old);
  return text.replace(old,()=>next);
};
if(fee){
  let code=fs.readFileSync(e,'utf8');
  code=replace(code,'  const operationsCost = calculateWeeklyOperationsCost(selectedClub, fanCount, stadiumCapacity);',
`  // AP3-R4 temporary DIAGNOSTIC model A120; never committed to product source.
  const referenceCapacity = selectedClub ? getStartingStadiumCapacity(getTeamById(selectedClub.id)?.league ?? selectedClub.league) : stadiumCapacity;
  const marginalLeagueAttendanceCost = selectedClub ? Math.max(0, Math.min(fanCount, stadiumCapacity) - referenceCapacity) * ${fee} : 0;
  const actualMarginalCost = isHome ? marginalLeagueAttendanceCost : 0;
  const operationsCost = calculateWeeklyOperationsCost(selectedClub, fanCount, stadiumCapacity) + actualMarginalCost;`);
  code=replace(code,'averageWeekNet:averageWeekIncome-expenses,','averageWeekNet:averageWeekIncome-expenses+actualMarginalCost-marginalLeagueAttendanceCost*LEAGUE_HOME_SHARE,');
  fs.writeFileSync(e,code);
}
let stress=fs.readFileSync(s,'utf8');
stress=replace(stress,'estimateWeeklySalary, STADIUM_UPGRADE_COST }','estimateWeeklySalary, STADIUM_UPGRADE_COST, calculateWeeklyOperationsCost }');
stress=replace(stress,'    const oldIds=Object.keys(state.squad.players);',
`    // independent check, based on the observed league gate and the ORIGINAL start capacity.
    const diagnosticCapacity=state.stadiumCapacity, diagnosticFans=state.fanCount;
    const diagnosticFanGate=Math.min(diagnosticCapacity,diagnosticFans);
    const diagnosticBaseOp=calculateWeeklyOperationsCost(state.selectedClub,diagnosticFans,diagnosticCapacity);
    const diagnosticExtra=fixture.isHome?Math.max(0,diagnosticFanGate-initial.stadiumCapacity)*${fee}:0;
    assert.equal(forecast.operationsCost,diagnosticBaseOp+diagnosticExtra,'R4 diagnostic charge / forecast mismatch '+key);
    const oldIds=Object.keys(state.squad.players);`);
stress=replace(stress,"    assert.equal(posted.filter(t=>t.category==='operations').length,1);",
`    assert.equal(posted.filter(t=>t.category==='operations').length,1);
    assert.equal(posted.find(t=>t.category==='operations')?.amount,diagnosticBaseOp+diagnosticExtra,'R4 diagnostic actual charge mismatch '+key);
    console.log(JSON.stringify({kind:'AP3-R4-dynamic-charge-v1',mode:'${mode}',season,week,club:club.name,home:fixture.isHome,
       fans:diagnosticFans,capacity:diagnosticCapacity,referenceCapacity:initial.stadiumCapacity,attendance:fixture.isHome?diagnosticFanGate:0,
       fee:${fee},baselineOperations:diagnosticBaseOp,extra:diagnosticExtra,posted:posted.find(t=>t.category==='operations')?.amount}));`);
fs.writeFileSync(s,stress);
console.log(JSON.stringify({kind:'AP3-R4-runtime-patch',mode,fee,originalEconomy:'3a02e6ab5613aa99f015573d098dc848ba6a1897',actualEconomy:blob(e),originalStress:'83b8c61c5e5ba81e2aa22e09a6ea2dc001fa134e',actualStress:blob(s)}));
