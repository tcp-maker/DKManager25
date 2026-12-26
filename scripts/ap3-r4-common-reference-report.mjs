import fs from 'node:fs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {parseRows} from './ap3-material-metrics.mjs';
import {report as reinvestmentReport} from './ap3-r3-reinvestment-report.mjs';
import {chargeReferenceCapacity,fee,seed,surcharge} from './ap3-r4-common-reference.mjs';
export function report(rows,verdict,strategy,division){
 assert.equal(division,0);assert.equal(verdict.chargeReferenceCapacity,chargeReferenceCapacity);
 assert.equal(verdict.baseCapacity,3000);assert.equal(verdict.seed,seed);
 const base=reinvestmentReport(rows,verdict,'Z4',strategy,division);
 const charges=rows.filter(x=>x.kind==='AP3-R4-dynamic-charge-v1');
 for(const c of charges){
  assert.equal(c.fee,fee);assert.equal(c.referenceCapacity,chargeReferenceCapacity);assert.equal(c.foundingCapacity,verdict.baseCapacity);
  assert.equal(c.extra,surcharge(c.attendance));
 }
 const foundingReferenceCounterfactual=charges.reduce((n,c)=>n+surcharge(c.attendance,verdict.baseCapacity),0);
 return {...base,kind:'AP3-R4-common-reference-diagnostic-v1',comparisonArm:'Z4-common500',chargeReferenceCapacity,foundingReferenceCounterfactual,addedChargeOnRealizedPath:base.totalExtra-foundingReferenceCounterfactual,
  note:'Same Z4 manager and rates, common 500 allowance only. Founding-reference counterfactual holds the new realized path fixed; not a replay of manager choices. Diagnostic only; no product rule or AP3 acceptance.'};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [log,strategy,division]=process.argv.slice(2);
 const p=report(parseRows(fs.readFileSync(log,'utf8')),JSON.parse(fs.readFileSync('diagnostic-verdict.json','utf8')),strategy,Number(division));
 fs.writeFileSync('common-reference-verdict.json',JSON.stringify(p,null,2));
 console.log(JSON.stringify({...p,annual:undefined,seasonalDecomposition:undefined,windowDecomposition:undefined,sporting:{...p.sporting,leaguePath:undefined,annualRetirement:undefined,seasonOpeningRecruitment:undefined}}));
}
