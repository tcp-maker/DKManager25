import test from 'node:test';
import assert from 'node:assert/strict';
import {jobs,missing,profiles,policies,managerArms,scopes,validatePlan,patchScope,validateCupRows,requireIdentity,pairedReports} from './ap3-r4-breadth.mjs';
import {seed,fee,referenceCapacity} from './ap3-r4-cup-scope.mjs';
const identity=(strategy,scope)=>({kind:'AP3-R4-breadth-identity-v1',manager:managerArms[strategy],strategy,scope,fee,referenceCapacity,seed,policy:policies[strategy],profile:profiles[strategy]});
test('16 jobs fill only 8 untested identity cells, two distinct arms',()=>{
 assert.equal(validatePlan().length,16);assert.equal(missing.length,8);
 assert.deepEqual(profiles.aggressive,{target:18,reserve:500000,coach:5,academy:5,facility:5,loan:true});assert.equal(policies.aggressive,'legacy');
 assert.equal(profiles.cautious.target,14);assert.equal(profiles.balanced.target,16);assert.equal(profiles.cautious.coach,3);assert.equal(profiles.balanced.coach,3);
});
const src={economy:'const cupOperationsCost = isCompletedCupHomeMatch(cupRecord, selectedClub?.id) ? marginalLeagueAttendanceCost : 0;',
 context:"totalWageBill, operationsCost, cupOperationsCost, trainingMaintenance,\n        addOperatingTransaction('expense','cup_operations',cupOperationsCost,`Marginal pokaldrift (diagnostisk) · ${CUP_ROUND_NAMES[cupRecord.round]}`);\n",
 stress:"const diagnosticCupCharge=Math.max(0,diagnosticCupGate-500)*120;\nassert.equal(diagnosticCupExpenses.length,Number(diagnosticCupHome));"};
