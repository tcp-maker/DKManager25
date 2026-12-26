import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {seed,fee,referenceCapacity,replaceOnce as R,adaptMetrics} from './ap3-r4-cup-scope.mjs';
import {profiles,policies,managerArms,scopes,patchScope,validatePlan} from './ap3-r4-breadth.mjs';
const [strategy,scope]=process.argv.slice(2);assert.ok(Object.hasOwn(profiles,strategy));assert.ok(scopes.includes(scope));validatePlan();
const hash=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const protectedPaths=['scripts/ap3-material-manifest-v1.json','scripts/ap3-material-metrics.mjs','src/lib/academyRules.ts'];
const hashes=Object.fromEntries(protectedPaths.map(p=>[p,hash(p)]));
const read=p=>fs.readFileSync(p,'utf8'),write=(p,s)=>fs.writeFileSync(p,s);
// Preserve each previous manager recipe. In Y3 apply the same common500
// correction used in GT10.2 before comparing the two scopes.
if(strategy==='aggressive'){
  execFileSync(process.execPath,['scripts/ap3-r3-independent-prepare.mjs','Y3'],{stdio:'inherit'});
  const p='src/lib/economy.ts';
  write(p,R(read(p),'const referenceCapacity = selectedClub ? getStartingStadiumCapacity(getTeamById(selectedClub.id)?.league ?? selectedClub.league) : stadiumCapacity;',
    'const referenceCapacity = selectedClub ? 500 : stadiumCapacity;'));
  const st='scripts/economy-stress.ts';let raw=read(st);
  raw=R(raw,'Math.max(0,diagnosticFanGate-initial.stadiumCapacity)*120','Math.max(0,diagnosticFanGate-500)*120');
  raw=R(raw,'referenceCapacity:initial.stadiumCapacity,attendance:','referenceCapacity:500,foundingCapacity:initial.stadiumCapacity,attendance:');
  write(st,raw);
  const old='scripts/ap3-r3-independent-verdict-runtime.mjs';let v=read(old);
  v=R(v,'const baseCapacity=[3000,1800,1000,500][division];','const baseCapacity=[3000,1800,1000,500][division];\nconst chargeReferenceCapacity=500;');
  v=R(v,'assert.equal(c.referenceCapacity,baseCapacity);','assert.equal(c.referenceCapacity,chargeReferenceCapacity);assert.equal(c.foundingCapacity,baseCapacity);');
  v=R(v,'Math.max(0,c.attendance-baseCapacity)*fee','Math.max(0,c.attendance-chargeReferenceCapacity)*fee');
  v=R(v,'stadium:r.stadium,baseCapacity,expansionOccurred,','stadium:r.stadium,baseCapacity,chargeReferenceCapacity,expansionOccurred,');
  write('scripts/ap3-r4-breadth-y3-common500-verdict-runtime.mjs',v);
}else{
  execFileSync(process.execPath,[strategy==='cautious'?'scripts/ap3-r3-staff-headroom-prepare.mjs':'scripts/ap3-r4-common-reference-prepare.mjs'],{stdio:'inherit'});
}
const ep='src/lib/economy.ts';let e=read(ep);
e=R(e,'const cupTicketRevenue = isCompletedCupHomeMatch(cupRecord, selectedClub?.id) ? homeTicketRevenue : 0;',
'const cupTicketRevenue = isCompletedCupHomeMatch(cupRecord, selectedClub?.id) ? homeTicketRevenue : 0;\n  const cupOperationsCost = isCompletedCupHomeMatch(cupRecord, selectedClub?.id) ? marginalLeagueAttendanceCost : 0;');
e=R(e,'const expenses = totalWageBill + operationsCost + facilityMaintenance','const expenses = totalWageBill + operationsCost + cupOperationsCost + facilityMaintenance');
e=R(e,'averageWeekNet:averageWeekIncome-expenses+actualMarginalCost-marginalLeagueAttendanceCost*LEAGUE_HOME_SHARE,','averageWeekNet:averageWeekIncome-expenses+cupOperationsCost+actualMarginalCost-marginalLeagueAttendanceCost*LEAGUE_HOME_SHARE,');
e=R(e,'totalWageBill, operationsCost, trainingMaintenance,','totalWageBill, operationsCost, cupOperationsCost, trainingMaintenance,');write(ep,e);
const tp='src/types/economy.ts';let t=read(tp);
t=R(t,"  | 'cup_ticket_sales'","  | 'cup_ticket_sales'\n  | 'cup_operations'");
t=R(t,"  cup_ticket_sales: 'Billetsalg · pokal',","  cup_ticket_sales: 'Billetsalg · pokal',\n  cup_operations: 'Pokaldrift (diagnostisk)',");write(tp,t);
const cp='src/context/GameContext.tsx';let c=read(cp);
c=R(c,"  'cup_ticket_sales',\n  'cup_prize',","  'cup_ticket_sales',\n  'cup_operations',\n  'cup_prize',");
c=R(c,'totalWageBill, operationsCost, trainingMaintenance,','totalWageBill, operationsCost, cupOperationsCost, trainingMaintenance,');
c=R(c,"      if (cupRecord && isCompletedCupHomeMatch(cupRecord, prev.selectedClub.id))\n        addOperatingTransaction('income','cup_ticket_sales',cupTicketRevenue,`Billetindtægter fra pokalhjemmekamp · ${CUP_ROUND_NAMES[cupRecord.round]}`);",
"      if (cupRecord && isCompletedCupHomeMatch(cupRecord, prev.selectedClub.id)) {\n        addOperatingTransaction('income','cup_ticket_sales',cupTicketRevenue,`Billetindtægter fra pokalhjemmekamp · ${CUP_ROUND_NAMES[cupRecord.round]}`);\n        addOperatingTransaction('expense','cup_operations',cupOperationsCost,`Marginal pokaldrift (diagnostisk) · ${CUP_ROUND_NAMES[cupRecord.round]}`);\n      }");
assert.ok(!c.split('const OPERATING_TRANSACTION_CATEGORIES')[1].split(']);')[0].includes('cup_operations'));write(cp,c);
const ui='src/components/EconomyView.tsx';write(ui,R(read(ui),"['Klub- og stadiondrift', -forecast.operationsCost],","['Klub- og stadiondrift', -forecast.operationsCost], ['Pokaldrift (diagnostisk)', -forecast.cupOperationsCost],"));
const sp='scripts/economy-stress.ts';let s=read(sp);
s=R(s,'getCurrentCupRecord, getMatchTacticalSetup,','getCurrentCupRecord, getUnsettledCupRecord, getMatchTacticalSetup,');
s=R(s,'const weeklyRecurringExpenses=forecast.expenses-forecast.principalRepayment;','const weeklyRecurringExpenses=forecast.expenses-forecast.principalRepayment-forecast.cupOperationsCost;');
s=R(s,'    const diagnosticExtra=fixture.isHome?Math.max(0,diagnosticFanGate-500)*120:0;',`    const diagnosticExtra=fixture.isHome?Math.max(0,diagnosticFanGate-500)*120:0;
    const diagnosticCupRecord=getCurrentCupRecord(state);
    assert.equal(getUnsettledCupRecord(state),diagnosticCupRecord,'cup already settled '+key);
    const diagnosticCupHome=Boolean(diagnosticCupRecord&&diagnosticCupRecord.isUserMatch&&diagnosticCupRecord.homeTeamId===club.id&&[diagnosticCupRecord.homeTeamId,diagnosticCupRecord.awayTeamId].includes(diagnosticCupRecord.winnerId)&&Number.isInteger(diagnosticCupRecord.round)&&diagnosticCupRecord.round>=0&&diagnosticCupRecord.round<6);
    const diagnosticCupGate=diagnosticCupHome?diagnosticFanGate:0;
    const diagnosticCupCharge=Math.max(0,diagnosticCupGate-500)*120;
    const diagnosticOpeningCash=state.budget;
    assert.equal(forecast.cupOperationsCost,diagnosticCupCharge,'cup marginal forecast '+key);
    assert.equal(forecast.cupTicketRevenue,diagnosticCupGate*150,'cup ticket forecast '+key);`);
