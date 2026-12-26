import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {arms,seed,fee,referenceCapacity,replaceOnce as R,adaptMetrics} from './ap3-r4-cup-scope.mjs';
const strategy=process.argv[2];assert.ok(Object.hasOwn(arms,strategy));
const hash=p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const protectedPaths=['scripts/ap3-material-manifest-v1.json','scripts/ap3-material-metrics.mjs','src/lib/academyRules.ts'];
const hashes=Object.fromEntries(protectedPaths.map(p=>[p,hash(p)]));
const read=p=>fs.readFileSync(p,'utf8'),write=(p,s)=>fs.writeFileSync(p,s);
execFileSync(process.execPath,[strategy==='cautious'?'scripts/ap3-r3-staff-headroom-prepare.mjs':'scripts/ap3-r4-common-reference-prepare.mjs'],{stdio:'inherit'});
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
const newMetrics='./ap3-r4-cup-scope-metrics-runtime.mjs';
write('scripts/'+newMetrics,adaptMetrics(read('scripts/ap3-r3-prudent-metrics-runtime.mjs')));
write('scripts/ap3-r4-cup-scope-verdict-runtime.mjs',R(read('scripts/ap3-r4-common-reference-verdict-runtime.mjs'),"from './ap3-r3-prudent-metrics-runtime.mjs'","from '"+newMetrics+"'"));
write('scripts/ap3-r4-cup-scope-prudent-report-runtime.mjs',R(read('scripts/ap3-r3-prudent-report.mjs'),"from './ap3-material-metrics.mjs'","from '"+newMetrics+"'"));
let report=R(read('scripts/ap3-r3-reinvestment-report.mjs'),"from './ap3-r3-prudent-report.mjs'","from './ap3-r4-cup-scope-prudent-report-runtime.mjs'");
report=R(report,"from './ap3-r3-reinvestment.mjs'","from './ap3-r3-staff-headroom.mjs'");
write('scripts/ap3-r4-cup-scope-report-runtime.mjs',report);
for(const [p,h] of Object.entries(hashes))assert.equal(hash(p),h);
console.log(JSON.stringify({kind:'AP3-R4-cup-scope-prepare-v1',arm:arms[strategy],strategy,seed,fee,referenceCapacity,hashes,scope:'temporary diagnostic: same marginal cost on actual completed cup home gates, separately classified; no change to ordinary B1/B2 or frozen product source'}));
