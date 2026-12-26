import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {jobs} from './ap3-candidate-plan.mjs';
import {parseRows,evaluateCareer,annualAmounts} from './ap3-candidate-material-metrics.mjs';

const names=['Superliga','1. division','2. division','3. division'];
const one=(xs,label)=>{assert.equal(xs.length,1,label);return xs[0]};
const revision=process.env.GITHUB_SHA;
assert.match(revision??'',/^[a-f0-9]{40}$/i);
const [mode,arg,log,out]=process.argv.slice(2);
if(mode==='scenario'){
  const j=one(jobs.filter(x=>x.id===arg),'unknown scenario');
  const rows=parseRows(fs.readFileSync(log,'utf8'));
  const r=one(rows.filter(x=>x.result),'missing/duplicate career result').result;
  assert.deepEqual([r.division,r.strategy,r.seed,r.stadiumPolicy,r.r2Recruitment,r.recoveryMode],
    [names[j.division],j.strategy,j.seed,j.policy,'position','reference']);
  assert.ok(Number.isInteger(r.weeks)&&r.weeks>0&&r.weeks<=22*j.seasons);
  assert.equal(r.actualPlayedWeeks,r.weeks);
  const scope=rows.filter(x=>x.kind==='AP3-R4-cup-scope-charge-v1');
  const league=rows.filter(x=>x.kind==='AP3-R4-dynamic-charge-v1');
  assert.equal(scope.length,r.weeks);assert.equal(league.length,r.weeks);
  for(let i=0;i<scope.length;i++){
    const c=scope[i],l=league[i];
    assert.deepEqual([c.season,c.week,l.season,l.week],[Math.floor(i/22)+1,i%22+1,Math.floor(i/22)+1,i%22+1]);
    assert.deepEqual([c.referenceCapacity,l.referenceCapacity,c.fee,l.fee],[500,500,120,120]);
    assert.equal(c.afterCash-c.beforeCash,c.forecastNet);
    assert.equal(c.postedCharge,c.charge);
    assert.equal(l.posted,l.baselineOperations+l.extra);
  }
  const ld=rows.filter(x=>x.kind==='AP3-season-ledger-v1').sort((a,b)=>a.season-b.season);
  assert.equal(ld.length,Math.ceil(r.weeks/22));
  for(const [i,l] of ld.entries()){
    annualAmounts(l);assert.equal(l.season,i+1);
    if(i>0)assert.equal(l.openingCash,ld[i-1].closingCash);
    const cs=scope.filter(c=>c.season===l.season);
    assert.equal(cs.length,l.week);
    assert.equal(cs.reduce((s,c)=>s+c.postedCharge,0),l.byCategory['expense:cup_operations']??0);
  }
  assert.equal(ld.at(-1).closingCash,r.cash);
  const save=one(rows.filter(x=>x.storageRecovery===true),'storage evidence');
  assert.ok(save.independentMemoryReference&&save.activeSaveReadable&&Number.isInteger(save.committedSavePoints)&&save.committedSavePoints>0);
  assert.equal(save.committedSavePoints,save.verifiedCommittedSavePoints);
  assert.equal(save.committedSavePoints,save.primaryWriteCompletions);
  assert.equal(one(rows.filter(x=>x.regression==='browser-save-history-backup-restore-reset'),'browser regression').status,'passed');
  assert.ok(!rows.some(x=>x.rosterBlock));
  assert.equal(r.r2Balance.leagueKickoffs,r.weeks);
  assert.ok(r.r2Balance.minimumStarters>=4&&r.r2Balance.minimumStarters<=11);
  let detail,status;
  if(j.group==='economy'||j.group==='stadium'){
    detail=evaluateCareer(rows,{expected:{division:j.division,strategy:j.strategy,seed:j.seed,stadiumPolicy:j.policy}});
    status=detail.status;
  }else if(j.group==='H5'){
    // A shortened or bankrupt career does not establish the requested save-stress horizon.
    const expectedStatus=j.seasons===20?'complete':'partial',expectedSeason=j.seasons===20?20:j.seasons+1;
    const checks={horizon:r.status===expectedStatus&&r.season===expectedSeason&&r.weeks===22*j.seasons,
      independentActiveSave:save.committedSavePoints===save.verifiedCommittedSavePoints&&save.activeSaveReadable,
      browser:true,allAnnualLedgers:ld.length===j.seasons};
    status=Object.values(checks).every(Boolean)?'PASS':'INCOMPLETE';
    detail={checks,primaryQuotaRetries:r.primaryQuotaFailures,optionalQuotaRejections:r.quotaRejectedWrites,save};
  }else{
    const p10file=path.join(path.dirname(out),'p10.json');
    let error;
    try{execFileSync(process.execPath,['scripts/ap3-candidate-p10.cjs','scenario',log,String(j.division),j.strategy,p10file],{stdio:'inherit'})}
    catch(e){error=e;}
    if(!fs.existsSync(p10file))throw error??Error('P10 missing report');
    detail=JSON.parse(fs.readFileSync(p10file,'utf8'));status=detail.status;
    if(error&&status==='PASS')throw error;
  }
  fs.writeFileSync(out,JSON.stringify({kind:'AP3-candidate-scenario-v1',revision,job:j,status,detail},null,2)+'\n');
  console.log(j.id,status);
  if(status!=='PASS') process.exitCode=1;
}else if(mode==='aggregate'){
  const root=arg;
  const reports=fs.readdirSync(root,{recursive:true}).filter(x=>path.basename(x)==='result.json').map(x=>JSON.parse(fs.readFileSync(path.join(root,x),'utf8')));
  assert.equal(reports.length,120);
  const ids=new Set();
  for(const report of reports){
    const j=one(jobs.filter(x=>x.id===report.job.id),'unknown job');
    assert.deepEqual(report.job,j);
    assert.equal(report.revision,revision);assert.equal(report.kind,'AP3-candidate-scenario-v1');
    assert.ok(!ids.has(j.id));ids.add(j.id);
    assert.equal(report.status,'PASS',j.id);
  }
  const p10=fs.readdirSync(root,{recursive:true}).filter(x=>path.basename(x)==='p10.json').map(x=>path.join(root,x));
  assert.equal(p10.length,12);
  execFileSync(process.execPath,['scripts/ap3-candidate-p10.cjs','aggregate',...p10],{stdio:'inherit'});
  fs.writeFileSync('ap3-candidate-120-summary.json',JSON.stringify({revision,status:'PASS',received:reports.length,counts:{economy:36,stadium:36,H5:36,P10:12},note:'120 scenario gate only. Independent raw audit, remaining H6/P1–P9/cross-coverage, practical native devices and user approval separate.'},null,2)+'\n');
  console.log('120 scenario gate PASS; not release approval.');
}else throw Error('usage: scenario ID LOG OUT | aggregate ARTIFACT_ROOT');
