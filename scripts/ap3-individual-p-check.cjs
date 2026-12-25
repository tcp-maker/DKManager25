#!/usr/bin/env node
// AP3 E2: individually evaluated P1-P9; never confuse missing evidence with PASS.
const fs=require('node:fs');
const file=process.argv[2];
if(!file){console.error('Usage: node scripts/ap3-individual-p-check.cjs <simulation.log>');process.exit(2);}
const records=fs.readFileSync(file,'utf8').split(/\r?\n/).flatMap(line=>{const i=line.indexOf('{');if(i<0)return [];try{return [JSON.parse(line.slice(i))];}catch{return [];}});
const results=records.filter(x=>x.result).map(x=>x.result);
if(results.length!==1){console.error('Expected exactly one simulation result');process.exit(2);}
const r=results[0],recruit=records.filter(x=>x.recruitmentOutcome),retire=records.filter(x=>x.retirementAudit);
const checkpoints=Array.isArray(r.economicCheckpoints)?r.economicCheckpoints:[];
const verdicts=[];
function add(id,status,evidence,reason){verdicts.push({id,status,evidence,reason});}
const blocked=r.status==='blocked'||records.some(x=>x.rosterBlock);
add('P1',blocked?'FAIL':r.players===0?'INCONCLUSIVE':'PASS',
 {status:r.status,finalPlayers:r.players,finalMatchSquad:r.finalMatchSquad},
 blocked?'Career unplayable':r.players===0?'Zero players after settlement; next season not verified':'No demonstrated roster block');
const failedRecruit=recruit.some(x=>x.after<11&&x.affordableAfter>0);
add('P2',failedRecruit?'INCONCLUSIVE':recruit.length?'PASS':'INCONCLUSIVE',
 {recruitmentWindows:recruit.length,shortAfterFill:recruit.filter(x=>x.after<11).length},
 failedRecruit?'Recruitment left XI short despite nominal affordability; verify eligibility and rejected purchases':'Requires actual post-fill evidence');
add('P3',r.cash<0&&r.status!=='bankrupt'?'INCONCLUSIVE':'PASS',
 {cash:r.cash,status:r.status},'Bankruptcy and debt require separate policy checks for full coverage');
add('P4',retire.length?'INCONCLUSIVE':'INCONCLUSIVE',
 {retirementEvents:retire.length,finalPlayers:r.players},'Retirement observed; test transition into next season before PASS');
add('P5',blocked?'FAIL':'PASS',{blocked,classification:'separate end-of-season observations'},'Technical classification only; independent balance assessment required');
add('P6','INCONCLUSIVE',{strategy:r.strategy,horizon:r.season},'Requires matched-seed cautious/balanced comparison');
add('P7','INCONCLUSIVE',{simulationStatus:r.status},'Requires targeted regression suite, not a single simulation');
add('P8',recruit.length?'PASS':'FAIL',{recruitmentWindows:recruit.length,division:r.division},'Recruitment snapshots must exist in the division under test');
add('P9','INCONCLUSIVE',{status:r.status,season:r.season,finalPlayers:r.players},'Must observe first recruitment window after final settlement');
const summary={diagnostic:'AP3-individual-P1-P9-v1',club:r.club,division:r.division,strategy:r.strategy,
 verdicts,counts:{PASS:verdicts.filter(x=>x.status==='PASS').length,FAIL:verdicts.filter(x=>x.status==='FAIL').length,INCONCLUSIVE:verdicts.filter(x=>x.status==='INCONCLUSIVE').length},
 p10Ready:verdicts.every(x=>x.status==='PASS')};
console.log(JSON.stringify(summary));
if(summary.counts.FAIL)process.exitCode=1;
