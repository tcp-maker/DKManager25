import fs from 'node:fs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {parseRows} from './ap3-material-metrics.mjs';
import {report as reinvestmentReport} from './ap3-r3-staff-headroom-report-runtime.mjs';
import {arm,cases,seed,baselineCase,exposure} from './ap3-r3-staff-headroom.mjs';
import {chargeReferenceCapacity,fee,surcharge} from './ap3-r4-common-reference.mjs';
export function report(rows,verdict,division,baseline){
  assert.ok(cases.includes(division));
  assert.equal(baseline.seed,seed);
  assert.equal(verdict.chargeReferenceCapacity,chargeReferenceCapacity);
  assert.equal(verdict.baseCapacity,division===0?3000:500);
  const ref=baselineCase(baseline,division);
  const p=reinvestmentReport(rows,verdict,arm,'cautious',division);
  const charges=rows.filter(x=>x.kind==='AP3-R4-dynamic-charge-v1');
  for(const c of charges){
    assert.equal(c.referenceCapacity,chargeReferenceCapacity);
    assert.equal(c.foundingCapacity,verdict.baseCapacity);
    assert.equal(c.fee,fee);assert.equal(c.extra,surcharge(c.attendance));
  }
  const staff=rows.filter(x=>x.kind==='AP3-R3-D3-staffing-v1');
  const x=exposure(staff);
  if(p.status==='complete'){
    assert.equal(p.season,20);assert.equal(p.weeks,440);
    assert.deepEqual(staff.map(s=>s.season),Array.from({length:20},(_,i)=>i+1));
  }
  const total=(k)=>p.seasonalDecomposition.reduce((a,y)=>a+(y.byCategory[k]??0),0);
  const windows=p.windows.map(w=>{
    const refW=ref.windows.find(r=>r.end===w.end);
    if(w.B1?.actual==null||w.B2?.actual==null)return {end:w.end,complete:false};
    return {end:w.end,B1:w.B1.actual,baselineB1:refW.B1.actual,deltaB1:w.B1.actual-refW.B1.actual,B2:w.B2.actual,baselineB2:refW.B2.actual,deltaB2:w.B2.actual-refW.B2.actual};
  });
  const staffCosts={coach:total('expense:coach_wages'),academy:total('expense:academy')};
  return {...p,kind:'AP3-R3-staff-headroom-diagnostic-v1',comparisonArm:'Z4-common500',staffExposure:x,staffCosts,reference:{run:ref.run,artifact:ref.artifact,logSha256:ref.logSha256,verdictSha256:ref.verdictSha256,materialDiagnostic:ref.materialDiagnostic,staffCosts:ref.staffCosts,cash:ref.cash,stadium:ref.stadium,pointsPerLeagueMatch:ref.pointsPerLeagueMatch},comparison:{cashDelta:p.cash-ref.cash,stadiumDelta:p.stadium-ref.stadium,coachCostDelta:staffCosts.coach-ref.staffCosts.coach,academyCostDelta:staffCosts.academy-ref.staffCosts.academy,pointsPerLeagueMatchDelta:p.sporting.pointsPerLeagueMatch-ref.pointsPerLeagueMatch,windows},
    note:'Only cautious test-manager permissible staff/academy level increased to 3 with identical existing affordability logic. No product obligation. Technical evidence, exposure, material balance and sporting paths remain separate; not AP3 release acceptance.'};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [log,d]=process.argv.slice(2);
  const p=report(parseRows(fs.readFileSync(log,'utf8')),JSON.parse(fs.readFileSync('diagnostic-verdict.json','utf8')),Number(d),JSON.parse(fs.readFileSync(new URL('./ap3-r3-staff-headroom-baseline.json',import.meta.url),'utf8')));
  fs.writeFileSync('staff-headroom-verdict.json',JSON.stringify(p,null,2));
  console.log(JSON.stringify({...p,annual:undefined,seasonalDecomposition:undefined,windowDecomposition:undefined,sporting:{...p.sporting,leaguePath:undefined,annualRetirement:undefined,seasonOpeningRecruitment:undefined}}));
}
