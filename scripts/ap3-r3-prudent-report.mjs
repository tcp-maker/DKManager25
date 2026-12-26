import fs from 'node:fs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {annualAmounts,manifest,parseRows} from './ap3-material-metrics.mjs';
const seed='ap3-r3r4-y3-validation-02';
const profiles={cautious:{target:11,reserve:3000000,coach:0,academy:0,facility:1,loan:false},balanced:{target:13,reserve:2000000,coach:2,academy:2,facility:2,loan:false}};
export function decompose(ledgers){
  const years=ledgers.map(l=>{
    const a=annualAmounts(l);
    return {season:l.season,week:l.week,openingCash:l.openingCash,closingCash:l.closingCash,debt:l.debt,capacity:l.stadiumCapacity,squad:l.squadSize,ordinaryIncome:a.I,ordinaryExpense:a.E,ordinaryNet:a.I-a.E,reserve:a.E>0?l.closingCash/a.E:null,byCategory:l.byCategory};
  });
  const windows=manifest.thresholds.B1.checkpoints.map(end=>{
    const ys=years.filter(y=>y.season>end-5&&y.season<=end&&y.week===22);
    if(ys.length!==5)return {end,complete:false};
    const byCategory={};
    for(const y of ys)for(const [k,v] of Object.entries(y.byCategory))byCategory[k]=(byCategory[k]??0)+v;
    const I=ys.reduce((v,y)=>v+y.ordinaryIncome,0),E=ys.reduce((v,y)=>v+y.ordinaryExpense,0),reserve=ys.at(-1).reserve;
    return {end,complete:true,I,E,weightBalance:(I-E)/(I+E),reserve,netCash:ys.at(-1).closingCash-ys.at(-1).debt,byCategory,
      reserveShortfall:Math.max(0,manifest.thresholds.B2.minAnnualExpenseMultiple*ys.at(-1).ordinaryExpense-ys.at(-1).closingCash),
      reserveExcess:Math.max(0,ys.at(-1).closingCash-manifest.thresholds.B2.maxAnnualExpenseMultiple*ys.at(-1).ordinaryExpense)};
  });
  return {years,windows};
}
export function report(rows,verdict,arm,strategy,division){
  assert.ok(['Z0','Z1'].includes(arm)&&['cautious','balanced'].includes(strategy));
  assert.equal(verdict.variant,'5A');assert.equal(verdict.mode,'A120');assert.equal(verdict.seed,seed);assert.equal(verdict.division,division);assert.equal(verdict.strategy,strategy);assert.equal(verdict.policy,'expand');
  const ps=rows.filter(x=>x.kind==='AP3-R3-prudent-profile-v1');assert.equal(ps.length,1);
  assert.deepEqual(ps[0],{kind:'AP3-R3-prudent-profile-v1',arm,strategy,profile:profiles[strategy],recoveryMode:arm==='Z0'?'reference':'cost-reduction',stadiumPolicy:'expand'});
  const summaries=rows.filter(x=>x.kind==='AP3-R3R4-D3-retest-summary-v1');
  const steps=rows.filter(x=>x.kind==='AP3-R3R4-D3-step-v1'),staff=rows.filter(x=>x.kind==='AP3-R3-D3-staffing-v1');
  if(arm==='Z1'){
    assert.equal(summaries.length,1);const s=summaries[0];
    assert.equal(s.arm,'Y3');assert.equal(s.stadium,true);assert.equal(s.staffing,true);
    assert.equal(steps.length,s.counts.stadiumExpansions);assert.equal(staff.length,s.counts.staffingChoices);
    for(const x of steps)assert.ok(x.newCapacity===x.oldCapacity+500&&x.cost===500000&&x.netChange>0);
    for(const x of staff){
      const valid=x.options.filter(o=>x.cash+22*o.averageWeekNet>=x.reserve).sort((a,b)=>b.level-a.level);
      const chosen=valid[0]??x.options.find(o=>o.level===0);
      assert.equal(x.choice.level,chosen.level);assert.equal(x.choice.projectedCash,x.cash+22*chosen.averageWeekNet);assert.equal(x.choice.fallback,valid.length===0);
      assert.ok(x.choice.level<=profiles[strategy].coach&&x.choice.level<=profiles[strategy].academy);
    }
  }else assert.equal(summaries.length+steps.length+staff.length,0);
  const ledgers=rows.filter(x=>x.kind==='AP3-season-ledger-v1').sort((a,b)=>a.season-b.season);
  const decomposition=decompose(ledgers);
  for(const w of decomposition.windows.filter(w=>w.complete)){
    const v=verdict.windows.find(x=>x.end===w.end);
    for(const k of ['I','E','weightBalance','reserve','netCash'])assert.equal(w[k],v[k],k+' mismatch');
  }
  const r=rows.find(x=>x.result).result;
  return {...verdict,kind:'AP3-R3-prudent-diagnostic-v1',arm,profile:ps[0].profile,seasonalDecomposition:decomposition.years,windowDecomposition:decomposition.windows,r2:r.r2Balance,retest:summaries[0]??null,notes:'Matched diagnostic; B1/B2/B3 applied unchanged. Green CI is valid evidence, not release acceptance. Z1 is a bundled manager transfer, not proof of isolated causes.'};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [log,arm,strategy,division]=process.argv.slice(2);
  const p=report(parseRows(fs.readFileSync(log,'utf8')),JSON.parse(fs.readFileSync('diagnostic-verdict.json','utf8')),arm,strategy,Number(division));
  fs.writeFileSync('prudent-verdict.json',JSON.stringify(p,null,2));
  console.log(JSON.stringify({...p,annual:undefined,seasonalDecomposition:undefined,windowDecomposition:undefined}));
}
