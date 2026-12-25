#!/usr/bin/env node
// AP3 K2 = P1 + P2; mandatory independent P10_2 across cautious and balanced strategies.
const fs=require('node:fs');
const files=process.argv.slice(2);
if(files.length!==2||files.some(f=>!fs.existsSync(f))){console.error('TEST_ERROR: require two fresh six-season simulation logs');process.exit(2);}
function parse(f){
 const rows=fs.readFileSync(f,'utf8').split(/\r?\n/).flatMap(line=>{const i=line.indexOf('{');if(i<0)return [];try{return [JSON.parse(line.slice(i))];}catch{return [];}});
 const results=rows.filter(x=>x.result).map(x=>x.result);
 if(results.length!==1)throw Error('expected exactly one simulation result in '+f);
 return {result:results[0],recruit:rows.filter(x=>x.recruitmentOutcome),retire:rows.filter(x=>x.retirementAudit),academy:rows.filter(x=>x.academyTransitionAudit)};
}
let a,b;try{[a,b]=files.map(parse);}catch(e){console.error('TEST_ERROR:',e.message);process.exit(2);}
if(a.result.strategy!=='cautious'||b.result.strategy!=='balanced'||a.result.division!==b.result.division||a.result.club!==b.result.club||a.result.weeks!==b.result.weeks||a.result.weeks<132){console.error('TEST_ERROR: unmatched or insufficient scenarios');process.exit(2);}
function assess(x){
 const r=x.retire.find(e=>e.season===5&&e.week===22);
 const n=x.recruit.find(e=>e.season===6);
 const academy=x.academy.find(e=>e.season===6);
 if(!r||!n||!academy||!x.recruit.length)throw Error('missing retirement, academy, or recruitment evidence');
 const boundary=academy.before===r.after&&academy.after===n.before&&academy.signed===academy.after-academy.before&&academy.signed>=0&&n.after>=11;
 const shortAffordable=x.recruit.filter(e=>e.after<11&&e.affordableAfter>0);
 const windowsValid=x.recruit.every(e=>Number.isFinite(e.before)&&Number.isFinite(e.after)&&Number.isFinite(e.affordableAfter)&&e.after>=e.before);
 const playable=x.result.status!=='blocked'&&x.result.status!=='bankrupt';
 return {strategy:x.result.strategy,retirementAfter:r.after,academySigned:academy.signed,season6Before:n.before,season6After:n.after,recruitmentWindows:x.recruit.length,shortAffordable:shortAffordable.length,windowsValid,playable,
  p1Passed:playable&&boundary,p2Passed:playable&&windowsValid&&shortAffordable.length===0};
}
let ca,cb;try{ca=assess(a);cb=assess(b);}catch(e){console.error('TEST_ERROR:',e.message);process.exit(2);}
const k2={status:ca.p1Passed&&ca.p2Passed?'PASS':'FAIL',evidence:ca,scenario:'fresh six-season cautious P1+P2 career/recruitment simulation'};
const p10={status:ca.p1Passed&&ca.p2Passed&&cb.p1Passed&&cb.p2Passed?'PASS':'FAIL',evidence:{cautious:ca,balanced:cb},scenario:'independent matched-seed cross-strategy P1+P2 interaction'};
const report={diagnostic:'AP3-K2-P10-independent-v1',stage:2,scope:['P1','P2'],cumulative:k2,p10,stageStatus:k2.status==='PASS'&&p10.status==='PASS'?'PASS':'FAIL'};
fs.writeFileSync('ap3-k2-p10-results.json',JSON.stringify(report,null,2)+'\n');
console.log('K2 '+k2.status+'; P10_2 '+p10.status+'; stage '+report.stageStatus);
console.log(JSON.stringify(report));
if(report.stageStatus!=='PASS')process.exitCode=1;
