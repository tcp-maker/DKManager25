import assert from 'node:assert/strict';
import {test} from 'node:test';
import {classifyMatrix,aggregateMatrix,matchedStadium,jobs} from './ap3-matrix-evidence-v2.mjs';
const policy='ap3-manager-policy-v2.4-XI-budget-envelope-draft',revision='a'.repeat(40);
const planHash='eb25d091dd2325e2bcb05fee9bf0e6e1901aff21f1cbab42ab69f44a0559c13e',manifestHash='11c54cfcb4159a26043e4d50b20a3da6d66df0258ec2ac3a5922473d9b463b1d';
const contract={playable:true,starters:11,chains:{GK:1,DF:4,MF:4,FW:2}};
const select=(group,strategy='balanced',seasons=20)=>jobs.find(j=>j.group===group&&j.strategy===strategy&&j.seasons===seasons&&j.division===3);
function fixture(j,{wages=50000,cash=2000000,weeks=22*j.seasons,status=j.seasons===20?'complete':'partial',quota=0}={}){
 const scenario={division:j.division,strategy:j.strategy,seed:j.seed,seasons:j.seasons,policy:j.policy,lineupMode:'uniform'};
 const meta={scenarioId:j.id,revision,scenario,policyId:policy,evidenceSchema:'ap3-raw-v2.1-manager-action-chronology',purpose:'comparison-only-not-acceptance',referencePlanSha256:planHash,referenceManifestSha256:manifestHash};
 const audit={kind:'AP3-raw-audit-v2',scenarioId:j.id,revision,rawIntegrity:'PASS',accountingReconciled:true,primaryAndMemoryVerified:true,comparisonStatus:'COMPLETED_COMPARISON',settledRows:weeks};
 const rows=[];let balance=cash,seasonOpen=cash,seasonTotals={},maxNeg=0,streak=0,negative=0;
 for(let i=0;i<weeks;i++){
  const season=Math.floor(i/22)+1,week=i%22+1,opening=balance,home=week<=11,fee=120,capacity=500,fans=500,
   fixtureId='f-'+season+'-'+week,leagueRecord={season,week,fixtureId,isUserMatch:true,homeTeamId:home?'club':'opp',awayTeamId:home?'opp':'club'};
  const byCategory={'income:media_income':60000,'expense:wages':wages,'expense:operations':10000};
  const net=60000-wages-10000;balance+=net;
  if(balance<0){negative++;streak++;maxNeg=Math.max(maxNeg,streak)}else streak=0;
  Object.entries(byCategory).forEach(([k,v])=>seasonTotals[k]=(seasonTotals[k]??0)+v);
  rows.push({kind:'AP3-week-ledger-v2',season,week,bridge:{from:{cash:opening,debt:0},to:{cash:balance,debt:0},byCategory,complete:true,nonnegativeCategoryDeltas:true,cashMismatch:0,debtMismatch:0},settlementOpeningCash:opening,settlementOpeningDebt:0,forecast:{net,expectedClosingCash:balance},leagueRecord,cupRecord:null});
  rows.push({kind:'AP3-R4-cup-scope-charge-v1',season,week,clubId:'club',leagueHome:home,capacity,fans,fee,referenceCapacity:500,record:null,cupHome:false,attendance:0,charge:0,ticketRevenue:0,postedCount:0,postedCharge:0,ticketCount:0,postedTickets:0,beforeCash:opening,afterCash:balance,forecastNet:net});
  rows.push({kind:'AP3-R4-dynamic-charge-v1',season,week,home,capacity,fans,fee,referenceCapacity:500,foundingCapacity:500,attendance:home?500:0,extra:0,actualLeague:'3. division',media:60000,baselineOperations:10000,posted:10000});
  rows.push({kind:'AP3-kickoff-roster-observation-v2',season,week,fixtureId,cup:false,headcount:11,contract});
  if(week===22||i===weeks-1){rows.push({kind:'AP3-season-ledger-v1',season,week,byCategory:seasonTotals,openingCash:seasonOpen,closingCash:balance,cashDelta:balance-seasonOpen,ledgerNet:balance-seasonOpen,deltaVsSeasonLabel:0,debt:0,stadiumCapacity:500});seasonOpen=balance;seasonTotals={};}
 }
 rows.push({storageRecovery:true,independentMemoryReference:true,activeSaveReadable:true,committedSavePoints:100,verifiedCommittedSavePoints:100,primaryWriteCompletions:100,primaryQuotaRetries:0,quotaRejectedWrites:quota},{regression:'browser-save-history-backup-restore-reset',status:'passed'});
 rows.push({result:{managerPolicyId:policy,club:'Fixture',division:'3. division',strategy:j.strategy,seed:j.seed,stadiumPolicy:j.policy,r2Recruitment:'position-v2-draft',recoveryMode:'manager-v2-draft',status,weeks,actualPlayedWeeks:weeks,season:status==='complete'?20:Math.floor(weeks/22)+1,cash:balance,finalDebt:0,equity:balance,negativeWeeks:negative,liquidityDiagnostic:{maxConsecutiveNegative:maxNeg,negativeStreak:streak,negativeWithoutLoan:negative,negativeWithLoan:0,bankruptcyWeeks:status==='bankrupt'?1:0},r2Balance:{leagueKickoffs:weeks,cupKickoffs:0,minimumStarters:11,naturalGapWeeks:0},primaryQuotaFailures:0,quotaRejectedWrites:quota,stadium:500}});
 return {meta,rows,audit};
}
const run=f=>classifyMatrix(f.meta,f.rows,f.audit);
test('all frozen groups, distinct seeds, unchanged 108 jobs',()=>{assert.equal(jobs.length,108);for(const g of ['economy','stadium','H5'])assert.equal(jobs.filter(j=>j.group===g).length,36);});
test('full technically reconciled 20-season economy and stadium, and complete H5 horizon',()=>{for(const j of [select('economy'),select('stadium'),select('H5','cautious',5),select('H5','aggressive',10)]){const r=run(fixture(j));assert.equal(r.status,'PASS',JSON.stringify(r.failures));assert.equal(r.technicalStatus,'PASS');}});
test('material B1 and B2 failures are not mislabeled technical errors',()=>{const r=run(fixture(select('economy'),{wages:20000,cash:2000000}));assert.equal(r.technicalStatus,'PASS');assert.equal(r.status,'FAIL');assert.ok(r.checks.some(c=>c.id.startsWith('B1-')&&c.status==='FAIL'));assert.ok(r.checks.some(c=>c.id.startsWith('B2-')&&c.status==='FAIL'));});
test('stadium strict quota, H5 successful retry permitted only with verified save',()=>{
 const stadium=run(fixture(select('stadium'),{quota:1}));assert.equal(stadium.status,'FAIL');assert.equal(stadium.technicalStatus,'PASS');
 const f=fixture(select('H5','balanced',10),{quota:1});assert.equal(run(f).status,'PASS');f.rows.find(r=>r.storageRecovery).verifiedCommittedSavePoints=99;assert.notEqual(run(f).status,'PASS');
});
test('H5 short career, missing annual evidence, duplicate outcome cannot pass',()=>{
 const f=fixture(select('H5','balanced',5),{weeks:88,status:'partial'});assert.equal(run(f).status,'INCOMPLETE');
 const g=fixture(select('economy'));g.rows=g.rows.filter(r=>!(r.kind==='AP3-season-ledger-v1'&&r.season===5));assert.notEqual(run(g).status,'PASS');
 const h=fixture(select('economy'));h.rows.push(h.rows.at(-1));assert.equal(run(h).status,'INCOMPLETE');
});
test('identity, audit, manipulated media, annual category or cash and illegal kickoff cannot pass',()=>{
 for(const edit of [
  f=>f.meta.scenario.seed='other',f=>f.audit.rawIntegrity='FAIL',f=>f.rows.find(r=>r.kind==='AP3-R4-dynamic-charge-v1').media++,
  f=>{let l=f.rows.find(r=>r.kind==='AP3-season-ledger-v1');l.byCategory['expense:wages']++;l.byCategory['expense:operations']--;},
  f=>f.rows.find(r=>r.kind==='AP3-R4-cup-scope-charge-v1').afterCash++,
  f=>f.rows.find(r=>r.kind==='AP3-kickoff-roster-observation-v2').contract={playable:true,starters:11,chains:{GK:0,DF:5,MF:4,FW:2}}
 ]){const f=fixture(select('economy'));edit(f);assert.notEqual(run(f).status,'PASS');}
});
test('aggregate refuses missing, duplicated, mismatched and mixed-revision cases',()=>{
 const reports=jobs.map(j=>({kind:'AP3-matrix-v2-diagnostic',purpose:'comparison-only-not-acceptance',scenarioId:j.id,revision,job:j,status:'PASS'}));
 assert.equal(aggregateMatrix(reports).status,'PASS');assert.equal(aggregateMatrix(reports.slice(1)).status,'INCOMPLETE');assert.equal(aggregateMatrix([reports[1],...reports.slice(1)]).status,'INCOMPLETE');
 assert.equal(aggregateMatrix(reports.map((r,i)=>i===0?{...r,revision:'b'.repeat(40)}:r)).status,'INCOMPLETE');
 assert.equal(aggregateMatrix(reports.map((r,i)=>i===0?{...r,status:'FAIL'}:r)).status,'FAIL');
});

test('matched stadium report requires exactly one same-revision report per policy, preserves all outcomes',()=>{
 const js=jobs.filter(j=>j.group==='stadium'&&j.division===3&&j.seed==='ap3-material-v1-a');
 const reports=js.map(j=>run(fixture(j)));
 const match=matchedStadium(reports);assert.equal(match.matched,1);
 const g=match.groups.find(g=>g.complete);assert.equal(g.comparisons.length,3);assert.equal(g.comparisons[0].metrics.length,3);
 assert.equal(matchedStadium(reports.slice(1)).matched,0);
 assert.equal(matchedStadium(reports.map((r,i)=>i===0?{...r,revision:'b'.repeat(40)}:r)).matched,0);
});
