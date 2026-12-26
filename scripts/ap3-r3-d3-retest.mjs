import assert from 'node:assert/strict';
// Diagnostic manager calculations only. No product rates or acceptance criteria.
export function isViableStadiumStep({cash,reserve,demand,capacity,stepCost,netChange}){
 assert.ok([cash,reserve,demand,capacity,stepCost,netChange].every(Number.isFinite)&&reserve>=0&&stepCost>0&&capacity>=0&&demand>=0);
 return demand>capacity&&cash-stepCost>=reserve&&netChange>0;
}
export function canPreserveStadiumStep({cash,purchaseCost,required,stepCost}){
 assert.ok([cash,purchaseCost,required,stepCost].every(Number.isFinite)&&purchaseCost>=0&&required>=0&&stepCost>0);
 return cash-purchaseCost>=required+stepCost;
}
export function selectAffordableStaffing(options,cash,reserve,weeks=22){
 assert.ok([cash,reserve,weeks].every(Number.isFinite)&&reserve>=0&&weeks>0);
 assert.ok(options.length>=1&&options.some(x=>x.level===0));
 const seen=new Set();
 const ranked=options.map(x=>{
  assert.ok(Number.isInteger(x.level)&&x.level>=0&&x.level<=5&&Number.isFinite(x.averageWeekNet)&&!seen.has(x.level));seen.add(x.level);
  return {...x,projectedCash:cash+weeks*x.averageWeekNet};
 }).sort((a,b)=>b.level-a.level);
 const chosen=ranked.find(x=>x.projectedCash>=reserve);
 return {...(chosen??ranked.find(x=>x.level===0)),fallback:!chosen};
}
