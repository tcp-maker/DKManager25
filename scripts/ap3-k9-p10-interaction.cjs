#!/usr/bin/env node
// AP3 K9: cumulative P1-P9 within division 0; independent P9 season-boundary recovery in division 1.
// P10_9: compare strategies only within a common starting division/club.
// Promotion/relegation is observed via leaguePath, not confused with starting division or club identity.
const fs=require('node:fs');
const files=process.argv.slice(2);
if(files.length!==4||files.some(f=>!fs.existsSync(f))){console.error('TEST_ERROR: require four six-season logs');process.exit(2);}
function parse(f){
 const rows=fs.readFileSync(f,'utf8').split(/\r?\n/).flatMap(line=>{const i=line.indexOf('{');if(i<0)return [];try{return [JSON.parse(line.slice(i))];}catch{return [];}});
 const results=rows.filter(x=>x.result).map(x=>x.result);
 if(results.length!==1)throw Error('expected exactly one simulation result in '+f);
 return {result:results[0],recruit:rows.filter(x=>x.recruitmentOutcome),retire:rows.filter(x=>x.retirementAudit),academy:rows.filter(x=>x.academyTransitionAudit),diagnostics:rows.filter(x=>x.rootCauseAudit),rosterBlocks:rows.filter(x=>x.rosterBlock===true)};
}
let a,b,c,d;try{[a,b,c,d]=files.map(parse);}catch(e){console.error('TEST_ERROR:',e.message);process.exit(2);}
const sameStart=(x,y)=>x.result.division===y.result.division&&x.result.club===y.result.club;
const sufficient=x=>Number.isInteger(x.result.weeks)&&x.result.weeks>=132&&x.result.season>=6;
const checks={
 cautiousStrategy:a.result.strategy==='cautious',
 balancedStrategy:b.result.strategy==='balanced',
 youthStrategy:c.result.strategy==='balancedYouth',
 otherDivisionStrategy:d.result.strategy==='cautious',
 matchedDivision0:sameStart(a,b)&&sameStart(a,c),
 differentStartDivision:d.result.division!==a.result.division,
 otherDivisionClubPresent:typeof d.result.club==='string'&&d.result.club.length>0,
 sixSeasons:[a,b,c,d].every(sufficient),
 matchedHorizon:[b,c,d].every(x=>x.result.weeks===a.result.weeks)
};
if(Object.values(checks).some(v=>!v)){
 console.error('TEST_ERROR: scenario metadata mismatch',JSON.stringify({checks,scenarios:[a,b,c,d].map(x=>({club:x.result.club,division:x.result.division,strategy:x.result.strategy,weeks:x.result.weeks,season:x.result.season}))}));
 process.exit(2);
}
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
 const p9=season5Retirements.length===1&&season6Recruitments.length===1&&academy.before===r.after&&academy.after===n.before&&academy.signed===academy.after-academy.before&&n.after>=11&&n.after>=n.before&&noActualRosterBlock;
 const p1=solvent&&boundary;
 const p2=solvent&&windowsValid&&shortAffordable.length===0;
 const p3=solvent&&economicNumbersValid&&debtNonnegative&&checkpointPresent&&accountingActivity;
 return {strategy:q.strategy,status:q.status,retirementAfter:r.after,academySigned:academy.signed,season6Before:n.before,season6After:n.after,
  recruitmentWindows:x.recruit.length,shortAffordable:shortAffordable.length,windowsValid,
  economy:{cash:q.cash,minCash:q.minCash,finalDebt:q.finalDebt,equity:q.equity,interest:q.interest,transactions:q.transactions,checkpointCount:checkpoints.length,checkpointPresent,economicNumbersValid,debtNonnegative},
  seasonBoundary:{season5RetirementEvents:season5Retirements.length,season6RecruitmentEvents:season6Recruitments.length,academyBefore:academy.before,academyAfter:academy.after},
  P1:p1?'PASS':'FAIL',P2:p2?'PASS':'FAIL',P3:p3?'PASS':'FAIL',P4:p4?'PASS':'FAIL',P5:p5?'PASS':'FAIL',P6:(solvent&&x.recruit.length>=5&&x.recruit.every(e=>e.after>=11))?'PASS':'FAIL',P7:(solvent&&q.finalMatchSquad>=11&&q.primaryQuotaFailures===0&&q.quotaRejectedWrites===0&&x.recruit.length>=5)?'PASS':'FAIL',P8:(x.recruit.length>=5&&x.recruit.every(e=>Number.isFinite(e.before)&&Number.isFinite(e.after)&&e.after>=11))?'PASS':'FAIL',P9:p9?'PASS':'FAIL',classification:{validClassification,careerComplete,noActualRosterBlock,retirementIsSettlementSnapshot,rosterBlockCount:x.rosterBlocks.length}};
}
let ca,cb,cc,cd;try{ca=assess(a);cb=assess(b);cc=assess(c);cd=assess(d);}catch(e){console.error('TEST_ERROR:',e.message);process.exit(2);}
const passed=x=>['P1','P2','P3','P4','P5','P6','P7','P8','P9'].every(k=>x[k]==='PASS');
const k9={status:passed(ca)&&cd.P9==='PASS'?'PASS':'FAIL',evidence:{division0:ca,otherStartingDivisionP9:cd.P9,otherStartingDivisionRecruitment:{windows:cd.recruitmentWindows,season6After:cd.season6After,shortAffordable:cd.shortAffordable},otherStartingDivisionOtherChecks:Object.fromEntries(['P1','P2','P3','P4','P5','P6','P7','P8','P9'].map(k=>[k,cd[k]]))},scenario:'division 0 cumulative P1-P9; independently check P9 season-six recovery in another starting division'};
const crossStrategy=Number.isFinite(ca.economy.cash)&&Number.isFinite(cb.economy.cash)&&Number.isFinite(ca.economy.equity)&&Number.isFinite(cb.economy.equity)&&ca.recruitmentWindows>=5&&cb.recruitmentWindows>=5&&cc.recruitmentWindows>=5&&cd.recruitmentWindows>=5;
const p10={status:passed(ca)&&passed(cb)&&passed(cc)&&cd.P9==='PASS'&&crossStrategy?'PASS':'FAIL',evidence:{cautious:ca,balanced:cb,balancedYouth:cc,otherDivisionCautious:cd,crossStrategy,deltaCash:cb.economy.cash-ca.economy.cash,deltaEquity:cb.economy.equity-ca.economy.equity},scenario:'matched-seed strategy interactions within division 0, plus independent other-starting-division P9 season-boundary check'};
const report={diagnostic:'AP3-K9-P10-independent-v1',stage:9,scope:['P1','P2','P3','P4','P5','P6','P7','P8','P9'],cumulative:k9,p10,stageStatus:k9.status==='PASS'&&p10.status==='PASS'?'PASS':'FAIL',limitations:'P9 verifies exactly one season-five final-week retirement snapshot, one season-six recruitment event, academy transition consistency, recovery to at least 11 players and absence of actual roster-block events. P9 is independently checked in another starting division; other-division P1-P8 are diagnostic only. This does not test promotion/relegation mechanics, every career boundary, or long-term economic balance.'};
fs.writeFileSync('ap3-k9-p10-results.json',JSON.stringify(report,null,2)+'\n');
console.log('K9 '+k9.status+'; P10_9 '+p10.status+'; stage '+report.stageStatus);
console.log(JSON.stringify(report));
if(report.stageStatus!=='PASS')process.exitCode=1;