s=R(s,"    console.log(JSON.stringify({kind:'AP3-R4-dynamic-charge-v1',",`    const diagnosticCupExpenses=posted.filter(t=>t.category==='cup_operations'),diagnosticCupTickets=posted.filter(t=>t.category==='cup_ticket_sales');
    assert.equal(diagnosticCupExpenses.length,Number(diagnosticCupHome));
    assert.equal(diagnosticCupTickets.length,Number(diagnosticCupHome));
    assert.ok(diagnosticCupExpenses.every(t=>t.type==='expense'&&t.amount===diagnosticCupCharge));
    assert.ok(diagnosticCupTickets.every(t=>t.type==='income'&&t.amount===diagnosticCupGate*150));
    console.log(JSON.stringify({kind:'AP3-R4-cup-scope-charge-v1',season,week,club:club.name,clubId:club.id,leagueHome:fixture.isHome,
       fans:diagnosticFans,capacity:diagnosticCapacity,referenceCapacity:500,fee:120,record:diagnosticCupRecord?{fixtureId:diagnosticCupRecord.fixtureId,season:diagnosticCupRecord.season,week:diagnosticCupRecord.week,round:diagnosticCupRecord.round,homeTeamId:diagnosticCupRecord.homeTeamId,awayTeamId:diagnosticCupRecord.awayTeamId,winnerId:diagnosticCupRecord.winnerId,isUserMatch:diagnosticCupRecord.isUserMatch}:null,cupHome:diagnosticCupHome,
       attendance:diagnosticCupGate,charge:diagnosticCupCharge,ticketRevenue:diagnosticCupGate*150,postedCount:diagnosticCupExpenses.length,
       postedCharge:diagnosticCupExpenses.reduce((n,t)=>n+t.amount,0),ticketCount:diagnosticCupTickets.length,postedTickets:diagnosticCupTickets.reduce((n,t)=>n+t.amount,0),
       beforeCash:diagnosticOpeningCash,afterCash:state.budget,forecastNet:forecast.net}));
    console.log(JSON.stringify({kind:'AP3-R4-dynamic-charge-v1',`);write(sp,s);
