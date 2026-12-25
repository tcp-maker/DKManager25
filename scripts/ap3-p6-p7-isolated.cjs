#!/usr/bin/env node
// Isolated P6 comparison, P7 regression evidence. A gameplay finding is
// reported as FAIL without masking technical errors.
const fs=require('node:fs');
const files=process.argv.slice(2);
if(files.length!==3||files.some(p=>!fs.existsSync(p))){console.error('TEST_ERROR: require cautious, balanced, and regression logs');process.exit(2);}
function parse(file){const rows=fs.readFileSync(file,'utf8').split(/\r?\n/).flatMap(s=>{const i=s.indexOf('{');if(i<0)return [];try{return [JSON.parse(s.slice(i))];}catch{return [];}});const results=rows.filter(x=>x.result).map(x=>x.result);if(results.length!==1)throw Error('expected exactly one simulation result in '+file);return {rows,result:results[0]};}
let a,b,c;try{[a,b,c]=files.map(parse);}catch(e){console.error('TEST_ERROR:',e.message);process.exit(2);}
const recruitment=x=>x.rows.filter(r=>r.recruitmentOutcome);
const comparable=a.result.club===b.result.club&&a.result.division===b.result.division&&a.result.weeks===b.result.weeks&&a.result.strategy==='cautious'&&b.result.strategy==='balanced';
if(!comparable){console.error('TEST_ERROR: non-comparable P6 scenarios');process.exit(2);}
const p6Good=[a,b].every(x=>x.result.status!=='blocked'&&x.result.status!=='bankrupt'&&recruitment(x).length>=5&&recruitment(x).every(r=>r.after>=11));
const p7Good=c.result.status!=='blocked'&&c.result.status!=='bankrupt'&&c.result.finalMatchSquad>=11&&c.result.primaryQuotaFailures===0&&c.result.quotaRejectedWrites===0&&recruitment(c).length>=5;
const report={diagnostic:'AP3-isolated-P6-P7',P6:{status:p6Good?'PASS':'FAIL',cautious:{cash:a.result.cash,players:a.result.players,weeks:a.result.weeks},balanced:{cash:b.result.cash,players:b.result.players,weeks:b.result.weeks},note:'Matched-seed comparison; recruitment and career continuation'},P7:{status:p7Good?'PASS':'FAIL',strategy:c.result.strategy,weeks:c.result.weeks,finalMatchSquad:c.result.finalMatchSquad,quotaRejectedWrites:c.result.quotaRejectedWrites,primaryQuotaFailures:c.result.primaryQuotaFailures,note:'Independent balancedYouth career and storage regression; full regression suite still separate'}};
fs.writeFileSync('ap3-p6-p7-isolated.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
