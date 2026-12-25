#!/usr/bin/env node
// AP3 cumulative rocket: P1, P1+P2, ... P1+...+P9.
// A game defect is a recorded finding; only a broken subtest halts execution.
// P10 is an optional additional interaction test and cannot be auto-approved.
const fs=require('node:fs'),cp=require('node:child_process');
const log=process.argv[2];
if(!log||!fs.existsSync(log)){console.error('TEST_ERROR: simulation log missing');process.exit(2);}
const run=cp.spawnSync(process.execPath,['scripts/ap3-individual-p-check.cjs',log],{encoding:'utf8'});
if(run.error||run.status===null||![0,1].includes(run.status)){console.error('TEST_ERROR: individual analyzer failed',run.stderr||run.error);process.exit(2);}
let report;
try{report=JSON.parse(run.stdout.trim().split('\n').at(-1));}catch(e){console.error('TEST_ERROR: invalid analyzer JSON',run.stdout,run.stderr);process.exit(2);}
if(!Array.isArray(report.verdicts)||report.verdicts.length!==9){console.error('TEST_ERROR: missing P1-P9 verdicts');process.exit(2);}
const stages=[];
for(let n=1;n<=9;n++){
 const checks=report.verdicts.slice(0,n);
 const expected=Array.from({length:n},(_,i)=>'P'+(i+1));
 if(checks.some((v,i)=>v.id!==expected[i]||!['PASS','FAIL','INCONCLUSIVE'].includes(v.status)||!v.evidence)){
  console.error('TEST_ERROR: invalid evidence at cumulative stage '+n);process.exit(2);
 }
 const stage={stage:n,scope:expected,verdicts:checks,passed:checks.filter(v=>v.status==='PASS').length,required:n,
  status:checks.every(v=>v.status==='PASS')?'PASS':checks.some(v=>v.status==='FAIL')?'FAIL':'INCONCLUSIVE'};
 stages.push(stage);
 console.log('CUMULATIVE STAGE '+n+' '+expected.join('+')+' '+stage.status+' ('+stage.passed+'/'+n+')');
}
const summary={diagnostic:'AP3-cumulative-P1-P9-v2',stages,passedStages:stages.filter(s=>s.status==='PASS').length,
 requiredStages:9,allPassed:stages.every(s=>s.status==='PASS'),
 p10:{status:'OPTIONAL_NOT_RUN',reason:'Add a separate P10 interaction test if required; never count as PASS without execution'},
 note:'Cumulative verdict aggregation from one simulation; dedicated interaction scenarios still required for full cross-test coverage'};
fs.writeFileSync('ap3-p1-p10-results.json',JSON.stringify(summary,null,2)+'\n');
console.log('AP3 CUMULATIVE RESULT '+JSON.stringify({passedStages:summary.passedStages,requiredStages:9,allPassed:summary.allPassed,p10:summary.p10.status}));
