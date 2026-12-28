/** Independent re-reading of V2 raw files. This is not an AP3 accept classifier. */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { decodeGameSave } from '../src/platform/saveCodec';

const root=process.argv[2];if(!root)throw Error('Provide exactly one raw scenario directory');
const out=process.argv[3];if(!out)throw Error('Provide a separate report pathname (outside the raw directory)');
const resolvedRoot=path.resolve(root),resolvedOut=path.resolve(out);
if(resolvedOut.startsWith(resolvedRoot+path.sep)||resolvedOut===resolvedRoot)throw Error('Do not write inside the original raw archive');
const read=(name:string)=>fs.readFileSync(path.join(resolvedRoot,name));
const json=(name:string)=>JSON.parse(read(name).toString('utf8'));
const findings:string[]=[];
const check=(condition:unknown,label:string)=>{if(!condition)findings.push(label);};
const hash=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
type Totals=Record<string,number>;
const amount=(a:Totals,k:string)=>a[k]??0;
const difference=(a:Totals,b:Totals)=>Object.fromEntries([...new Set([...Object.keys(a),...Object.keys(b)])].map(k=>[k,amount(a,k)-amount(b,k)]));
const net=(a:Totals)=>Object.entries(a).reduce((n,[k,v])=>n+(k.startsWith('income:')?v:-v),0);
const valid=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const tally=(entries:unknown[])=>{
  const totals:Totals={};
  for(const entry of entries){
    const t=entry as {type:string;category:string;amount:number};
    if(!['income','expense'].includes(t.type)||typeof t.category!=='string'||!valid(t.amount))throw Error('invalid raw posting');
    const k=t.type+':'+t.category;totals[k]=amount(totals,k)+t.amount;
  }
  return totals;
};
function ledger(s:any){
  if(!s||!s.economy||!Number.isSafeInteger(s.budget)||!valid(s.economy.debt)||
    !Array.isArray(s.economy.transactions)||!Array.isArray(s.economy.archivedWeeks))throw Error('missing raw game ledger');
  const categories=tally(s.economy.transactions);
  let count=s.economy.transactions.length;
  const keys=new Set<string>();
  for(const w of s.economy.archivedWeeks){
    const key=w.season+'-'+w.week;
    if(keys.has(key)||!valid(w.count)||!w.income||!w.expenses)throw Error('invalid raw archive '+key);
    keys.add(key);count+=w.count;
    for(const [side,record] of [['income',w.income],['expense',w.expenses]] as const)
      for(const [category,v] of Object.entries(record)){
        if(!valid(v))throw Error('invalid archive amount');
        const k=side+':'+category;categories[k]=amount(categories,k)+Number(v);
      }
  }
  const complete=s.economy.historyIncompleteThroughSeason===0&&count===s.economy.transactionSequence;
  return {cash:s.budget,debt:s.economy.debt,byCategory:categories,complete};
}
const accounting=(from:ReturnType<typeof ledger>,to:ReturnType<typeof ledger>)=>{
  const byCategory=difference(to.byCategory,from.byCategory);
  const cashDelta=to.cash-from.cash,debtDelta=to.debt-from.debt;
  return {byCategory,cashDelta,debtDelta,cashMismatch:cashDelta-net(byCategory),
    debtMismatch:debtDelta-(amount(byCategory,'income:loan')-amount(byCategory,'expense:loan_repayment')),
    complete:from.complete&&to.complete,nonnegativeCategoryDeltas:Object.values(byCategory).every(v=>valid(v))};
};
const validBridge=(b:ReturnType<typeof accounting>)=>b.complete&&b.nonnegativeCategoryDeltas&&b.cashMismatch===0&&b.debtMismatch===0;
let integrity=false,accountingPass=false,persistencePass=false;let comparisonStatus='UNKNOWN',scenarioId:unknown=null,revision:unknown=null,observedOutcome:unknown=null,terminalError:unknown=null,settledRows=0;
try{
  const manifest=json('manifest-final.json');scenarioId=manifest.scenarioId;revision=manifest.revision;comparisonStatus=manifest.status;
  check(manifest.purpose==='comparison-only-not-acceptance','invalid scope');
  check(manifest.managerPolicyId===undefined&&['ap3-manager-policy-v2.0-draft','ap3-manager-policy-v2.1-draft','ap3-manager-policy-v2.2-draft','ap3-manager-policy-v2.3-cost-first-XI-draft','ap3-manager-policy-v2.4-XI-budget-envelope-draft'].includes(manifest.policyId),'unexpected policy');
  check(manifest.referenceManifestSha256==='11c54cfcb4159a26043e4d50b20a3da6d66df0258ec2ac3a5922473d9b463b1d','reference manifest changed');
  check(manifest.referencePlanSha256==='eb25d091dd2325e2bcb05fee9bf0e6e1901aff21f1cbab42ab69f44a0559c13e','reference plan changed');
  check(Array.isArray(manifest.files),'missing raw file manifest');
  const listed=new Set<string>();
  for(const f of manifest.files){
    if(typeof f.name!=='string'||path.basename(f.name)!==f.name||f.name==='manifest-final.json'||listed.has(f.name))throw Error('unsafe or duplicate filename');
    listed.add(f.name);const bytes=read(f.name);
    check(bytes.length===f.bytes&&hash(bytes)===f.sha256,'raw hash/length mismatch: '+f.name);
  }
  check(isDeepStrictEqual([...listed].sort(),fs.readdirSync(resolvedRoot).filter(n=>n!=='manifest-final.json').sort()),'extra/missing raw file');
  const events=read('events.jsonl').toString('utf8').trim().split('\n').filter(Boolean).map(line=>JSON.parse(line));
  check(events.length===manifest.eventCount,'event count mismatch');
  events.forEach((r,i)=>check(r.rawSequence===i+1&&r.rawScenarioId===scenarioId&&r.rawRevision===revision&&r.managerPolicyId===manifest.policyId,'event identity/order mismatch at '+(i+1)));
  const terminal=json('terminal-bridge.json'), memory=json('terminal-memory.json'), initial=json('initial-state.json');
  terminalError=terminal.error;
  const finalLedger=ledger(memory),initialLedger=ledger(initial);
  const lifetime=accounting(initialLedger,finalLedger);
  const prior=terminal.lastSettlement===null?initialLedger:ledger(json('last-settled-state.json'));
  const tail=accounting(prior,finalLedger);
  for(const [expected,found,label] of [[lifetime,terminal.lifetime,'lifetime'],[tail,terminal.sinceSettlement,'terminal-tail']] as const){
    for(const k of Object.keys(expected) as (keyof typeof expected)[])check(isDeepStrictEqual(expected[k],found[k]),label+' '+k+' differs from raw data');
  }
  let previous=initialLedger;const weeks=events.filter(r=>r.kind==='AP3-week-ledger-v2');settledRows=weeks.length;
  for(const [i,r] of weeks.entries()){
    check(r.season===Math.floor(i/22)+1&&r.week===i%22+1,'weekly chronology '+(i+1));
    const b=r.bridge,totals=tally(r.rawRecentPostings);
    check(b.from.cash===previous.cash&&b.from.debt===previous.debt,'week bridge opening mismatch '+i);
    check(isDeepStrictEqual(totals,Object.fromEntries(Object.entries(b.byCategory).filter(([,v])=>v!==0)))||
      Object.keys({...totals,...b.byCategory}).every(k=>amount(totals,k)===amount(b.byCategory,k)),'weekly postings mismatch '+i);
    check(b.to.cash-b.from.cash===net(totals)&&b.to.debt-b.from.debt===amount(totals,'income:loan')-amount(totals,'expense:loan_repayment'),'weekly cash/debt mismatch '+i);
    previous={cash:b.to.cash,debt:b.to.debt,byCategory:{},complete:true};
  }
  accountingPass=validBridge(lifetime)&&validBridge(tail);
  check(accountingPass===terminal.accountingVerified,'terminal accounting classification differs');
  let decoded:unknown=null,decodeSucceeded=false;
  try{decoded=decodeGameSave(read('terminal-primary.raw').toString('utf8'));decodeSucceeded=!!decoded;}catch{/* raw invalid primary retained */}
  persistencePass=decodeSucceeded&&isDeepStrictEqual(memory,decoded)&&terminal.committedSavePoints>0&&
    terminal.committedSavePoints===terminal.verifiedCommittedSavePoints&&terminal.committedSavePoints===terminal.primaryWriteCompletions;
  check((decodeSucceeded&&isDeepStrictEqual(memory,decoded))===terminal.memoryMatchesPersisted,'terminal persisted equality differs');
  const resultRows=events.filter(r=>r.result);
  check(resultRows.length<=1,'duplicate result');
  observedOutcome=resultRows[0]?.result?.status??null;
  if(comparisonStatus==='COMPLETED_COMPARISON')check(resultRows.length===1&&manifest.terminalWritten&&accountingPass&&persistencePass,'completed comparison has missing material evidence');
  integrity=findings.length===0;
}catch(error){findings.push(error instanceof Error?error.message:String(error));}
const report={kind:'AP3-raw-audit-v2',purpose:'raw-evidence-only-not-acceptance',scenarioId,revision,
  rawIntegrity:integrity?'PASS':'FAIL',accountingReconciled:accountingPass,primaryAndMemoryVerified:persistencePass,
  comparisonStatus,observedOutcome,terminalError,settledRows,findings};
fs.writeFileSync(resolvedOut,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(report));
if(!integrity||!accountingPass||!persistencePass)process.exitCode=1;
