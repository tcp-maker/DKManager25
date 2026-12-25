#!/usr/bin/env node
// AP3 K5: P1 career continuity + P2 recruitment + P3 economic solvency/accounting.
// P10_5 compares independent matched-seed cautious/balanced six-season scenarios.
const fs=require('node:fs');
const files=process.argv.slice(2);
if(files.length!==2||files.some(f=>!fs.existsSync(f))){console.error('TEST_ERROR: require two six-season logs');process.exit(2);}
function parse(f){
 const rows=fs.readFileSync(f,'utf8').split(/\r?\n/).flatMap(line=>{const i=line.indexOf('{');if(i<0)return [];try{return [JSON.parse(line.slice(i))];}catch{return [];}});
 const results=rows.filter(x=>x.result).map(x=>x.result);
 if(results.length!==1)throw Error('expected exactly one simulation result in '+f);
 return {result:results[0],recruit:rows.filter(x=>x.recruitmentOutcome),retire:rows.filter(x=>x.retirementAudit),academy:rows.filter(x=>x.academyTransitionAudit),diagnostics:rows.filter(x=>x.rootCauseAudit),rosterBlocks:rows.filter(x=>x.rosterBlock===true)};
}
let a,b;try{[a,b]=files.map(parse);}catch(e){console.error('TEST_ERROR:',e.message);process.exit(2);}
if(a.result.strategy!=='cautious'||b.result.strategy!=='balanced'||a.result.division!==b.result.division||a.result.club!==b.result.club||a.result.weeks!==b.result.weeks||a.result.weeks<132){console.error('TEST_ERROR: unmatched or insufficient scenarios');process.exit(2);}
function assess(x){
 const r=x.retire.find(e=>e.season===5&&e.week===22);
 const n=x.recruit.find(e=>e.season===6);
 const academy=x.academy.find(e=>e.season===6);
 if(!r||!n||!academy||!x.recruit.length)throw Error('missing boundary/recruitment evidence');
 const boundary=academy.before===r.after&&academy.after===n.before&&academy.signed===academy.after-academy.before&&academy.signed>=0&&n.after>=11;
 const shortAffordable=x.recruit.filter(e=>e.after<11&&e.affordableAfter>0);
 const windowsValid=x.recruit.every(e=>Number.isFinite(e.before)&&Number.isFinite(e.after)&&Number.isFinite(e.affordableAfter)&&e.after>=e.before);
 const q=x.result,solvent=q.status!=='bankrupt'&&q.status!=='blocked';
 const economicFields=['cash','minCash','maxDebt','finalDebt','equity','loanTotal','interest','operating','transactions'];
 const economicNumbersValid=economicFields.every(k=>Number.isFinite(q[k]));
 const debtNonnegative=q.finalDebt>=0&&q.maxDebt>=0;
 const checkpoints=Array.isArray(q.economicCheckpoints)?q.economicCheckpoints:[];
 const checkpointPresent=checkpoints.some(c=>c.season===5);
 const accountingActivity=q.transactions>0;
 const season6Recruitments=x.recruit.filter(e=>e.season===6);
 const season5Retirements=x.retire.filter(e=>e.season===5&&e.week===22);
 const p4=season5Retirements.length===1&&season6Recruitments.length===1&&boundary&&season6Recruitments[0].after>=11;
 // P5: distinguish a normal end-of-season retirement snapshot from an actual blocked career.
 const validClassification=['complete','partial','blocked','bankrupt'].includes(q.status);
 // A fixed six-season stress horizon can legitimately return 'partial': the career is ongoing.
 const careerComplete=(q.status==='complete'||q.status==='partial')&&q.weeks>=132&&q.season>=6;
 const noActualRosterBlock=x.rosterBlocks.length===0;
 const retirementIsSettlementSnapshot=r.after<11&&academy.before===r.after&&n.after>=11;
 const p5=validClassification&&careerComplete&&noActualRosterBlock&&retirementIsSettlementSnapshot;
 const p1=solvent&&boundary;
 const p2=solvent&&windowsValid&&shortAffordable.length===0;
 const p3=solvent&&economicNumbersValid&&debtNonnegative&&checkpointPresent&&accountingActivity;
 return {strategy:q.strategy,status:q.status,retirementAfter:r.after,academySigned:academy.signed,season6Before:n.before,season6After:n.after,
  recruitmentWindows:x.recruit.length,shortAffordable:shortAffordable.length,windowsValid,
  economy:{cash:q.cash,minCash:q.minCash,finalDebt:q.finalDebt,equity:q.equity,interest:q.interest,transactions:q.transactions,checkpointCount:checkpoints.length,checkpointPresent,economicNumbersValid,debtNonnegative},
  seasonBoundary:{season5RetirementEvents:season5Retirements.length,season6RecruitmentEvents:season6Recruitments.length,academyBefore:academy.before,academyAfter:academy.after},
  P1:p1?'PASS':'FAIL',P2:p2?'PASS':'FAIL',P3:p3?'PASS':'FAIL',P4:p4?'PASS':'FAIL',P5:p5?'PASS':'FAIL',classification:{validClassification,careerComplete,noActualRosterBlock,retirementIsSettlementSnapshot,rosterBlockCount:x.rosterBlocks.length}};
}
let ca,cb;try{ca=assess(a);cb=assess(b);}catch(e){console.error('TEST_ERROR:',e.message);process.exit(2);}
const passed=x=>['P1','P2','P3','P4','P5'].every(k=>x[k]==='PASS');
const k5={status:passed(ca)?'PASS':'FAIL',evidence:ca,scenario:'fresh six-season cautious P1+P2+P3+P4+P5 career/recruitment/economy'};
const p10={status:passed(ca)&&passed(cb)?'PASS':'FAIL',evidence:{cautious:ca,balanced:cb},scenario:'independent matched-seed cross-strategy P1+P2+P3+P4+P5 interaction'};
const report={diagnostic:'AP3-K5-P10-independent-v1',stage:5,scope:['P1','P2','P3','P4','P5'],cumulative:k5,p10,stageStatus:k5.status==='PASS'&&p10.status==='PASS'?'PASS':'FAIL',limitations:'P5 verifies career completion versus season-settlement shortage and absence of actual roster-block events, not all classification edge cases; P3 checks solvency, numeric accounting outputs, nonnegative debt, activity and checkpoint presence; does not establish optimal economic balance'};
fs.writeFileSync('ap3-k5-p10-results.json',JSON.stringify(report,null,2)+'\n');
console.log('K5 '+k5.status+'; P10_5 '+p10.status+'; stage '+report.stageStatus);
console.log(JSON.stringify(report));
if(report.stageStatus!=='PASS')process.exitCode=1;
