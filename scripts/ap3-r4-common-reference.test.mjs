import {test} from 'node:test';
import assert from 'node:assert/strict';
import {surcharge,incrementalCharge,chargeReferenceCapacity,fee} from './ap3-r4-common-reference.mjs';
test('reference is independent of founding capacity: same actual gate, same charge',()=>{
 assert.equal(chargeReferenceCapacity,500);assert.equal(fee,120);
 assert.equal(surcharge(0),0);assert.equal(surcharge(500),0);assert.equal(surcharge(1000),60000);assert.equal(surcharge(3000),300000);
 assert.equal(surcharge(4000)-surcharge(4000,3000),300000);
});
test('incremental attendance cost above common allowance stays 120 for every additional utilized seat',()=>{
 for(const cap of [500,1000,1800,2000,3000,5000])for(const seats of [500,1000,1500,2000,2500])for(const f of [0,.25,.5,1])assert.equal(incrementalCharge(cap,cap+seats*f),seats*f*120);
});
test('invalid inputs rejected',()=>assert.throws(()=>surcharge(-1)));
test('matched reference manifest contains two D0 controls and two invariant D3 controls',async()=>{
 const fs=await import('node:fs/promises');
 const r=JSON.parse(await fs.readFile(new URL('./ap3-r4-common-reference-baseline.json',import.meta.url),'utf8'));
 assert.equal(r.run,51971847562);assert.equal(r.seed,'ap3-r3r4-y3-validation-02');assert.equal(r.arm,'Z4');
 assert.deepEqual(r.cases.map(c=>c.strategy+':'+c.division).sort(),['balanced:0','balanced:3','cautious:0','cautious:3']);
 for(const c of r.cases){
  assert.equal(c.weeks,440);assert.equal(c.season,20);assert.equal(c.status,'complete');assert.equal(c.baseCapacity,c.division===0?3000:500);
  assert.match(c.logSha256,/^[a-f0-9]{64}$/);assert.match(c.verdictSha256,/^[a-f0-9]{64}$/);
 }
});
