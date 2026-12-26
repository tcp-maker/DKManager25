import {test} from 'node:test';
import assert from 'node:assert/strict';
import {profilesForArm,factors} from './ap3-r3-reinvestment.mjs';
test('exact 2x2 factor design; no changed legacy reserves, facility caps or loan permissions',()=>{
 for(const strategy of ['cautious','balanced']){
  const z1=profilesForArm('Z1')[strategy],z2=profilesForArm('Z2')[strategy],z3=profilesForArm('Z3')[strategy],z4=profilesForArm('Z4')[strategy];
  assert.deepEqual(z2,{...z1,target:strategy==='cautious'?14:16});
  const staff=strategy==='cautious'?2:3;
  assert.deepEqual(z3,{...z1,coach:staff,academy:staff});
  assert.deepEqual(z4,{...z2,coach:staff,academy:staff});
 }
 assert.equal(new Set(Object.values(factors).map(JSON.stringify)).size,4);
});
test('unknown arm rejected',()=>assert.throws(()=>profilesForArm('Z5')));
test('frozen existing Z1 reference identifies all four matched scenarios',async()=>{
 const fs=await import('node:fs/promises');
 const r=JSON.parse(await fs.readFile(new URL('./ap3-r3-reinvestment-reference.json',import.meta.url),'utf8'));
 assert.equal(r.run,51969697175);
 assert.equal(r.seed,'ap3-r3r4-y3-validation-02');assert.equal(r.arm,'Z1');
 assert.deepEqual(r.cases.map(x=>x.strategy+':'+x.division).sort(),['balanced:0','balanced:3','cautious:0','cautious:3']);
 for(const c of r.cases){
  assert.equal(c.weeks,440);assert.equal(c.season,20);assert.equal(c.status,'complete');assert.equal(c.negativeWeeks,0);
  assert.deepEqual(c.profile,profilesForArm('Z1')[c.strategy]);assert.match(c.logSha256,/^[a-f0-9]{64}$/);assert.match(c.verdictSha256,/^[a-f0-9]{64}$/);
 }
});
