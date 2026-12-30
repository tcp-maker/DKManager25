/** AP3 banking specification (development candidate).
 * The spending balance may be negative. Its magnitude is already a liability in equity;
 * do not add it again to the equity formula. Ordinary term debt is separately recorded.
 */
import {WEEKLY_INTEREST_RATE} from './financeRates';
export const calculateEquity=(cash:number,squadValue:number,stadiumBookValue:number,debt:number)=>cash+squadValue+stadiumBookValue-debt;
/** One insolvency contract for active clubs: equity of zero or less. */
export const isEquityExhausted=(equity:number)=>equity<=0;
export const BANK_CREDIT_RATE=0.10;
export type BankWarning=0|1|2|3|4|5|6;
export const BANK_WARNING_PERCENTAGES=[10,25,50,75,100] as const;
export type BankCreditInput={cash:number;squadValue:number;stadiumBookValue:number;termDebt:number};
const valid=(n:number)=>Number.isSafeInteger(n);
function assertInput(i:BankCreditInput){
 if(!Object.values(i).every(valid)||i.squadValue<0||i.stadiumBookValue<0||i.termDebt<0)throw new RangeError('Bank credit requires integer kroner and nonnegative assets and term debt');
}
export function bankCreditPosition(i:BankCreditInput){
 assertInput(i);
 const used=Math.max(0,-i.cash);
 const equity=calculateEquity(i.cash,i.squadValue,i.stadiumBookValue,i.termDebt);
 const referenceEquity=equity+used;
 const totalBankDebt=i.termDebt+used;
 if(![equity,referenceEquity,totalBankDebt].every(valid))throw new RangeError('Bank balance outside safe integer kroner');
 const creditLimit=Math.max(0,Math.floor(referenceEquity/10));
 const excess=Math.max(0,used-creditLimit);
 // The denominator is restored before the current overdraft, so 100% means actual equity is zero.
 // An exhausted equity triggers the same final state even without an overdraft.
 const insolvent=isEquityExhausted(equity);
 let warning:BankWarning=insolvent?6:used===0?0:1;
 if(!insolvent&&used>0){
  for(const [idx,pct] of BANK_WARNING_PERCENTAGES.entries()){
   if(BigInt(used)*100n>=BigInt(referenceEquity)*BigInt(pct))warning=(idx+2) as BankWarning;
  }
 }
 return {used,termDebt:i.termDebt,totalBankDebt,equity,referenceEquity,creditLimit,excess,
  availableCredit:Math.max(0,creditLimit-used),warning,insolvent,overdraftBankrupt:used>0&&insolvent,
  percentage:referenceEquity>0?100*used/referenceEquity:null};
}
/** Same rate, same opening weekly principal and rounding convention as existing loans. */
export function bankWeeklyInterest(openingCash:number,openingTermDebt:number){
 if(!valid(openingCash)||!valid(openingTermDebt)||openingTermDebt<0)throw new RangeError('Invalid opening cash or term debt');
 const ordinaryInterest=Math.round(openingTermDebt*WEEKLY_INTEREST_RATE);
 const overdraftInterest=Math.round(Math.max(0,-openingCash)*WEEKLY_INTEREST_RATE);
 return {ordinaryInterest,overdraftInterest,totalInterest:ordinaryInterest+overdraftInterest,rate:WEEKLY_INTEREST_RATE};
}

export type BankWarningEvent={season:number;week:number;from:BankWarning;to:BankWarning;used:number;referenceEquity:number};
export function normalizeBankWarningHistory(raw:unknown):BankWarningEvent[]{
 if(!Array.isArray(raw))return [];
 return raw.filter((v):v is BankWarningEvent=>v&&typeof v==='object'&&[v.season,v.week,v.from,v.to,v.used,v.referenceEquity].every(valid)&&v.season>=1&&v.season<=20&&v.week>=1&&v.week<=22&&v.from>=0&&v.from<=6&&v.to>=0&&v.to<=6&&v.from!==v.to&&v.used>=0);
}
/** A transition stores the entire range crossed, including skipped warning levels.
 * Paying down credit lowers the current warning; future escalation can warn again.
 * A reload with unchanged balances creates no duplicate transition. */
export function updateBankWarningHistory(history:BankWarningEvent[]|undefined, position:ReturnType<typeof bankCreditPosition>,season:number,week:number):BankWarningEvent[]{
 const events=history??[];
 const from=events[events.length-1]?.to??0;
 if(from===position.warning)return events;
 return [...events,{season,week,from,to:position.warning,used:position.used,referenceEquity:position.referenceEquity}];
}
