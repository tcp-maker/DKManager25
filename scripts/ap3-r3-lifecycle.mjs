import assert from 'node:assert/strict';
// Diagnostic manager calculations, not product rules.
export function annualizedRecruitmentCost(price,weeklyWage,age,retirementAge){
 assert.ok([price,weeklyWage,age,retirementAge].every(Number.isFinite)&&price>=0&&weeklyWage>=0&&age<retirementAge);
 return price/Math.max(1,retirementAge-age)+22*weeklyWage;
}
export function replacementProvision(owned,market,retirementAge,targets,horizon=2){
 assert.ok(Number.isInteger(retirementAge)&&Number.isInteger(horizon)&&horizon>=1&&horizon<retirementAge);
 const ids=new Set(owned.map(p=>p.id));assert.equal(ids.size,owned.length);
 const threshold=retirementAge-horizon;
 let cost=0,unpriced=0;const needs={};
 for(const [role,target] of Object.entries(targets)){
   assert.ok(Number.isInteger(target)&&target>=0);
   const current=owned.filter(p=>p.position===role);
   const survivors=current.filter(p=>p.age<threshold);
   // Only the incremental natural-XI shortfall due to expected retirement; not pre-existing gaps.
   const n=Math.max(0,target-survivors.length)-Math.max(0,target-current.length);
   needs[role]=n;
   const options=market.filter(p=>p.position===role&&p.age<threshold&&!ids.has(p.id)).sort((a,b)=>a.price-b.price||a.id.localeCompare(b.id));
   for(const p of options.slice(0,n)){assert.ok(Number.isFinite(p.price)&&p.price>=0);cost+=p.price;}
   unpriced+=Math.max(0,n-options.length);
 }
 return {cost,unpriced,needs};
}
