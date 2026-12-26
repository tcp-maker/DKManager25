#!/usr/bin/env node
// K1: independent P1 career continuity plus mandatory P10 cross-strategy interaction.
const fs=require('node:fs');
const files=process.argv.slice(2);
if(files.length!==2||files.some(f=>!fs.existsSync(f))){console.error('TEST_ERROR: require two six-season simulation logs');process.exit(2);}
function parse(f){
 const rows=fs.readFileSync(f,'utf8').split(/\r?\n/).flatMap(line=>{const i=line.indexOf('{');if(i<0)return [];try{return [JSON.parse(line.slice(i))];}catch{return [];}});
 const results=rows.filter(x=>x.result).map(x=>x.result);
 if(results.length!==1)throw Error('expected exactly one simulation result in '+f);
 return {result:results[0],recruit:rows.filter(x=>x.recruitmentOutcome),retire:rows.filter(x=>x.retirementAudit),academy:rows.filter(x=>x.academyTransitionAudit)};
}
let a,b;try{[a,b]=files.map(parse);}catch(e){console.error('TEST_ERROR:',e.message);process.exit(2);}
if(a.result.strategy!=='cautious'||b.result.strategy!=='balanced'||a.result.division!==b.result.division||a.result.club!==b.result.club||a.result.weeks!==b.result.weeks||a.result.weeks<132){console.error('TEST_ERROR: unmatched or insufficient scenarios');process.exit(2);}
function continuity(x){
 const r=x.retire.find(e=>e.season===5&&e.week===22);
 const n=x.recruit.find(e=>e.season===6);
 const academy=x.academy.find(e=>e.season===6);
 if(!r||!n||!academy)throw Error('missing season-boundary or academy evidence');
 return {before:r.before,afterRetirement:r.after,season6Before:n.before,season6After:n.after,affordableAfter:n.affordableAfter,academyBefore:academy.before,academyAfter:academy.after,academySigned:academy.signed,
  passed:x.result.status!=='blocked'&&x.result.status!=='bankrupt'&&academy.before===r.after&&academy.after===n.before&&academy.signed===academy.after-academy.before&&academy.signed>=0&&n.after>=11};
}
let ca,cb;try{ca=continuity(a);cb=continuity(b);}catch(e){console.error('TEST_ERROR:',e.message);process.exit(2);}
const k1={status:ca.passed?'PASS':'FAIL',evidence:ca,scenario:'fresh six-season cautious simulation'};
const p10={status:ca.passed&&cb.passed?'PASS':'FAIL',evidence:{cautious:ca,balanced:cb},scenario:'independent matched-seed cross-strategy season-boundary interaction'};
const report={diagnostic:'AP3-K1-P10-independent-v2',stage:1,scope:['P1'],cumulative:k1,p10,stageStatus:k1.status==='PASS'&&p10.status==='PASS'?'PASS':'FAIL'};
fs.writeFileSync('ap3-k1-p10-results.json',JSON.stringify(report,null,2)+'\n');
console.log('K1 '+k1.status+'; P10_1 '+p10.status+'; stage '+report.stageStatus);
console.log(JSON.stringify(report));

if(report.stageStatus!=='PASS') process.exitCode=1;
