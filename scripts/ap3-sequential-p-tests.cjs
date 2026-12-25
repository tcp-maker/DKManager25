#!/usr/bin/env node
// Sequential P1..P10 diagnostic execution. Stop only on a broken subtest,
// not on a valid FAIL/INCONCLUSIVE finding about the game.
const fs=require('node:fs'),cp=require('node:child_process');
const log=process.argv[2];
if(!log||!fs.existsSync(log)){console.error('TEST_ERROR: simulation log missing');process.exit(2);}
const run=cp.spawnSync(process.execPath,['scripts/ap3-individual-p-check.cjs',log],{encoding:'utf8'});
if(run.error||run.status===null||![0,1].includes(run.status)){console.error('TEST_ERROR: individual analyzer failed',run.stderr||run.error);process.exit(2);}
let report;
try{report=JSON.parse(run.stdout.trim().split('\n').at(-1));}catch(e){console.error('TEST_ERROR: invalid analyzer JSON',run.stdout,run.stderr);process.exit(2);}
const verdicts=report.verdicts;
if(!Array.isArray(verdicts)||verdicts.length!==9){console.error('TEST_ERROR: missing P1-P9 verdicts');process.exit(2);}
const completed=[];
for(let n=1;n<=10;n++){
 const id='P'+n;
 let v;
 if(n<10){
  v=verdicts[n-1];
  if(v.id!==id||!['PASS','FAIL','INCONCLUSIVE'].includes(v.status)||!v.evidence){console.error('TEST_ERROR at '+id+': malformed or missing verdict');process.exit(2);}
 }else{
  const passed=completed.filter(x=>x.status==='PASS').length;
  v={id,status:passed===9?'INCONCLUSIVE':'NOT_READY',reason:passed===9?'P10 combined interaction test not yet implemented; no automatic PASS':'P1-P9 not all passed; P10 cannot be accepted',evidence:{individualPassed:passed,individualTotal:9}};
 }
 completed.push(v);
 console.log('SUBTEST '+id+' '+v.status+' '+JSON.stringify(v.evidence));
 // Game defects are valid results; do not stop the sequence for FAIL or INCONCLUSIVE.
}
const summary={diagnostic:'AP3-P1-P10-sequential-v1',completed:completed.length,passed:completed.filter(x=>x.status==='PASS').length,required:10,allPassed:completed.every(x=>x.status==='PASS'),verdicts:completed};
fs.writeFileSync('ap3-p1-p10-results.json',JSON.stringify(summary,null,2)+'\n');
console.log('AP3 P1-P10 RESULT '+JSON.stringify({completed:summary.completed,passed:summary.passed,required:10,allPassed:summary.allPassed}));