// Up to this point broad candidate preparation uses the exact GT10.4
// cup-scope patch, with the older Y3 manager in the aggressive cells.
// Both arms share instrumentation: only the cost and actual expense
// posting are disabled in the league-only control.
const sharedSourceHashes=Object.fromEntries([ep,cp,sp,tp,ui].map(p=>[p,hash(p)]));
const patched=patchScope({economy:read(ep),context:read(cp),stress:read(sp)},scope);
write(ep,patched.economy);write(cp,patched.context);write(sp,patched.stress);
const identity={kind:'AP3-R4-breadth-identity-v1',manager:managerArms[strategy],strategy,scope,fee,referenceCapacity,seed,policy:policies[strategy],profile:profiles[strategy]};
let stress=read(sp);
stress=R(stress,"  const recoveryMode=process.env.AP3_RECOVERY_MODE??'reference';",
  "  const recoveryMode=process.env.AP3_RECOVERY_MODE??'reference';\n  assert.equal(stadiumPolicy,'"+policies[strategy]+"');\n  console.log("+JSON.stringify(JSON.stringify(identity))+");");
write(sp,stress);
const newMetrics='./ap3-r4-cup-scope-metrics-runtime.mjs';
const metricSource=strategy==='aggressive'?'ap3-r4-behaviour-metrics-runtime.mjs':'ap3-r3-prudent-metrics-runtime.mjs';
const verdictSource=strategy==='aggressive'?'ap3-r4-breadth-y3-common500-verdict-runtime.mjs':'ap3-r4-common-reference-verdict-runtime.mjs';
write('scripts/'+newMetrics,adaptMetrics(read('scripts/'+metricSource)));
write('scripts/ap3-r4-breadth-verdict-runtime.mjs',R(read('scripts/'+verdictSource),"from './"+metricSource+"'","from '"+newMetrics+"'"));
if(strategy!=='aggressive'){
  write('scripts/ap3-r4-cup-scope-prudent-report-runtime.mjs',R(read('scripts/ap3-r3-prudent-report.mjs'),"from './ap3-material-metrics.mjs'","from '"+newMetrics+"'"));
  let report=R(read('scripts/ap3-r3-reinvestment-report.mjs'),"from './ap3-r3-prudent-report.mjs'","from './ap3-r4-cup-scope-prudent-report-runtime.mjs'");
  report=R(report,"from './ap3-r3-reinvestment.mjs'","from './ap3-r3-staff-headroom.mjs'");
  report=R(report,"&&[0,3].includes(division)","&&[1,2].includes(division)");
  write('scripts/ap3-r4-cup-scope-report-runtime.mjs',report);
}
for(const [p,h] of Object.entries(hashes))assert.equal(hash(p),h);
console.log(JSON.stringify({...identity,kind:'AP3-R4-breadth-prepare-v1',hashes,sharedSourceHashes,sourceHashes:Object.fromEntries([ep,cp,sp,tp,ui].map(p=>[p,hash(p)])),scopeNote:'One controlled difference: separate actual cup marginal expense vs no expense. No product change, no frozen requirement change.'}));
