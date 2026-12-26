// Diagnostic decision rule only; not a new game rule.
export function projectedReserve({cash,price,averageWeekIncome,averageWeekNet,interestCost=0,principalRepayment=0,extraWeeklyCost=0,fixedReserve}){
  if(![cash,price,averageWeekIncome,averageWeekNet,interestCost,principalRepayment,extraWeeklyCost,fixedReserve].every(Number.isFinite)||price<0||extraWeeklyCost<0||fixedReserve<0||interestCost<0||principalRepayment<0)throw Error('invalid reserve inputs');
  const annualOrdinaryExpense=22*Math.max(0,averageWeekIncome-averageWeekNet-interestCost-principalRepayment+extraWeeklyCost);
  const projected22WeekLoss=22*Math.max(0,-(averageWeekNet-extraWeeklyCost));
  const minimum=0.25*annualOrdinaryExpense;
  const required=Math.ceil(Math.max(fixedReserve,minimum+projected22WeekLoss));
  const afterCash=cash-price;
  return {afterCash,annualOrdinaryExpense,projected22WeekLoss,minimum,required,allowed:afterCash>=required};
}
