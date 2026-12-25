#!/usr/bin/env node
// P1/P4: look for an actual recruitment attempt in season six, not just
// the zero-player snapshot at the end of season five.
const fs=require('node:fs');
const path=process.argv[2];
if(!path||!fs.existsSync(path)){console.error('TEST_ERROR: missing six-season log');process.exit(2);}
const records=fs.readFileSync(path,'utf8').split(/\r?\n/).flatMap(line=>{const i=line.indexOf('{');if(i<0)return [];try{return [JSON.parse(line.slice(i))];}catch{return [];}});
const results=records.filter(x=>x.result).map(x=>x.result);
if(results.length!==1){console.error('TEST_ERROR: expected one result');process.exit(2);}
const outcome=records.filter(x=>x.recruitmentOutcome&&x.season===6);
const retirement=records.filter(x=>x.retirementAudit&&x.season===5);
if(outcome.length!==1){console.error('TEST_ERROR: missing/duplicate season-six recruitment evidence',outcome.length);process.exit(2);}
const x=outcome[0],verdict=x.after>=11?'PASS':'FAIL';
console.log(JSON.stringify({diagnostic:'AP3-P1-P4-season-boundary',status:verdict,season5Retirement:retirement,season6Recruitment:x,
 note:verdict==='PASS'?'Season-six recruitment restored at least 11 players':'Recruitment did not restore a full XI; inspect transfer eligibility and budgets'}));
// FAIL describes gameplay; only missing/malformed evidence returns nonzero.
