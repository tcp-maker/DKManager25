/** Frozen 108 economy/stadium/H5 cases: V2 diagnostic adapter, not formal
 * reference-manager acceptance. Historical formula code is imported unchanged. */
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as equal} from 'node:util';
import {fileURLToPath} from 'node:url';
import {annualAmounts,economicWindow,liquidity,manifest} from './ap3-candidate-material-metrics.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const planBytes=fs.readFileSync(new URL('./ap3-reference/ap3-candidate-test-plan.json',import.meta.url));
const mBytes=fs.readFileSync(new URL('./ap3-reference/ap3-material-manifest-v1.json',import.meta.url));
const planHash='eb25d091dd2325e2bcb05fee9bf0e6e1901aff21f1cbab42ab69f44a0559c13e',manifestHash='11c54cfcb4159a26043e4d50b20a3da6d66df0258ec2ac3a5922473d9b463b1d';
if(sha(planBytes)!==planHash||sha(mBytes)!==manifestHash)throw Error('frozen plan changed');
export const jobs=JSON.parse(planBytes).jobs.filter(j=>j.group!=='P10');
const names=['Superliga','1. division','2. division','3. division'];
const mediaRates=Object.fromEntries(names.map((d,i)=>[d,[90000,80000,70000,60000][i]]));
const policy='ap3-manager-policy-v2.4-XI-budget-envelope-draft';
const whole=n=>Number.isSafeInteger(n)&&n>=0;
const one=a=>a.length===1?a[0]:null;
const roles=['GK','DF','MF','FW'];
const key=r=>r.season+'-'+r.week;
const legal=c=>c?.playable===true&&whole(c.starters)&&c.starters>=4&&c.starters<=11&&roles.every(p=>whole(c.chains?.[p])&&c.chains[p]>=1)&&roles.reduce((n,p)=>n+c.chains[p],0)===c.starters;
const sumCategory=(rows,k)=>rows.reduce((n,r)=>n+(r.bridge.byCategory[k]??0),0);
const amount=(r,k)=>(r.bridge.byCategory[k]??0);
const net=tot=>Object.entries(tot).reduce((n,[k,v])=>n+(k.startsWith('income:')?v:-v),0);
const sameAmounts=(a,b)=>[...new Set([...Object.keys(a),...Object.keys(b)])].every(k=>(a[k]??0)===(b[k]??0));
const listBy=(rows,kind)=>rows.filter(r=>r.kind===kind);
function summarizeLiquidity(weeks){
 let count=0,max=0,streak=0,withLoan=0,withoutLoan=0;
 for(const w of weeks){
   if(w.bridge.to.cash<0){count++;streak++;max=Math.max(max,streak);if(w.bridge.to.debt>0)withLoan++;else withoutLoan++;}
   else streak=0;
 }
 return {count,max,streak,withLoan,withoutLoan};
}
export function classifyMatrix(meta,rows,audit){
 const job=jobs.find(j=>j.id===meta?.scenarioId),r=one(rows.filter(x=>x.result))?.result;
 const report={kind:'AP3-matrix-v2-diagnostic',purpose:'comparison-only-not-acceptance',scenarioId:meta?.scenarioId,revision:meta?.revision,job,status:'INCOMPLETE',technicalStatus:'INCOMPLETE',balanceStatus:'N/A',failures:[],missing:[],checks:[],windows:[]};
 const issue=(ok,msg,missing=false)=>{if(!ok)(missing?report.missing:report.failures).push(msg);};
 if(!job||!r||!audit){report.missing.push('exact job, unique result and independent audit required');return report;}
 issue(meta.evidenceSchema==='ap3-raw-v2.1-manager-action-chronology'&&meta.purpose==='comparison-only-not-acceptance'&&meta.policyId===policy&&meta.referenceManifestSha256===manifestHash&&meta.referencePlanSha256===planHash&&/^[a-f0-9]{40}$/.test(meta.revision),'manifest identity');
 issue(equal([meta.scenario?.division,meta.scenario?.strategy,meta.scenario?.seed,meta.scenario?.seasons,meta.scenario?.policy,meta.scenario?.lineupMode],[job.division,job.strategy,job.seed,job.seasons,job.policy,'uniform'])&&equal([r.division,r.strategy,r.seed,r.stadiumPolicy,r.r2Recruitment,r.recoveryMode,r.managerPolicyId],[names[job.division],job.strategy,job.seed,job.policy,'position-v2-draft','manager-v2-draft',policy]),'frozen job/result identity');
 issue(audit.kind==='AP3-raw-audit-v2'&&audit.scenarioId===meta.scenarioId&&audit.revision===meta.revision&&audit.rawIntegrity==='PASS'&&audit.accountingReconciled===true&&audit.primaryAndMemoryVerified===true&&audit.comparisonStatus==='COMPLETED_COMPARISON'&&audit.settledRows===r.weeks,'independent raw integrity/accounting/save audit');
 const n=r.weeks;
 if(!whole(n)||n<=0||n>22*job.seasons||r.actualPlayedWeeks!==n){report.failures.push('invalid or inconsistent actual career horizon');report.technicalStatus='FAIL';report.status='FAIL';return report;}
 const completeHorizon=n===22*job.seasons&&r.status===(job.seasons===20?'complete':'partial')&&r.season===(job.seasons===20?20:job.seasons+1);
 if(job.group!=='H5'){
   issue(['complete','bankrupt'].includes(r.status),'invalid material career outcome');
   if(r.status==='complete')issue(completeHorizon,'complete case lacks required 20-season horizon');
   if(r.status==='bankrupt'){
     const assets=r.equity-r.cash+r.finalDebt+Math.max(r.cash,0);
     issue(r.liquidityDiagnostic?.bankruptcyWeeks===1&&[r.equity,r.cash,r.finalDebt,assets].every(Number.isSafeInteger)&&assets>=0&&r.equity<0&&r.equity<=Math.floor(-0.5*assets),'inconsistent bankruptcy threshold evidence');
   }
 }
 const weekly=listBy(rows,'AP3-week-ledger-v2'),scope=listBy(rows,'AP3-R4-cup-scope-charge-v1'),league=listBy(rows,'AP3-R4-dynamic-charge-v1'),kicks=listBy(rows,'AP3-kickoff-roster-observation-v2');
 const leagueK=kicks.filter(k=>k.cup===false),cupK=kicks.filter(k=>k.cup===true);
 const stadiumActions=listBy(rows,'AP3-manager-action-state-v1').filter(a=>a.action?.kind==='stadium'&&a.success===true);
 let priorCapacity=[3000,1800,1000,500][job.division];
 const initialCapacity=priorCapacity;

 issue(weekly.length===n&&scope.length===n&&league.length===n&&leagueK.length===n,'missing or duplicate weekly, venue and kickoff evidence',true);
 issue(!rows.some(x=>x.rosterBlock)&&kicks.every(k=>legal(k.contract)&&whole(k.headcount)&&k.headcount>=k.contract.starters&&k.headcount<=22)&&r.r2Balance?.leagueKickoffs===n&&r.r2Balance?.cupKickoffs===cupK.length&&r.r2Balance?.minimumStarters===Math.min(...kicks.map(k=>k.contract.starters)),'R2 actual kickoff and tactical coverage');
 for(let i=0;i<Math.min(n,weekly.length,scope.length,league.length,leagueK.length);i++){
   const w=weekly[i],c=scope[i],l=league[i],k=leagueK[i],expected=(Math.floor(i/22)+1)+'-'+(i%22+1),tag=' '+expected;
   issue([w,c,l,k].every(x=>key(x)===expected),'weekly chronological identity'+tag);
   if(!w.bridge?.from||!w.bridge?.to||!w.bridge?.byCategory){report.missing.push('weekly bridge'+tag);continue;}
   issue([c.referenceCapacity,l.referenceCapacity,c.fee,l.fee].every((v,j)=>v===[500,500,120,120][j]),'frozen charge constants'+tag);
   const rec=c.record;
   const home=!!(rec&&rec.isUserMatch&&rec.homeTeamId===c.clubId&&[rec.homeTeamId,rec.awayTeamId].includes(rec.winnerId)&&whole(rec.round)&&rec.round<6&&key(rec)===expected);
   const gate=Math.min(c.capacity,c.fans);
   const cupGate=home?gate:0,leagueGate=l.home?gate:0;
   issue(whole(c.capacity)&&whole(c.fans)&&c.capacity===l.capacity&&c.fans===l.fans&&c.leagueHome===l.home&&typeof l.home==='boolean'&&w.leagueRecord?.isUserMatch===true&&key(w.leagueRecord)===expected&&((w.leagueRecord.homeTeamId===c.clubId)===l.home)&&w.leagueRecord.fixtureId===k.fixtureId,'actual venue/capacity'+tag);
   issue(c.cupHome===home&&c.attendance===cupGate&&c.charge===Math.max(0,cupGate-500)*120&&c.ticketRevenue===cupGate*150&&c.postedCount===Number(home)&&c.ticketCount===Number(home)&&c.postedCharge===c.charge&&c.postedTickets===c.ticketRevenue,'cup scope and charge'+tag);
   issue(l.attendance===leagueGate&&l.extra===Math.max(0,leagueGate-500)*120&&l.posted===l.baselineOperations+l.extra,'league marginal operations charge'+tag);
   const changes=stadiumActions.filter(a=>key(a)===expected);
   let seats=0,stadiumFee=0;
   for(const a of changes){
     const x=a.action;
     const validStep=['expand','reduce'].includes(x.direction)&&[500,1000,1500,2000,2500].includes(x.seats);
     issue(validStep,'stadium transaction direction/step'+tag);
     const fee=x.seats*(x.direction==='expand'?1000:100);
     seats+=x.direction==='expand'?x.seats:-x.seats;stadiumFee+=fee;
     issue(a.before?.cash-a.after?.cash===fee,'stadium action charge'+tag);
   }
   issue(l.foundingCapacity===initialCapacity&&l.capacity>=500&&l.capacity===priorCapacity+seats&&amount(w,'expense:stadium_upgrade')===stadiumFee,'A4 actual capacity continuity and fee'+tag);
   priorCapacity=l.capacity;

   issue(l.media===mediaRates[l.actualLeague]&&amount(w,'income:media_income')===l.media&&amount(w,'expense:operations')===l.posted&&amount(w,'expense:cup_operations')===c.postedCharge&&amount(w,'income:cup_ticket_sales')===c.postedTickets,'actual media/league/cup postings'+tag);
   issue(c.beforeCash===w.settlementOpeningCash&&c.afterCash===w.bridge.to.cash&&c.afterCash-c.beforeCash===c.forecastNet&&w.forecast?.net===c.forecastNet&&w.forecast?.expectedClosingCash===c.afterCash,'settlement cash/forecast'+tag);
   issue(w.bridge.complete===true&&w.bridge.nonnegativeCategoryDeltas===true&&w.bridge.cashMismatch===0&&w.bridge.debtMismatch===0&&w.bridge.to.cash-w.bridge.from.cash===net(w.bridge.byCategory),'action to settlement bridge'+tag);
   if(i>0)issue(w.bridge.from.cash===weekly[i-1].bridge.to.cash&&w.bridge.from.debt===weekly[i-1].bridge.to.debt,'weekly opening continuity'+tag);
   const expectedCupKick=cupK.filter(x=>key(x)===expected);
   issue(expectedCupKick.length===Number(!!rec)&&(!rec||expectedCupKick[0]?.fixtureId===rec.fixtureId),'played cup fixture correspondence'+tag);
 }
 const ledgers=listBy(rows,'AP3-season-ledger-v1').sort((a,b)=>a.season-b.season);
 issue(ledgers.length===Math.ceil(n/22),'annual ledgers missing/duplicated',true);
 const annual=[];
 for(const [i,l] of ledgers.entries()){
   const ws=weekly.filter(w=>w.season===l.season),cs=scope.filter(c=>c.season===l.season);
   const length=Math.min(22,n-i*22);
   issue(l.season===i+1&&l.week===length&&ws.length===length&&cs.length===length,'annual sequence/horizon S'+(i+1));
   if(length===22)issue(cs.filter(c=>c.leagueHome===true).length===11&&cs.filter(c=>c.leagueHome===false).length===11,'A4 complete season 11 home/11 away S'+l.season);
   issue(l.stadiumCapacity===cs.at(-1)?.capacity,'annual capacity continuity S'+l.season);

   try{
    annual.push(annualAmounts(l));
    const totals={};for(const w of ws)for(const [k,v] of Object.entries(w.bridge.byCategory))totals[k]=(totals[k]??0)+v;
    issue(sameAmounts(totals,l.byCategory)&&cs.reduce((s,c)=>s+c.postedCharge,0)===(l.byCategory['expense:cup_operations']??0),'annual categories/cup reconciliation S'+l.season);
    issue(l.openingCash===ws[0]?.bridge.from.cash&&l.closingCash===ws.at(-1)?.bridge.to.cash&&l.debt===ws.at(-1)?.bridge.to.debt,'annual vs weekly cash/debt S'+l.season);
    if(i>0)issue(l.openingCash===ledgers[i-1].closingCash,'annual continuity S'+l.season);
   }catch(e){issue(false,'invalid annual ledger S'+l.season+': '+e.message);}
 }
 issue(ledgers.at(-1)?.closingCash===r.cash&&ledgers.at(-1)?.debt===r.finalDebt&&annual.reduce((s,a)=>s+a.loan-a.principal,0)===r.finalDebt,'terminal annual cash and debt');
 const save=one(rows.filter(x=>x.storageRecovery===true)),browser=one(rows.filter(x=>x.regression==='browser-save-history-backup-restore-reset'));
 issue(!!save&&save.independentMemoryReference===true&&save.activeSaveReadable===true&&whole(save.committedSavePoints)&&save.committedSavePoints>0&&save.committedSavePoints===save.verifiedCommittedSavePoints&&save.committedSavePoints===save.primaryWriteCompletions,'independent active-save evidence',true);
 issue(browser?.status==='passed','browser regression',true);
 issue(whole(r.primaryQuotaFailures)&&whole(r.quotaRejectedWrites)&&save?.primaryQuotaRetries===r.primaryQuotaFailures&&save?.quotaRejectedWrites===r.quotaRejectedWrites,'quota counters');
 let liq;
 try{
  liq=summarizeLiquidity(weekly);
  const x=r.liquidityDiagnostic;
  issue(!!x&&r.negativeWeeks===liq.count&&x.maxConsecutiveNegative===liq.max&&x.negativeStreak===liq.streak&&x.negativeWithLoan===liq.withLoan&&x.negativeWithoutLoan===liq.withoutLoan,'independent liquidity reconstruction');
 }catch(e){issue(false,'liquidity reconstruction: '+e.message);}
 issue(r.stadium===priorCapacity,'terminal capacity continuity');
 report.technicalStatus=report.failures.length?'FAIL':report.missing.length?'INCOMPLETE':'PASS';
 report.outcome=r.status;report.weeks=n;report.club=r.club;report.cash=r.cash;report.finalDebt=r.finalDebt;
 report.annualObservations=ledgers.map(l=>({season:l.season,week:l.week,cash:l.closingCash,debt:l.debt,capacity:l.stadiumCapacity,fans:l.fanCount,squadSize:l.squadSize,stadiumInvestment:l.byCategory?.['expense:stadium_upgrade']??0}));
 report.stadium={initialCapacity,finalCapacity:r.stadium,changes:stadiumActions.length};
 report.storage={committed:save?.committedSavePoints,verified:save?.verifiedCommittedSavePoints,peakUtf16:r.peakUtf16,primaryQuotaRetries:r.primaryQuotaFailures,quotaRejectedWrites:r.quotaRejectedWrites};
 report.liquidity=liq;report.kickoffs={total:kicks.length,fullXI:kicks.filter(k=>k.contract?.starters===11).length,naturalCoverage:1-r.r2Balance?.naturalGapWeeks/Math.max(1,n)};
 if(job.group==='H5'){
   report.checks.push({id:'H5-horizon',status:completeHorizon?'PASS':'INCOMPLETE',actual:{status:r.status,weeks:n,season:r.season},expectedWeeks:22*job.seasons});
   report.checks.push({id:'H5-active-save',status:report.technicalStatus});
 } else {
   const prudent=['balanced','cautious'].includes(r.strategy);
   report.checks.push({id:'B2-career',status:prudent?(completeHorizon?'PASS':'FAIL'):'N/A'},liquidity(r));
   try{
    report.windows=manifest.thresholds.B1.checkpoints.map(end=>economicWindow(ledgers,r.strategy,end,{requireAll:prudent}));
    report.checks.push(...report.windows.flatMap(w=>w.status==='INCOMPLETE'?[{id:'B1/B2-S'+w.end,status:'INCOMPLETE'}]:[w.B1,w.B2].filter(Boolean).map(c=>({...c,id:c.id+'-S'+w.end}))));
   }catch(e){report.checks.push({id:'B1/B2',status:'INCOMPLETE',reason:e.message});}
   if(job.group==='stadium')report.checks.push({id:'stadium-complete-and-strict-storage',status:completeHorizon&&r.primaryQuotaFailures===0&&r.quotaRejectedWrites===0?'PASS':'FAIL'});
 }
 report.balanceStatus=report.checks.some(c=>c.status==='FAIL')?'FAIL':report.checks.some(c=>c.status==='INCOMPLETE')?'INCOMPLETE':'PASS';
 report.status=report.technicalStatus==='FAIL'||report.balanceStatus==='FAIL'?'FAIL':report.technicalStatus==='INCOMPLETE'||report.balanceStatus==='INCOMPLETE'?'INCOMPLETE':'PASS';
 return report;
}
export function aggregateMatrix(reports,group='all'){
 const expected=jobs.filter(j=>group==='all'||j.group===group);
 const ids=new Set(reports.map(r=>r.scenarioId)),rev=reports[0]?.revision;
 const exact=reports.length===expected.length&&ids.size===reports.length&&expected.every(j=>reports.some(r=>r.scenarioId===j.id&&equal(r.job,j)));
 const uniform=!!rev&&/^[a-f0-9]{40}$/.test(rev)&&reports.every(r=>r.revision===rev&&r.kind==='AP3-matrix-v2-diagnostic'&&r.purpose==='comparison-only-not-acceptance');
 const byStatus=Object.fromEntries(['PASS','FAIL','INCOMPLETE'].map(s=>[s,reports.filter(r=>r.status===s).length]));
 return {kind:'AP3-matrix-v2-diagnostic-aggregate',purpose:'comparison-only-not-acceptance',group,expected:expected.length,received:reports.length,revision:rev,counts:byStatus,exact,uniformRevision:uniform,status:!exact||!uniform?'INCOMPLETE':byStatus.FAIL?'FAIL':byStatus.INCOMPLETE?'INCOMPLETE':'PASS'};
}
/** Stage A4 matched observational comparisons. Preserve all policy outcomes;
 * no fixed winner and no claim that game results isolate causal stadium ROI. */
