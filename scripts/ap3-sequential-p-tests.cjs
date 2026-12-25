#!/usr/bin/env node
// AP3 cumulative rocket: P1, P1+P2, ... P1+...+P9.
// A game defect is a recorded finding; only a broken subtest halts execution.
// P10 is an optional additional interaction test and cannot be auto-approved.
const fs=require('node:fs'),cp=require('node:child_process');
const log=process.argv[2],isolated=process.argv[3];
if(!log||!fs.existsSync(log)){console.error('TEST_ERROR: simulation log missing');process.exit(2);}
const run=cp.spawnSync(process.execPath,['scripts/ap3-individual-p-check.cjs',log],{encoding:'utf8'});
if(run.error||run.status===null||![0,1].includes(run.status)){console.error('TEST_ERROR: individual analyzer failed',run.stderr||run.error);process.exit(2);}
let report;
try{report=JSON.parse(run.stdout.trim().split('\n').at(-1));}catch(e){console.error('TEST_ERROR: invalid analyzer JSON',run.stdout,run.stderr);process.exit(2);}
if(!Array.isArray(report.verdicts)||report.verdicts.length!==9){console.error('TEST_ERROR: missing P1-P9 verdicts');process.exit(2);}
// Merge independently produced P6/P7 evidence only when explicitly supplied.\nif(isolated){\n let data;try{data=JSON.parse(fs.readFileSync(isolated,'utf8'));}catch(e){console.error('TEST_ERROR: invalid isolated evidence',e.message);process.exit(2);}\n if(data.diagnostic!=='AP3-isolated-P6-P7'||!['PASS','FAIL'].includes(data.P6?.status)||!['PASS','FAIL'].includes(data.P7?.status)){console.error('TEST_ERROR: incomplete P6/P7 evidence');process.exit(2);}\n for(const n of [6,7]){const v=report.verdicts[n-1],p=data['P'+n];if(v.id!=='P'+n){console.error('TEST_ERROR: P verdict order mismatch');process.exit(2);}v.status=p.status;v.evidence={isolated:p,original:v.evidence};v.reason='Independent isolated scenario; see isolated test evidence';}\n}\n// Phase 1: assess all nine individual tests. Domain FAIL/INCONCLUSIVE is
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
 // Phase 2: cumulative verification; this reuses existing diagnostic evidence.
 // Independent interaction scenarios remain necessary before full acceptance.
 for(let n=1;n<=9;n++){
  const checks=individual.slice(0,n),scope=checks.map(v=>v.id);
  const stage={stage:n,scope,verdicts:checks,passed:checks.filter(v=>v.status==='PASS').length,
   required:n,status:checks.every(v=>v.status==='PASS')?'PASS':'INCONCLUSIVE'};
  stages.push(stage);
  console.log('CUMULATIVE STAGE '+n+' '+scope.join('+')+' '+stage.status);
 }
}else{
 console.log('PHASE 2 BLOCKED: individual P1-P9 '+individualPassed+'/9 PASS; no cumulative tests executed');
}
const summary={diagnostic:'AP3-two-phase-rocket-v3',individual,individualPassed,individualRequired:9,
 phase1Passed:individualGate,phase2Status:individualGate?'DIAGNOSTIC_ONLY':'BLOCKED',
 stages,phase2IndependentInteractionTestsComplete:false,
 p10:{status:'OPTIONAL_NOT_RUN',reason:'Activate where additional interactions require testing'},
 allPassed:false,note:'Phase 2 requires separate interaction scenarios, not only aggregation of individual verdicts'};
fs.writeFileSync('ap3-p1-p10-results.json',JSON.stringify(summary,null,2)+'\n');
console.log('AP3 TWO-PHASE RESULT '+JSON.stringify({individualPassed,individualRequired:9,phase2Status:summary.phase2Status,stagesExecuted:stages.length,p10:summary.p10.status}));
