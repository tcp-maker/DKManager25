import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {arm,seed,cases,profilesForArm,patchStaff,adaptReport,exposure,baselineCase} from './ap3-r3-staff-headroom.mjs';
import {profilesForArm as old} from './ap3-r3-reinvestment.mjs';
const baseline=JSON.parse(fs.readFileSync(new URL('./ap3-r3-staff-headroom-baseline.json',import.meta.url),'utf8'));
test('one combined optional staff factor; all other profile limits unchanged',()=>{
 const p=profilesForArm(arm);
 assert.deepEqual(p.cautious,{...old('Z4').cautious,coach:3,academy:3});
 assert.deepEqual(p.balanced,old('Z4').balanced);
 assert.deepEqual(p.cautious,{target:14,reserve:3000000,coach:3,academy:3,facility:1,loan:false});
 assert.deepEqual(cases,[0,3]);
});
const input="  cautious: { target:14, reserve:3000000, coach:2, academy:2, facility:1, loan:false },\n  balanced: { target:16, reserve:2000000, coach:3, academy:3, facility:2, loan:false },\n  console.log(JSON.stringify({kind:'AP3-R3-prudent-profile-v1',arm:'Z4',strategy,profile,recoveryMode,stadiumPolicy}));\n";
test('exact runtime edits restricted to cautious cap and diagnostic arm label',()=>{
 assert.equal(patchStaff(input),input.replace('coach:2, academy:2','coach:3, academy:3').replace("arm:'Z4'","arm:'Z4S3'"));
 assert.throws(()=>patchStaff(patchStaff(input)));assert.throws(()=>patchStaff(input+input));
 assert.throws(()=>patchStaff(input.replace('balanced:', 'wrong:')));
});
test('runtime report preserves all legacy validations; only module import adapted',()=>{
 const s=fs.readFileSync(new URL('./ap3-r3-reinvestment-report.mjs',import.meta.url),'utf8');
 assert.equal(adaptReport(s),s.replace("from './ap3-r3-reinvestment.mjs'","from './ap3-r3-staff-headroom.mjs'"));
 assert.throws(()=>adaptReport(s+s));
});
test('increased cap alone is not exposure; distinguish actual level 3 choice',()=>{
 assert.deepEqual(exposure([{choice:{level:2}},{choice:{level:1}}]),{choices:2,levels:{0:0,1:1,2:1,3:0},level3Seasons:0,newCapExposed:false});
 assert.deepEqual(exposure([{choice:{level:3}},{choice:{level:2}}]),{choices:2,levels:{0:0,1:0,2:1,3:1},level3Seasons:1,newCapExposed:true});
 assert.throws(()=>exposure([{choice:{level:4}}]));
});
test('four audited references, correct two run IDs and matched cautious controls',()=>{
 assert.equal(baseline.seed,seed);assert.equal(baseline.chargeReferenceCapacity,500);assert.equal(baseline.fee,120);
 assert.deepEqual(baseline.cases.map(c=>c.strategy+':'+c.division).sort(),['balanced:0','balanced:3','cautious:0','cautious:3']);
 for(const c of baseline.cases){
  assert.equal(c.run,c.division===0?51974175803:51971847562);
  assert.equal(c.season,20);assert.equal(c.weeks,440);assert.equal(c.status,'complete');
  assert.equal(c.negativeWeeks,0);assert.equal(c.chargeReferenceCapacity,500);assert.deepEqual(c.profile,old('Z4')[c.strategy]);
  assert.match(c.logSha256,/^[a-f0-9]{64}$/);assert.match(c.verdictSha256,/^[a-f0-9]{64}$/);
  assert.equal(c.role,c.strategy==='cautious'?'matched-control':'unchanged-balanced-context');
 }
 assert.equal(baselineCase(baseline,0).artifact,17922591203);
 assert.equal(baselineCase(baseline,3).artifact,17921905273);
 assert.throws(()=>baselineCase(baseline,1));
 const bad=structuredClone(baseline);bad.cases.find(c=>c.strategy==='cautious'&&c.division===0).profile.coach=3;
 assert.throws(()=>baselineCase(bad,0));
});
test('all four required checkpoint thresholds and frozen acceptance seeds unchanged',()=>{
 const m=JSON.parse(fs.readFileSync(new URL('./ap3-material-manifest-v1.json',import.meta.url),'utf8'));
 assert.deepEqual(m.thresholds.B1.cautious,{min:0,max:0.15});
 assert.deepEqual(m.thresholds.B1.balanced,{min:-0.05,max:0.1});
 assert.deepEqual(m.thresholds.B1.checkpoints,[5,10,15,20]);
 assert.deepEqual(m.thresholds.B2,{minAnnualExpenseMultiple:0.25,maxAnnualExpenseMultiple:3});
 assert.ok(!JSON.stringify(m).includes(seed));
});