export function matchedStadium(reports){
 const stadium=jobs.filter(j=>j.group==='stadium'),groups=[];
 for(const division of manifest.plannedMatrices.stadium.divisions)for(const seed of manifest.plannedMatrices.stadium.seeds){
  const cases=stadium.filter(j=>j.division===division&&j.seed===seed);
  const hits=cases.map(j=>one(reports.filter(r=>r.scenarioId===j.id&&equal(r.job,j))));
  const complete=hits.every(r=>r&&r.annualObservations?.length===20&&r.windows?.length===4)&&new Set(hits.filter(Boolean).map(r=>r.revision)).size===1;
  const comparisons=[];
  if(complete)for(const season of [5,10,20]){
   const metrics=hits.map(r=>{const a=r.annualObservations.find(x=>x.season===season&&x.week===22),w=r.windows.find(w=>w.end===season);
    return {policy:r.job.policy,status:r.status,cash:a?.cash,debt:a?.debt,capacity:a?.capacity,fans:a?.fans,stadiumInvestmentToDate:r.annualObservations.filter(a=>a.season<=season).reduce((s,a)=>s+(a.stadiumInvestment??0),0),B1:w?.weightBalance,B2:w?.reserve};});
   comparisons.push({season,metrics});
  }
  groups.push({division,seed,complete,comparisons});
 }
 return {kind:'AP3-matched-stadium-v2-observation',purpose:'comparison-only-not-acceptance',matched:groups.filter(g=>g.complete).length,expected:12,groups,note:'Matched scenario parameters; on-field feedback and division transitions can diverge. No mandatory winning strategy.'};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [mode,source,auditOrOutput,out]=process.argv.slice(2);
 if(mode==='scenario'){
   const root=path.resolve(source),meta=JSON.parse(fs.readFileSync(path.join(root,'manifest-final.json'),'utf8'));
   for(const f of meta.files){if(path.basename(f.name)!==f.name)throw Error('unsafe raw name');const b=fs.readFileSync(path.join(root,f.name));if(b.length!==f.bytes||sha(b)!==f.sha256)throw Error('raw file changed after audit '+f.name);}
   const rows=fs.readFileSync(path.join(root,'events.jsonl'),'utf8').trim().split('\n').map(l=>JSON.parse(l));
   const report=classifyMatrix(meta,rows,JSON.parse(fs.readFileSync(auditOrOutput,'utf8')));
   fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
   console.log(JSON.stringify({scenarioId:report.scenarioId,status:report.status,technicalStatus:report.technicalStatus,balanceStatus:report.balanceStatus,failedChecks:report.checks.filter(c=>c.status==='FAIL'),missing:report.missing,failures:report.failures}));if(report.status!=='PASS')process.exitCode=1;
 }else if(mode==='aggregate'){
   const reports=fs.readdirSync(source).filter(x=>x.endsWith('.matrix.json')).map(x=>JSON.parse(fs.readFileSync(path.join(source,x),'utf8')));
   const report=aggregateMatrix(reports.filter(r=>!out||out==='all'||r.job?.group===out),out??'all');
   fs.writeFileSync(auditOrOutput,JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(report));if(report.status!=='PASS')process.exitCode=1;
 }else if(mode==='matched-stadium'){
   const reports=fs.readdirSync(source).filter(x=>x.endsWith('.matrix.json')).map(x=>JSON.parse(fs.readFileSync(path.join(source,x),'utf8')));
   const report=matchedStadium(reports);
   fs.writeFileSync(auditOrOutput,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
   console.log(JSON.stringify({matched:report.matched,expected:report.expected}));if(report.matched!==report.expected)process.exitCode=1;
 }else throw Error('usage: scenario RAW AUDIT REPORT | aggregate REPORT_DIR OUTPUT [group] | matched-stadium REPORT_DIR OUTPUT');
}
