/**
 * Exact predicates extracted from economy-stress.ts for isolated R2 diagnosis.
 * Reference functions preserve the consolidated candidate's decisions.
 * Experimental functions are counterfactuals ONLY; the career harness never calls them.
 */
export const referenceNeedsPosition = (count:number, desired:number, headcount:number, target:number) =>
  count < desired && headcount < target;

export const experimentNeedsPosition = (count:number, desired:number, headcount:number, target:number, capacity:number) =>
  headcount < capacity && (referenceNeedsPosition(count,desired,headcount,target) || (count===0 && desired>0));

export interface PurchaseEvidence {
  cash:number; price:number; wages:number; candidateWage:number;
  averageWeekIncome:number; weeklyNet:number; headcount:number; candidateAge:number; reserve:number;
}
const wageCeilingMet = (p:PurchaseEvidence) =>
  p.averageWeekIncome>0 && p.wages+p.candidateWage<=p.averageWeekIncome*0.70;
const emergencyEligible = (p:PurchaseEvidence) => p.headcount<11 && p.candidateAge<35;
const lossRunway = (p:PurchaseEvidence) => 26*Math.max(0,p.candidateWage-p.weeklyNet);
export const referenceSustainablePurchase = (p:PurchaseEvidence) =>
  wageCeilingMet(p) || (emergencyEligible(p) && p.cash-p.price>=p.reserve && p.cash-p.price>=lossRunway(p));
export const experimentReserveOnly = (p:PurchaseEvidence) =>
  wageCeilingMet(p) || (emergencyEligible(p) && p.cash-p.price>=0 && p.cash-p.price>=lossRunway(p));

export const referenceBelowEleven = (headcount:number) => headcount<11;
export const referenceNaturalGateApplies = (priceAffordableUnder35:number) => priceAffordableUnder35>=11;
export const referenceMissingNaturalPositions = <T>(positions:readonly T[],players:readonly {position:T}[]) =>
  positions.filter(pos=>!players.some(p=>p.position===pos));
