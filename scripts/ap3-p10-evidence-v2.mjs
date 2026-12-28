/** Diagnostic P10 evidence adapter for V2's interleaved manager actions.
 * Preserves all historical full-XI and demonstrated-recovery benchmarks.
 * Never promotes comparison-only data to formal AP3 acceptance. */
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as equal} from 'node:util';
import {fileURLToPath} from 'node:url';
import {annualAmounts} from './ap3-candidate-material-metrics.mjs';
const schema='ap3-raw-v2.1-manager-action-chronology';
const positions=['GK','DF','MF','FW'];
const strategies=['cautious','balanced','balancedYouth'];
const divisions=['Superliga','1. division','2. division','3. division'];
const whole=n=>Number.isSafeInteger(n)&&n>=0;
const one=xs=>xs.length===1?xs[0]:null;
const sha=b=>createHash('sha256').update(b).digest('hex');
const planBytes=fs.readFileSync(new URL('./ap3-reference/ap3-candidate-test-plan.json',import.meta.url));
const manifestBytes=fs.readFileSync(new URL('./ap3-reference/ap3-material-manifest-v1.json',import.meta.url));
if(sha(planBytes)!=='eb25d091dd2325e2bcb05fee9bf0e6e1901aff21f1cbab42ab69f44a0559c13e'||sha(manifestBytes)!=='11c54cfcb4159a26043e4d50b20a3da6d66df0258ec2ac3a5922473d9b463b1d')throw Error('frozen reference changed');
const jobs=JSON.parse(planBytes).jobs.filter(j=>j.group==='P10');
const ids=s=>s.roster.map(x=>x.id);
const goodSnapshot=s=>s&&Number.isSafeInteger(s.cash)&&whole(s.debt)&&Array.isArray(s.roster)&&s.roster.every(x=>typeof x.id==='string'&&x.id&&positions.includes(x.position))&&new Set(ids(s)).size===s.roster.length;
const sameIds=(a,b)=>a.length===b.length&&a.every(id=>b.includes(id));
const legalContract=c=>c?.playable===true&&whole(c.starters)&&c.starters>=4&&c.starters<=11&&positions.every(p=>whole(c.chains?.[p])&&c.chains[p]>=1)&&positions.reduce((n,p)=>n+c.chains[p],0)===c.starters;
export function checkManagerWeek(boundary,actions){
  const issues=[],check=(v,msg)=>{if(!v)issues.push(msg)};
  if(!boundary||!goodSnapshot(boundary.before)||!goodSnapshot(boundary.after)||!whole(boundary.actionCount)||!whole(boundary.academySigned))return {ok:false,issues:['missing/invalid manager boundary']};
  check(actions.length===boundary.actionCount,'action count');
  let prev=boundary.before,academy=0,market=0;
  for(const [i,a] of actions.entries()){
    if(!goodSnapshot(a.before)||!goodSnapshot(a.after)||!a.action||typeof a.success!=='boolean'){issues.push('invalid action snapshot');continue;}
    check(a.season===boundary.season&&a.week===boundary.week&&a.ordinal===i+1,'action identity/order');
    check(equal(a.before,prev),'action state continuity');
    const before=ids(a.before),after=ids(a.after),added=after.filter(id=>!before.includes(id)),removed=before.filter(id=>!after.includes(id));
    const acquire=['buy','academy-sign'].includes(a.action.kind);
    const allowed=['buy','academy-sign','loan','coach','academy','facility','stadium'].includes(a.action.kind);
    check(allowed,'unknown action kind');
    if(a.success&&acquire){
      check(added.length===1&&added[0]===a.action.id&&removed.length===0,'acquired player identity');
      if(a.action.kind==='buy'){market++;check(a.after.cash<a.before.cash,'market payment');}
      else {academy++;check(a.after.cash<=a.before.cash,'academy cash change');}
    }else{
      check(!added.length&&!removed.length,'unexpected roster change');
      if(!a.success)check(a.after.cash===a.before.cash&&a.after.debt===a.before.debt,'failed action changed cash/debt');
    }
    prev=a.after;
  }
  check(equal(prev,boundary.after),'final manager snapshot continuity');
  check(academy===boundary.academySigned,'academy signing count');
  check(boundary.after.roster.length-boundary.before.roster.length===academy+market,'combined acquisition delta');
  return {ok:issues.length===0,issues,academy,market};
}
export function classifyP10(meta,rows,audit){
  const failures=[],missing=[],issue=(ok,label,where=failures)=>{if(!ok)where.push(label)};
  const job=jobs.find(j=>j.id===meta?.scenarioId),r=one(rows.filter(x=>x.result))?.result;
  const empty={kind:'AP3-P10-v2-diagnostic',purpose:'comparison-only-not-acceptance',scenarioId:meta?.scenarioId,revision:meta?.revision,status:'INCOMPLETE'};
  if(!job||!r||meta.evidenceSchema!==schema||meta.purpose!=='comparison-only-not-acceptance'||!audit)return {...empty,missing:['missing correct manifest, evidence schema, result or separate raw audit'],failures};
  const identity=equal([meta.scenario.division,meta.scenario.strategy,meta.scenario.seed,meta.scenario.seasons,meta.scenario.policy,meta.scenario.lineupMode],[job.division,job.strategy,job.seed,job.seasons,job.policy,'uniform'])&&r.division===divisions[job.division]&&r.strategy===job.strategy&&r.seed===job.seed&&r.stadiumPolicy===job.policy&&r.managerPolicyId===meta.policyId&&['ap3-manager-policy-v2.2-draft','ap3-manager-policy-v2.3-cost-first-XI-draft','ap3-manager-policy-v2.4-XI-budget-envelope-draft'].includes(meta.policyId)&&r.r2Recruitment==='position-v2-draft'&&r.recoveryMode==='manager-v2-draft';
  issue(identity,'frozen scenario and V2 identity');
  issue(audit.scenarioId===meta.scenarioId&&audit.revision===meta.revision&&audit.rawIntegrity==='PASS'&&audit.accountingReconciled===true&&audit.primaryAndMemoryVerified===true&&audit.comparisonStatus==='COMPLETED_COMPARISON','separate raw audit');
  const weeks=rows.filter(x=>x.kind==='AP3-week-ledger-v2'),bounds=rows.filter(x=>x.kind==='AP3-manager-week-boundary-v1'),actions=rows.filter(x=>x.kind==='AP3-manager-action-state-v1'),kicks=rows.filter(x=>x.kind==='AP3-kickoff-roster-observation-v2');
  const seasons=rows.filter(x=>x.kind==='AP3-season-ledger-v1');
  issue(weeks.length===132&&bounds.length===132&&seasons.length===6&&kicks.filter(x=>!x.cup).length===132,'required weekly, seasonal and kickoff evidence',missing);
  issue(r.status==='partial'&&r.season===7&&r.weeks===132&&r.actualPlayedWeeks===132&&r.leaguePath?.length===6&&r.leaguePath.every((x,i)=>x.season===i+1),'six-season career');
  let prev=null,market=0,academy=0;
  const perSeason=[];
  for(let season=1;season<=6;season++){
    const retirement=one(rows.filter(x=>x.retirementAudit&&x.season===season&&x.week===22));
    if(!retirement){missing.push('retirement '+season);continue;}
    issue([retirement.before,retirement.after,retirement.retired].every(whole)&&retirement.before-retirement.after===retirement.retired,'retirement count S'+season);
    let opening=null,filled=null;
    for(let week=1;week<=22;week++){
      const b=one(bounds.filter(x=>x.season===season&&x.week===week)),w=one(weeks.filter(x=>x.season===season&&x.week===week));
      if(!b||!w||!goodSnapshot(b.before)||!goodSnapshot(b.after)){missing.push('boundary S'+season+'W'+week);continue;}
      issue(b.division===job.division&&b.strategy===job.strategy&&b.club===r.club,'boundary identity S'+season+'W'+week);
      const acts=actions.filter(x=>x.season===season&&x.week===week);
      const c=checkManagerWeek(b,acts);
      issue(c.ok,'action chronology S'+season+'W'+week+': '+c.issues.join('; '));market+=c.market??0;academy+=c.academy??0;
      issue(b.before.cash===w.bridge.from.cash&&b.before.debt===w.bridge.from.debt,'manager / ledger opening S'+season+'W'+week);
      if(prev&&week>1)issue(sameIds(ids(b.before),ids(prev.after)),'between-week roster continuity S'+season+'W'+week);
      if(week===1){
        opening=b.before.roster.length;filled=b.after.roster.length;
        issue(filled>=11,'historical full-XI recruitment benchmark S'+season);
        if(season>1&&perSeason.at(-1))issue(opening===perSeason.at(-1).retirementAfter,'previous retirement to next opening S'+season);
        if(prev)issue(ids(b.before).every(id=>ids(prev.after).includes(id)),'season boundary added unrecorded player S'+season);
      }
      const played=kicks.filter(x=>x.season===season&&x.week===week);
      issue(played.filter(x=>!x.cup).length===1&&played.every(x=>legalContract(x.contract)&&x.headcount===b.after.roster.length),'actual kickoff contract S'+season+'W'+week);
      if(week===22)issue(retirement.before===b.after.roster.length,'retirement opening vs manager roster S'+season);
      prev=b;
    }
    perSeason.push({season,opening,filled,retirementAfter:retirement.after});
  }
  issue(actions.every(x=>whole(x.season)&&x.season>=1&&x.season<=6&&whole(x.week)&&x.week>=1&&x.week<=22),'unmatched action');
  issue(r.academySignings===academy,'career academy count');
  issue(legalContract(r.finalMatchContract)&&whole(r.finalMatchSquad)&&r.finalMatchSquad>=11&&r.r2Balance?.leagueKickoffs===132&&!rows.some(x=>x.rosterBlock),'historical final XI and actual legal kickoff benchmark');
  try{const totals=seasons.map(annualAmounts);issue(totals.reduce((n,x)=>n+x.loan-x.principal,0)===r.finalDebt,'annual debt');issue(seasons.at(-1)?.closingCash===r.cash,'terminal cash');}catch(e){failures.push('annual accounting: '+e.message)}
  issue(['cash','minCash','maxDebt','finalDebt','equity','loanTotal','interest','operating','transactions'].every(k=>Number.isFinite(r[k]))&&r.finalDebt>=0&&r.maxDebt>=r.finalDebt&&r.transactions>0&&[1,5].every(s=>r.economicCheckpoints?.some(x=>x.season===s&&[x.cash,x.debt,x.equity].every(Number.isFinite))),'historical accounting/checkpoints benchmark');
  const save=one(rows.filter(x=>x.regression==='browser-save-history-backup-restore-reset'));
  issue(save?.status==='passed'&&r.quotaRejectedWrites===0&&r.primaryQuotaFailures===0,'historical strict save regression');
  const recovery=perSeason[4]?.retirementAfter<11&&perSeason[5]?.opening===perSeason[4]?.retirementAfter&&perSeason[5]?.filled>=11;
  return {...empty,job,club:r.club,divisionName:r.division,status:failures.length?'FAIL':missing.length?'INCOMPLETE':'PASS',missing,failures,weeks:weeks.length,market,academy,perSeason,shortageRecovery:!!recovery,
   note:'Diagnostic only; V2 action chronology substitutes actual interleaved action evidence, not an asserted historical academy-first sequence.'};
}
export function aggregateP10(reports){
  const exact=reports.length===12&&new Set(reports.map(x=>x.scenarioId)).size===12&&jobs.every(j=>reports.some(x=>x.scenarioId===j.id&&equal(x.job,j)));
  const revision=reports[0]?.revision;
  const uniformRevision=typeof revision==='string'&&/^[a-f0-9]{40}$/.test(revision)&&reports.every(r=>r.revision===revision);
  const matched=divisions.every((d,i)=>{const a=reports.filter(x=>x.job?.division===i);return a.length===3&&a.every(x=>x.divisionName===d&&x.club===a[0].club)&&strategies.every(s=>a.some(x=>x.job.strategy===s))});
  const allPass=reports.every(r=>r.status==='PASS');
  const demonstratedRecovery=reports.some(r=>r.shortageRecovery===true);
  return {kind:'AP3-P10-v2-diagnostic-aggregate',purpose:'comparison-only-not-acceptance',revision,received:reports.length,passed:reports.filter(r=>r.status==='PASS').length,checks:{exact,uniformRevision,matched,allPass,demonstratedRecovery},
    status:exact&&uniformRevision&&matched&&allPass&&demonstratedRecovery?'PASS':exact&&uniformRevision&&matched?'FAIL':'INCOMPLETE'};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [mode,source,auditOrOutput,out]=process.argv.slice(2);
  if(mode==='scenario'){
    const root=path.resolve(source),meta=JSON.parse(fs.readFileSync(path.join(root,'manifest-final.json'),'utf8'));
    for(const f of meta.files){if(path.basename(f.name)!==f.name)throw Error('invalid raw name');const b=fs.readFileSync(path.join(root,f.name));if(b.length!==f.bytes||sha(b)!==f.sha256)throw Error('raw file changed after audit '+f.name);}
    const rows=fs.readFileSync(path.join(root,'events.jsonl'),'utf8').trim().split('\n').map(l=>JSON.parse(l));
    const report=classifyP10(meta,rows,JSON.parse(fs.readFileSync(auditOrOutput,'utf8')));
    fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
    console.log(JSON.stringify({scenarioId:report.scenarioId,status:report.status,failures:report.failures,missing:report.missing,shortageRecovery:report.shortageRecovery}));
    if(report.status!=='PASS')process.exitCode=1;
  }else if(mode==='aggregate'){
    const reports=fs.readdirSync(source).filter(x=>x.endsWith('.p10.json')).map(x=>JSON.parse(fs.readFileSync(path.join(source,x),'utf8')));
    const report=aggregateP10(reports);fs.writeFileSync(auditOrOutput,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
    console.log(JSON.stringify(report));if(report.status!=='PASS')process.exitCode=1;
  }else throw Error('usage: scenario RAW AUDIT REPORT | aggregate REPORT_DIR OUTPUT');
}
