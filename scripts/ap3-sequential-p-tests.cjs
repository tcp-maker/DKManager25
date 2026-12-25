#!/usr/bin/env node
// AP3 cumulative rocket: P1, P1+P2, ... P1+...+P9.
// A game defect is a recorded finding; only a broken subtest halts execution.
// P10 is mandatory at EACH cumulative stage; neither K nor P10 may be auto-approved.
const fs=require('node:fs'),cp=require('node:child_process');
const log=process.argv[2],isolated=process.argv[3];
if(!log||!fs.existsSync(log)){console.error('TEST_ERROR: simulation log missing');process.exit(2);}
const run=cp.spawnSync(process.execPath,['scripts/ap3-individual-p-check.cjs',log],{encoding:'utf8'});
if(run.error||run.status===null||![0,1].includes(run.status)){console.error('TEST_ERROR: individual analyzer failed',run.stderr||run.error);process.exit(2);}
let report;
try{report=JSON.parse(run.stdout.trim().split('\n').at(-1));}catch(e){console.error('TEST_ERROR: invalid analyzer JSON',run.stdout,run.stderr);process.exit(2);}
if(!Array.isArray(report.verdicts)||report.verdicts.length!==9){console.error('TEST_ERROR: missing P1-P9 verdicts');process.exit(2);}
// Merge independently produced P6/P7 evidence only when explicitly supplied.
if(isolated){
 let data;try{data=JSON.parse(fs.readFileSync(isolated,'utf8'));}catch(e){console.error('TEST_ERROR: invalid isolated evidence',e.message);process.exit(2);}
 if(data.diagnostic!=='AP3-isolated-P6-P7'||!['PASS','FAIL'].includes(data.P6?.status)||!['PASS','FAIL'].includes(data.P7?.status)){console.error('TEST_ERROR: incomplete P6/P7 evidence');process.exit(2);}
 for(const n of [6,7]){const v=report.verdicts[n-1],p=data['P'+n];if(v.id!=='P'+n){console.error('TEST_ERROR: P verdict order mismatch');process.exit(2);}v.status=p.status;v.evidence={isolated:p,original:v.evidence};v.reason='Independent isolated scenario; see isolated test evidence';}
}
// Phase 1: assess all nine individual tests. Domain FAIL/INCONCLUSIVE is
// recorded without stopping the diagnostic run; malformed tests stop immediately.
const individual=[];
for(let n=1;n<=9;n++){
 const v=report.verdicts[n-1],id='P'+n;
 if(!v||v.id!==id||!['PASS','FAIL','INCONCLUSIVE'].includes(v.status)||!v.evidence){
  console.error('TEST_ERROR: invalid individual subtest '+id);process.exit(2);
 }
 individual.push(v);
 console.log('INDIVIDUAL '+id+' '+v.status);
}
const individualPassed=individual.filter(v=>v.status==='PASS').length;
const individualGate=individualPassed===9;
const stages=[];
if(individualGate){
 // Stage evidence must come from genuine independent combined scenarios.
 // Until those scenarios and their mandatory P10 checks exist, fail closed.
 for(let n=1;n<=9;n++){
  const scope=individual.slice(0,n).map(v=>v.id);
  const stage={stage:n,scope,cumulative:{status:'NOT_RUN',reason:'Independent combined interaction simulation required'},
   p10:{status:'NOT_RUN',required:true,reason:'Mandatory cross-effect test for this stage'},
   status:'BLOCKED'};
  stages.push(stage);
  console.log('CUMULATIVE STAGE '+n+' '+scope.join('+')+' BLOCKED; P10_'+n+' REQUIRED_NOT_RUN');
 }
}else{
 console.log('PHASE 2 BLOCKED: individual P1-P9 '+individualPassed+'/9 PASS; no cumulative tests executed');
}
const summary={diagnostic:'AP3-two-phase-rocket-v4',individual,individualPassed,individualRequired:9,
 phase1Passed:individualGate,phase2Status:individualGate?'AWAITING_INDEPENDENT_K_AND_P10':'BLOCKED',
 stages,phase2IndependentInteractionTestsComplete:false,
 p10:{status:'REQUIRED_PER_STAGE',requiredCount:9,passedCount:0},
 allPassed:false,note:'Each K1-K9 requires an independent cumulative interaction test AND its own P10; no aggregated verdict is accepted'};
fs.writeFileSync('ap3-p1-p10-results.json',JSON.stringify(summary,null,2)+'\n');
console.log('AP3 TWO-PHASE RESULT '+JSON.stringify({individualPassed,individualRequired:9,phase2Status:summary.phase2Status,stagesExecuted:stages.length,p10:summary.p10.status}));
