/** Independent raw evidence for an explicitly selected V2 comparison run.
 * No acceptance status is produced by this module. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import type { GameState } from '../src/context/GameContext';
import { getAccountingEntries, getArchivedTransactionCount } from '../src/lib/economyHistory';
import { POLICY_ID, type Strategy, type StadiumPolicy } from './ap3-manager-policy-v2';

export const REFERENCE_REVISION='6e59839670b2d73449db46170565b8b77baa4797';
const REFERENCE_MANIFEST_SHA256='11c54cfcb4159a26043e4d50b20a3da6d66df0258ec2ac3a5922473d9b463b1d';
const REFERENCE_PLAN_SHA256='eb25d091dd2325e2bcb05fee9bf0e6e1901aff21f1cbab42ab69f44a0559c13e';
const sha=(data:Buffer|string)=>createHash('sha256').update(data).digest('hex');
type Scenario={division:number;strategy:Strategy;seed:string;seasons:number;policy:StadiumPolicy;lineupMode:'legacy442'|'uniform'};
const sum=(values:Record<string,number>,key:string)=>values[key]??0;

export function ledgerSnapshot(state:GameState){
  const entries=getAccountingEntries(state.economy);
  const byCategory:Record<string,number>={};
  for(const entry of entries){
    const key=entry.type+':'+entry.category;
    byCategory[key]=(byCategory[key]??0)+entry.amount;
  }
  return {season:state.season,week:state.week,cash:state.budget,debt:state.economy.debt,
    bankrupt:state.economy.isBankrupt,transactionSequence:state.economy.transactionSequence,
    accountedCount:state.economy.transactions.length+getArchivedTransactionCount(state.economy.archivedWeeks),
    historyIncompleteThroughSeason:state.economy.historyIncompleteThroughSeason,byCategory};
}
type Ledger=ReturnType<typeof ledgerSnapshot>;
const subtract=(a:Record<string,number>,b:Record<string,number>)=>Object.fromEntries(
  [...new Set([...Object.keys(a),...Object.keys(b)])].sort().map(k=>[k,sum(a,k)-sum(b,k)]));
const net=(v:Record<string,number>)=>Object.entries(v).reduce((n,[k,x])=>n+(k.startsWith('income:')?x:-x),0);
export function bridge(from:Ledger,to:Ledger){
  const byCategory=subtract(to.byCategory,from.byCategory);
  const cashDelta=to.cash-from.cash,debtDelta=to.debt-from.debt;
  const ledgerNet=net(byCategory),loanNet=sum(byCategory,'income:loan')-sum(byCategory,'expense:loan_repayment');
  return {from:{season:from.season,week:from.week,cash:from.cash,debt:from.debt,transactionSequence:from.transactionSequence},
    to:{season:to.season,week:to.week,cash:to.cash,debt:to.debt,transactionSequence:to.transactionSequence},
    cashDelta,ledgerNet,cashMismatch:cashDelta-ledgerNet,debtDelta,loanNet,debtMismatch:debtDelta-loanNet,byCategory,
    nonnegativeCategoryDeltas:Object.values(byCategory).every(n=>Number.isSafeInteger(n)&&n>=0),
    complete:from.historyIncompleteThroughSeason===0&&to.historyIncompleteThroughSeason===0&&
      from.accountedCount===from.transactionSequence&&to.accountedCount===to.transactionSequence};
}
const validBridge=(b:ReturnType<typeof bridge>)=>b.complete&&b.nonnegativeCategoryDeltas&&b.cashMismatch===0&&b.debtMismatch===0;

export class RawEvidence {
  readonly directory:string;
  readonly scenarioId:string;
  readonly revision:string;
  private eventCount=0;
  private terminalWritten=false;
  private meta:Record<string,unknown>;
  constructor(scenario:Scenario){
    const scenarioId=process.env.AP3_SCENARIO_ID,dir=process.env.AP3_RAW_DIR,revision=process.env.AP3_SOURCE_REVISION;
    assert.ok(scenarioId&&/^[a-zA-Z0-9._-]+$/.test(scenarioId),'Explicit AP3_SCENARIO_ID required');
    assert.ok(dir,'Explicit AP3_RAW_DIR required (new, empty per scenario)');
    assert.ok(revision&&/^[0-9a-f]{40}$/i.test(revision),'Explicit AP3_SOURCE_REVISION required');
    assert.equal(execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),revision,'checkout revision mismatch');
    assert.equal(execFileSync('git',['status','--porcelain','--untracked-files=no'],{encoding:'utf8'}).trim(),'','tracked source must be clean');
    const manifest=fs.readFileSync('scripts/ap3-reference/ap3-material-manifest-v1.json');
    assert.equal(sha(manifest),REFERENCE_MANIFEST_SHA256);
    const planBytes=fs.readFileSync('scripts/ap3-reference/ap3-candidate-test-plan.json');
    assert.equal(sha(planBytes),REFERENCE_PLAN_SHA256);
    const plan=JSON.parse(planBytes.toString('utf8'));
    assert.equal(plan.manifestHash,REFERENCE_MANIFEST_SHA256);
    assert.equal(plan.jobs.length,120);
    const job=plan.jobs.find((j:{id:string})=>j.id===scenarioId);
    if(job){
      assert.deepEqual([job.division,job.strategy,job.seed,job.seasons,job.policy],
        [scenario.division,scenario.strategy,scenario.seed,scenario.seasons,scenario.policy]);
      assert.equal(scenario.lineupMode,'uniform','frozen plan uses uniform lineup mode');
    }else{
      assert.ok(scenarioId.startsWith('diagnostic-')&&process.env.AP3_DIAGNOSTIC_REASON,'Non-plan case requires a specific diagnostic reason');
    }
    const sourcePaths=['scripts/ap3-manager-policy-v2.ts','scripts/ap3-economy-stress-v2.ts','scripts/ap3-raw-evidence-v2.ts',
      'scripts/ap3-r2-tactical-coverage.ts','scripts/ap3-reference/ap3-material-manifest-v1.json','scripts/ap3-reference/ap3-candidate-test-plan.json',
      'src/context/GameContext.tsx','src/lib/aiSquadDevelopment.ts','src/lib/economy.ts','src/lib/economyPreview.ts',
      'src/lib/loans.ts','src/platform/storage.ts','src/platform/saveCodec.ts','src/data/ap2Harness.ts','package-lock.json'];
    const sourceSha256=Object.fromEntries(sourcePaths.map(p=>[p,sha(fs.readFileSync(p))]));
    this.directory=path.resolve(dir);
    this.scenarioId=scenarioId;this.revision=revision;
    fs.mkdirSync(path.dirname(this.directory),{recursive:true});
    fs.mkdirSync(this.directory); // refuse to overwrite prior evidence
    this.meta={kind:'AP3-v2-run-manifest',purpose:'comparison-only-not-acceptance',scenarioId,scenario,revision,
      policyId:POLICY_ID,evidenceSchema:'ap3-raw-v2.1-manager-action-chronology',referenceRevision:REFERENCE_REVISION,referenceManifestSha256:sha(manifest),referencePlanSha256:sha(planBytes),sourceSha256,
      githubRunId:process.env.GITHUB_RUN_ID??null,diagnosticReason:job?null:process.env.AP3_DIAGNOSTIC_REASON,node:process.version};
    this.write('manifest-start.json',this.meta);
    fs.writeFileSync(this.filename('events.jsonl'),'');
  }
  private filename(name:string){return path.join(this.directory,name);}
  private write(name:string,value:unknown){fs.writeFileSync(this.filename(name),JSON.stringify(value,null,2)+'\n');}
  emit(row:Record<string,unknown>,mirror=false){
    const event={...row,rawScenarioId:this.scenarioId,rawRevision:this.revision,managerPolicyId:POLICY_ID,rawSequence:++this.eventCount};
    const line=JSON.stringify(event);
    fs.appendFileSync(this.filename('events.jsonl'),line+'\n');
    if(mirror)console.log(line);
  }
  output(line:string){try{const row=JSON.parse(line);this.emit(row,true);}catch(error){
    // A non-JSON line is not converted into test evidence. I/O errors must fail.
    if(!(error instanceof SyntaxError))throw error;
    this.emit({kind:'runner-text',line},true);
  }}
  initial(state:GameState){this.write('initial-state.json',state);}
  terminal(args:{initial:GameState;expectedMemory:string;persistedRaw:string;persisted:{status:string;state?:unknown};
    lastSync:GameState;lastSettlement:GameState|null;lastSettlementKey:string|null;error:unknown;blocked:boolean;weeks:number;stage:string;
    committedSavePoints:number;verifiedCommittedSavePoints:number;primaryWriteCompletions:number}){
    const memory=JSON.parse(args.expectedMemory) as GameState;
    const initial=ledgerSnapshot(args.initial),actual=ledgerSnapshot(memory),syncLedger=ledgerSnapshot(args.lastSync);
    const lastSettlement=args.lastSettlement?ledgerSnapshot(args.lastSettlement):null;
    const lifetime=bridge(initial,actual);
    const sinceSettlement=lastSettlement?bridge(lastSettlement,actual):bridge(initial,actual);
    const persistedValid=args.persisted.status==='valid';
    const memoryMatchesPersisted=persistedValid&&isDeepStrictEqual(args.persisted.state,memory);
    let persistedLedger:Ledger|null=null;
    if(persistedValid){try{persistedLedger=ledgerSnapshot(args.persisted.state as GameState);}catch{/* invalid persisted shape stays explicitly unavailable */}}
    const terminal={kind:'AP3-terminal-bridge-v2',scenarioId:this.scenarioId,revision:this.revision,policyId:POLICY_ID,
      stage:args.stage,weeks:args.weeks,blocked:args.blocked,error:args.error instanceof Error?{name:args.error.name,message:args.error.message,stack:args.error.stack}:args.error??null,
      actualCommitted:actual,lastVerifiedSync:syncLedger,lastSettlement,lastSettlementKey:args.lastSettlementKey,
      persistedStatus:args.persisted.status,persistedLedger,memoryMatchesPersisted,lifetime,sinceSettlement,
      committedSavePoints:args.committedSavePoints,verifiedCommittedSavePoints:args.verifiedCommittedSavePoints,primaryWriteCompletions:args.primaryWriteCompletions,
      accountingVerified:validBridge(lifetime)&&validBridge(sinceSettlement),
      persistenceVerified:memoryMatchesPersisted&&persistedLedger!==null&&args.committedSavePoints>0&&args.committedSavePoints===args.verifiedCommittedSavePoints&&args.committedSavePoints===args.primaryWriteCompletions};
    // Keep actual committed JSON and raw persisted bytes independent. Missing
    // persistence is explicit, never manufactured from the in-memory state.
    fs.writeFileSync(this.filename('terminal-memory.json'),args.expectedMemory);
    fs.writeFileSync(this.filename('terminal-primary.raw'),args.persistedRaw);
    this.write('terminal-persisted-status.json',args.persisted);
    this.write('last-synced-state.json',args.lastSync);
    if(args.lastSettlement)this.write('last-settled-state.json',args.lastSettlement);
    this.write('terminal-bridge.json',terminal);
    this.terminalWritten=true;this.emit(terminal,true);
    return terminal;
  }
  finish(status:'COMPLETED_COMPARISON'|'FAILED_COMPARISON'){
    const files=fs.readdirSync(this.directory).filter(n=>n!=='manifest-final.json').sort().map(name=>{
      const bytes=fs.readFileSync(this.filename(name));return {name,bytes:bytes.length,sha256:sha(bytes)};
    });
    this.write('manifest-final.json',{...this.meta,status,terminalWritten:this.terminalWritten,eventCount:this.eventCount,files});
    assert.ok(this.terminalWritten||status==='FAILED_COMPARISON','missing terminal evidence');
  }
}
