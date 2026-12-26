import fs from 'node:fs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {parseRows} from './ap3-material-metrics.mjs';
import {decompose} from './ap3-r3-prudent-report.mjs';
import {factors,profilesForArm,seed} from './ap3-r3-reinvestment.mjs';
export function report(rows,verdict,arm,strategy,division){
  const profiles=profilesForArm(arm);
  assert.ok(['cautious','balanced'].includes(strategy)&&[0,3].includes(division));
  assert.equal(verdict.variant,'5A');assert.equal(verdict.mode,'A120');assert.equal(verdict.seed,seed);assert.equal(verdict.division,division);assert.equal(verdict.strategy,strategy);assert.equal(verdict.policy,'expand');
  const ps=rows.filter(x=>x.kind==='AP3-R3-prudent-profile-v1');assert.equal(ps.length,1);
  assert.deepEqual(ps[0],{kind:'AP3-R3-prudent-profile-v1',arm,strategy,profile:profiles[strategy],recoveryMode:'cost-reduction',stadiumPolicy:'expand'});
  const summaries=rows.filter(x=>x.kind==='AP3-R3R4-D3-retest-summary-v1');assert.equal(summaries.length,1);const s=summaries[0];
  const steps=rows.filter(x=>x.kind==='AP3-R3R4-D3-step-v1'),staff=rows.filter(x=>x.kind==='AP3-R3-D3-staffing-v1');
  assert.equal(s.arm,'Y3');assert.equal(s.stadium,true);assert.equal(s.staffing,true);
  assert.equal(steps.length,s.counts.stadiumExpansions);assert.equal(staff.length,s.counts.staffingChoices);
  for(const x of steps)assert.ok(x.newCapacity===x.oldCapacity+500&&x.cost===500000&&x.netChange>0);
  for(const x of staff){
    assert.equal(x.reserve,profiles[strategy].reserve);
    assert.deepEqual(x.options.map(o=>o.level).sort((a,b)=>a-b),Array.from({length:profiles[strategy].coach+1},(_,i)=>i));
    const valid=x.options.filter(o=>x.cash+22*o.averageWeekNet>=x.reserve).sort((a,b)=>b.level-a.level);
    const chosen=valid[0]??x.options.find(o=>o.level===0);
    assert.equal(x.choice.level,chosen.level);assert.equal(x.choice.projectedCash,x.cash+22*chosen.averageWeekNet);assert.equal(x.choice.fallback,valid.length===0);
    assert.ok(x.choice.level<=profiles[strategy].coach&&x.choice.level<=profiles[strategy].academy);
  }
  const ledgers=rows.filter(x=>x.kind==='AP3-season-ledger-v1').sort((a,b)=>a.season-b.season);
  const decomposition=decompose(ledgers);
  for(const w of decomposition.windows.filter(w=>w.complete)){
    const v=verdict.windows.find(x=>x.end===w.end);
    for(const k of ['I','E','weightBalance','reserve','netCash'])assert.equal(w[k],v[k],k+' mismatch');
  }
  const results=rows.filter(x=>x.result);assert.equal(results.length,1);const r=results[0].result;
  assert.equal(r.weeks,r.win+r.draw+r.loss);assert.equal(r.seed,seed);assert.equal(r.strategy,strategy);
  const retirement=rows.filter(x=>x.retirementAudit===true);
  assert.equal(retirement.reduce((n,x)=>n+x.retired,0),r.retired);
  const recruit=rows.filter(x=>x.recruitmentOutcome===true);
  const sporting={win:r.win,draw:r.draw,loss:r.loss,pointsPerLeagueMatch:(3*r.win+r.draw)/r.weeks,
    finalDivision:r.finalDivision,promotions:r.promotions,relegations:r.relegations,championships:r.championships,cupTitles:r.cupTitles,
    fans:r.fans,finalSquad:r.players,academySignings:r.academySignings,retired:r.retired,leaguePath:r.leaguePath,
    seasonOpeningRecruitment:recruit.map(x=>({season:x.season,before:x.before,after:x.after,cashBefore:x.cashBefore,cashAfter:x.cashAfter})),
    annualRetirement:retirement.map(x=>({season:x.season,before:x.before,after:x.after,retired:x.retired}))};
  return {...verdict,kind:'AP3-R3-reinvestment-diagnostic-v1',arm,factors:factors[arm],profile:ps[0].profile,seasonalDecomposition:decomposition.years,
    windowDecomposition:decomposition.windows,r2:r.r2Balance,retest:s,sporting,notes:'Matched factorial diagnostic; frozen B1/B2/B3 and actual legal actions unchanged. Sporting outcomes are observations. Valid evidence is not release acceptance.'};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [log,arm,strategy,division]=process.argv.slice(2);
  const p=report(parseRows(fs.readFileSync(log,'utf8')),JSON.parse(fs.readFileSync('diagnostic-verdict.json','utf8')),arm,strategy,Number(division));
  fs.writeFileSync('reinvestment-verdict.json',JSON.stringify(p,null,2));
  console.log(JSON.stringify({...p,annual:undefined,seasonalDecomposition:undefined,windowDecomposition:undefined,sporting:{...p.sporting,leaguePath:undefined,seasonOpeningRecruitment:undefined,annualRetirement:undefined}}));
}