test('candidate patch identical; control disables only fee/expense and related assertions',()=>{
 assert.deepEqual(patchScope(src,'league-cup'),src);
 const c=patchScope(src,'league-only');
 assert.equal(c.economy,'const cupOperationsCost = 0;');
 assert.equal(c.context,'totalWageBill, operationsCost, trainingMaintenance,\n');
 assert.equal(c.stress,'const diagnosticCupCharge=0;\nassert.equal(diagnosticCupExpenses.length,0);');
 assert.throws(()=>patchScope({...src,economy:'unknown'},'league-only'));
});
function evidence(scope){
 const rows=[],enabled=scope==='league-cup';
 const rec={fixtureId:'cup-1',season:1,week:3,round:0,homeTeamId:'a',awayTeamId:'b',winnerId:'a',isUserMatch:true};
 for(let week=1;week<=7;week++){
  const record=week===3?{...rec}:week===6?{...rec,fixtureId:'cup-2',week:6,round:1,homeTeamId:'b',awayTeamId:'a'}:null;
  const leagueHome=week%2===1,home=week===3,charge=enabled&&home?60000:0,ticket=home?150000:0;
  const common={season:1,week,club:'A',fans:1000,capacity:2000,referenceCapacity:500,fee:120};
  rows.push({kind:'AP3-R4-dynamic-charge-v1',...common,home:leagueHome,attendance:leagueHome?1000:0});
  rows.push({kind:'AP3-R4-cup-scope-charge-v1',...common,clubId:'a',leagueHome,record,cupHome:home,attendance:home?1000:0,charge,ticketRevenue:ticket,postedCount:Number(enabled&&home),ticketCount:Number(home),postedCharge:charge,postedTickets:ticket,beforeCash:100,afterCash:120,forecastNet:20});
 }
 rows.push({kind:'AP3-season-ledger-v1',season:1,openingCash:100,closingCash:120,byCategory:{'expense:cup_operations':enabled?60000:0,'income:cup_ticket_sales':150000,'income:cup_prize':150000,'income:ticket_sales':600000}});
 return {rows,r:{weeks:7,cupPlayed:2,r2Balance:{cupKickoffs:2},gate:150000,pokal:150000,negativeWeeks:0,minCash:100,liquidityDiagnostic:{maxConsecutiveNegative:0}}};
}
for(const scope of scopes)test('cup evidence in '+scope,()=>{
 const {rows,r}=evidence(scope);const d=validateCupRows(rows,r,scope);
 assert.deepEqual(d,{played:2,homeGames:1,chargedGames:scope==='league-cup'?1:0,totalCharge:scope==='league-cup'?60000:0,totalTickets:150000,totalPrizes:150000,negativeWeeks:0,maxNegativeStreak:0,exposed:scope==='league-cup'});
});
for(const [name,mutate] of [
 ['missing week',x=>x.rows.splice(1,1)],['wrong league gate',x=>x.rows[0].attendance=5],
 ['wrong cup posted amount',x=>x.rows[5].postedCharge=1],['duplicate posting',x=>x.rows[5].postedCount=2],
 ['duplicate fixture',x=>x.rows[11].record.fixtureId='cup-1'],['wrong cash',x=>x.rows[5].afterCash++],
 ['wrong annual cup expense',x=>x.rows.at(-1).byCategory['expense:cup_operations']++],['bad prize',x=>x.rows.at(-1).byCategory['income:cup_prize']++],
 ['wrong terminal cash',x=>x.rows.at(-1).closingCash++],['wrong negative streak',x=>x.r.liquidityDiagnostic.maxConsecutiveNegative=1],
 ['wrong minimum cash',x=>x.r.minCash=99],['wrong cup count',x=>x.r.r2Balance.cupKickoffs=5]
]){
 test('reject '+name,()=>{const x=evidence('league-cup');mutate(x);assert.throws(()=>validateCupRows(x.rows,x.r,'league-cup'));});
}
test('reject any cup expense in control',()=>{
 const x=evidence('league-only');x.rows[5].postedCount=1;assert.throws(()=>validateCupRows(x.rows,x.r,'league-only'));
});
test('identity checks protect policy, profiles and scope, and exclude reused cells',()=>{
 const strategy='aggressive',scope='league-only',a=identity(strategy,scope);
 const b={kind:'AP3-R3-behaviour-profile-v1',profile:profiles[strategy],strategy,recoveryMode:'cost-reduction',noAutomaticSeasonLoan:true};
 assert.deepEqual(requireIdentity([a,b],strategy,0,scope),a);
 assert.throws(()=>requireIdentity([{...a,policy:'expand'},b],strategy,0,scope));
 assert.throws(()=>requireIdentity([a,{...b,recoveryMode:'reference'}],strategy,0,scope));
 assert.throws(()=>requireIdentity([identity('cautious',scope),b],'cautious',0,scope));
});
const sampleReports=()=>jobs.map(j=>{
 const cost=j.scope==='league-cup'?60:0,annual=[{openingCash:100,closingCash:200-cost,byCategory:{'income:sponsor':100,...(cost?{'expense:cup_operations':cost}:{})}}];
 return {identity:identity(j.strategy,j.scope),division:j.division,technicalEvidence:'verified',materialDiagnostic:'PASS',status:'complete',weeks:440,cash:200-cost,cup:{totalCharge:cost,chargedGames:cost?1:0,exposed:cost>0},annual,B3:{status:'PASS'},windows:[],sporting:{}};
});
test('evidence gate accepts 8 complete matched pairs; computes cash bridge exactly',()=>{
 const pairs=pairedReports(sampleReports());assert.equal(pairs.length,8);for(const p of pairs){assert.equal(p.cashDelta,-60);assert.equal(p.otherNetDelta,0);assert.equal(p.directCupCost,60);}
});
test('valid diagnostic material failure and unequal horizon retained, not rejected as evidence',()=>{
 const r=sampleReports();r[1].materialDiagnostic='FAIL';r[1].status='bankrupt';r[1].weeks=300;
 const p=pairedReports(r)[0];assert.equal(p.candidate.material,'FAIL');assert.match(p.comparisonScope,/different-horizon/);
});
for(const [name,mutate] of [
 ['missing case',r=>r.pop()],
 ['double case',r=>r[1]=r[0]],
 ['wrong profile',r=>r[1].identity={...r[1].identity,profile:{...r[1].identity.profile,target:19}}],
 ['wrong opening cash',r=>r[1].annual[0].openingCash++],
 ['unreconciled cash',r=>r[1].cash++],
 ['control expense',r=>r[0].cup={totalCharge:1,chargedGames:1,exposed:true}],
 ['missing evidence',r=>r[1].technicalEvidence='incomplete']
]){
 test('pair gate rejects '+name,()=>{const r=sampleReports();mutate(r);assert.throws(()=>pairedReports(r));});
}
