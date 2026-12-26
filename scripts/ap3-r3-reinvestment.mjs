import assert from 'node:assert/strict';
export const seed='ap3-r3r4-y3-validation-02';
export const factors={
  Z1:{squad:false,staff:false},
  Z2:{squad:true,staff:false},
  Z3:{squad:false,staff:true},
  Z4:{squad:true,staff:true},
};
const original={
  cautious:{target:11,reserve:3000000,coach:0,academy:0,facility:1,loan:false},
  balanced:{target:13,reserve:2000000,coach:2,academy:2,facility:2,loan:false},
};
export function profilesForArm(arm){
  assert.ok(Object.hasOwn(factors,arm),'unknown arm');
  const f=factors[arm];
  return Object.fromEntries(Object.entries(original).map(([strategy,p])=>[strategy,{
    ...p,target:f.squad?(strategy==='cautious'?14:16):p.target,
    coach:f.staff?(strategy==='cautious'?2:3):p.coach,
    academy:f.staff?(strategy==='cautious'?2:3):p.academy,
  }]));
}
