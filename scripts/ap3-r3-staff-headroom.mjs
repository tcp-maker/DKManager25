import assert from 'node:assert/strict';
import {factors as originalFactors,profilesForArm as originalProfiles,seed} from './ap3-r3-reinvestment.mjs';
export {seed};
export const arm='Z4S3';
export const factors={...originalFactors,[arm]:{...originalFactors.Z4,cautiousStaffCap3:true}};
export const cases=[0,3];
export function profilesForArm(name){
  if(name!==arm)return originalProfiles(name);
  const p=originalProfiles('Z4');
  return {...p,cautious:{...p.cautious,coach:3,academy:3}};
}
const replaceOnce=(s,a,b)=>{
  assert.equal(s.split(a).length,2,'unexpected anchor '+a);
  return s.replace(a,()=>b);
};
const profileLine=(strategy,p)=>`  ${strategy}: { target:${p.target}, reserve:${p.reserve}, coach:${p.coach}, academy:${p.academy}, facility:${p.facility}, loan:${p.loan} },`;
export function patchStaff(stress){
  const before=originalProfiles('Z4'),after=profilesForArm(arm);
  assert.ok(stress.includes(profileLine('balanced',before.balanced)),'balanced reference missing');
  let s=replaceOnce(stress,profileLine('cautious',before.cautious),profileLine('cautious',after.cautious));
  s=replaceOnce(s,"kind:'AP3-R3-prudent-profile-v1',arm:'Z4',","kind:'AP3-R3-prudent-profile-v1',arm:'"+arm+"',");
  return s;
}
export function adaptReport(source){
  // Keep the entire previously validated report/evidence implementation unchanged,
  // except for its profile lookup (the new arm has a separately defined profile).
  return replaceOnce(source,"from './ap3-r3-reinvestment.mjs'","from './ap3-r3-staff-headroom.mjs'");
}
export function exposure(staff){
  const levels=Object.fromEntries([0,1,2,3].map(n=>[n,0]));
  for(const s of staff){
    assert.ok(Object.hasOwn(levels,s.choice.level));
    levels[s.choice.level]++;
  }
  return {choices:staff.length,levels,level3Seasons:levels[3],newCapExposed:levels[3]>0};
}
export function baselineCase(baseline,division){
  const c=baseline.cases.filter(c=>c.division===division&&c.strategy==='cautious');
  assert.equal(c.length,1);
  assert.equal(c[0].chargeReferenceCapacity,500);
  assert.deepEqual(c[0].profile,originalProfiles('Z4').cautious);
  assert.equal(c[0].level3Seasons,0);
  assert.equal(c[0].staffingChoices,20);
  assert.equal(c[0].weeks,440);
  return c[0];
}
