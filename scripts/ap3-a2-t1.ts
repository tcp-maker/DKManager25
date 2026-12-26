import assert from 'node:assert/strict';
import { calculateClubSolvency as solv, calculateEquity, calculateLoanOffer as loan, calculateBoardStatus as board, calculateOperatingForecast as forecast } from '../src/lib/economy';
import { LEAGUES } from '../src/data/leagues';
const base={selectedClub:LEAGUES[0].teams[0],fanCount:500,fanMood:50,stadiumCapacity:500,players:{},stadiumBookValue:1000000,matchResult:'none' as const,isHome:true};
const tests: Array<[string,()=>void]>=[
['1',()=>{const x=solv(100000,400000,600000,0);assert.equal(x.equity,1100000);assert.equal(x.isBankrupt,false)}],
['2',()=>{const x=forecast({...base,cash:-100000,debt:0});assert.equal(x.interestCost,0);assert.equal(x.equity,900000);assert.equal(x.solvency.isBankrupt,false)}],
['3',()=>{const x=forecast({...base,cash:-100000,debt:110000});assert.equal(x.interestCost,1000);assert.equal(x.equity,790000)}],
['4',()=>{assert.equal(calculateEquity(-200000,400000,600000,300000),500000);assert.equal(calculateEquity(200000,400000,600000,300000),900000)}],
['5',()=>{for(const [cash,expected] of [[-1499999,false],[-1500000,true],[-1500001,true]] as const)assert.equal(solv(cash,400000,600000,0).isBankrupt,expected);assert.equal(solv(-1500000,400000,600001,0).isBankrupt,false)}],
['6',()=>{const a=loan({cash:100000,debt:0,squadValue:400000,stadiumBookValue:500000});assert.equal(a.amount,500000);const b=loan({cash:600000,debt:500000,squadValue:400000,stadiumBookValue:500000});assert.equal(b.maxDebt,500000);assert.equal(b.amount,0)}],
['7',()=>{const b={cash:1000000,debt:0,equity:1000000,wageBill:100000,projectedIncome:300000,weeklyCashflow:100000};assert.equal(board(b).level,'Stabil');assert.equal(board({...b,cash:-1}).level,'Presset');assert.equal(board({...b,cash:-1,wageBill:300000,weeklyCashflow:-200000}).level,'Krise')}],
['8',()=>{const x=forecast({...base,cash:100000,debt:110000,principalRepayment:10000});assert.equal(x.interestCost,1000);assert.equal(x.expenses,x.totalWageBill+x.operationsCost+x.facilityMaintenance+x.academyCost+11000);assert.equal(x.cashAfterSettlement,100000+x.income-x.expenses);assert.equal(x.projectedSolvency.equity,x.cashAfterSettlement+900000)}],
['9',()=>{const x=forecast({...base,cash:0,debt:0});assert.ok(x.net>0,'fixture must have positive operating cashflow');const y=forecast({...base,cash:-x.net+1,debt:0});assert.equal(y.cashAfterSettlement,1);assert.equal(y.projectedSolvency.isBankrupt,false)}],
['10',()=>{const verify=(value:number)=>assert.equal(value,500000);verify(calculateEquity(-200000,400000,600000,300000));assert.throws(()=>verify(500001),{name:'AssertionError'});assert.throws(()=>assert.equal(!solv(-1500000,400000,600000,0).isBankrupt,true),{name:'AssertionError'})}]
];

const diagnosticTests: Array<[string,()=>void]>=[
['D1',()=>{for(const cash of [-1,-100000,-1000000])assert.equal(forecast({...base,cash,debt:0}).interestCost,0)}],
['D2',()=>{const a=forecast({...base,cash:-100000,debt:110000});const b=forecast({...base,cash:100000,debt:110000});assert.equal(a.interestCost,b.interestCost);assert.equal(b.equity-a.equity,200000)}],
['D3',()=>{const a=solv(-100000,400000,600000,0);assert.equal(a.clubValue,1000000);assert.equal(a.equity,900000);assert.equal(a.isBankrupt,false)}],
['D4',()=>{const a=loan({cash:-100000,debt:0,squadValue:400000,stadiumBookValue:600000});assert.equal(a.amount,450000);const b=loan({cash:350000,debt:450000,squadValue:400000,stadiumBookValue:600000});assert.equal(b.amount,0)}],
['D5',()=>{const b={cash:-100000,debt:0,equity:900000,wageBill:100000,projectedIncome:300000,weeklyCashflow:100000};assert.equal(board(b).level,'Presset');assert.equal(board({...b,weeklyCashflow:-200000}).level,'Kritisk')}],
['D6',()=>{const a=forecast({...base,cash:-100000,debt:110000,principalRepayment:10000});const b=forecast({...base,cash:-100000,debt:110000,principalRepayment:0});assert.equal(b.cashAfterSettlement-a.cashAfterSettlement,10000);assert.equal(a.projectedSolvency.equity,b.projectedSolvency.equity)}]
];
tests.push(...diagnosticTests);

// A2.1: characterize current credit and board boundaries, not material acceptance.
tests.push(
['D7',()=>{for(const cash of [-1499999,-1500000,-1500001]){const x=loan({cash,debt:0,squadValue:400000,stadiumBookValue:600000});assert.equal(x.amount,0);assert.equal(x.available,false)}}],
['D8',()=>{const b={cash:-100000,debt:0,equity:900000,wageBill:100000,projectedIncome:300000,weeklyCashflow:100000};const x=board(b);assert.equal(x.level,'Presset');assert.ok(x.restrictions.length>0);assert.equal(loan({cash:b.cash,debt:b.debt,squadValue:400000,stadiumBookValue:600000}).amount,450000)}],
['D9',()=>{const b={cash:-100000,debt:0,equity:900000,wageBill:300000,projectedIncome:300000,weeklyCashflow:-200000};assert.equal(board(b).level,'Krise');assert.equal(loan({cash:b.cash,debt:b.debt,squadValue:400000,stadiumBookValue:600000}).available,true)}],
['D10',()=>{const b={cash:-100000,debt:0,equity:900000,wageBill:100000,projectedIncome:300000,weeklyCashflow:100000};assert.equal(board({...b,weeklyCashflow:-150000}).level,'Kritisk');assert.equal(board({...b,weeklyCashflow:-150001}).level,'Kritisk');assert.equal(board({...b,weeklyCashflow:-150001,wageBill:240000}).level,'Krise')}]
);

// Experimental credit policies: isolated only; no production wiring.
// Rate is an explicit scenario parameter, not an approved game balance.
type CreditVariant='K0'|'K1'|'K2'|'K3';
type CreditInput={cash:number,debt:number,squadValue:number,stadiumBookValue:number,crisis:boolean,recoveryPlan:boolean,weeklyOverdraftRate:number};
function creditExperiment(variant:CreditVariant,x:CreditInput){
 if(!Number.isFinite(x.weeklyOverdraftRate)||x.weeklyOverdraftRate<0||x.weeklyOverdraftRate>1)throw new Error('Invalid experimental rate');
 const reference=loan(x);
 const overdraft=Math.max(0,-x.cash);
 const priced=variant==='K1'||variant==='K3';
 const conditional=variant==='K2'||variant==='K3';
 const overdraftInterest=priced?Math.round(overdraft*x.weeklyOverdraftRate):0;
 const limit=conditional&&x.crisis?(x.recoveryPlan?Math.min(reference.amount,overdraft):0):reference.amount;
 return {overdraft,overdraftInterest,loanLimit:limit,cashAfterInterest:x.cash-overdraftInterest};
}
const creditFixture:CreditInput={cash:-100000,debt:0,squadValue:400000,stadiumBookValue:600000,crisis:true,recoveryPlan:false,weeklyOverdraftRate:0.01};
tests.push(
['K0-reference',()=>{const x=creditExperiment('K0',creditFixture);assert.equal(x.loanLimit,450000);assert.equal(x.overdraftInterest,0)}],
['K1-price',()=>{const x=creditExperiment('K1',creditFixture);assert.equal(x.overdraftInterest,1000);assert.equal(x.cashAfterInterest,-101000);assert.equal(x.loanLimit,450000)}],
['K2-block',()=>{assert.equal(creditExperiment('K2',creditFixture).loanLimit,0)}],
['K2-recovery',()=>{assert.equal(creditExperiment('K2',{...creditFixture,recoveryPlan:true}).loanLimit,100000)}],
['K3-combined',()=>{const x=creditExperiment('K3',{...creditFixture,recoveryPlan:true});assert.equal(x.loanLimit,100000);assert.equal(x.overdraftInterest,1000)}],
['K-positive',()=>{for(const k of ['K0','K1','K2','K3'] as const){const x=creditExperiment(k,{...creditFixture,cash:100000,crisis:false});assert.equal(x.overdraftInterest,0);assert.equal(x.loanLimit,550000)}}],
['K-cap',()=>{const x=creditExperiment('K3',{...creditFixture,debt:800000,recoveryPlan:true});assert.equal(x.loanLimit,0)}],
['K-rate',()=>{for(const rate of [0,0.005,0.01,0.02])assert.equal(creditExperiment('K1',{...creditFixture,weeklyOverdraftRate:rate}).overdraftInterest,Math.round(100000*rate));assert.throws(()=>creditExperiment('K1',{...creditFixture,weeklyOverdraftRate:-1}))}],
['K-no-crisis',()=>{assert.equal(creditExperiment('K2',{...creditFixture,crisis:false}).loanLimit,450000)}],
['K-no-overdraft',()=>{assert.equal(creditExperiment('K3',{...creditFixture,cash:100000,recoveryPlan:true}).loanLimit,0)}]
);

// Controlled multi-week cash-flow experiment; synthetic fixtures, not full careers.
// Same operating flows across variants; no loan repayment or asset evolution here.
function creditTrajectory(k:CreditVariant,flows:number[],initial:CreditInput){
 let cash=initial.cash,debt=initial.debt,interest=0,negativeWeeks=0,borrowed=0;
 for(const flow of flows){
  const x={...initial,cash,debt};
  const p=creditExperiment(k,x);
  cash-=p.overdraftInterest;interest+=p.overdraftInterest;
  const amount=Math.min(p.loanLimit,Math.max(0,-cash));
  cash+=amount;debt+=amount;borrowed+=amount;
  cash+=flow;
  if(cash<0)negativeWeeks++;
 }
 return {cash,debt,interest,negativeWeeks,borrowed,equity:cash+initial.squadValue+initial.stadiumBookValue-debt};
}
tests.push(
['KT1-neutral',()=>{for(const k of ['K0','K1','K2','K3'] as const){const x=creditTrajectory(k,[10000,10000],{...creditFixture,cash:100000,crisis:false});assert.equal(x.cash,120000);assert.equal(x.interest,0);assert.equal(x.borrowed,0)}}],
['KT2-recovery',()=>{const x=creditTrajectory('K2',[50000,50000],{...creditFixture,recoveryPlan:true});assert.equal(x.cash,100000);assert.equal(x.debt,100000);assert.equal(x.equity,1000000)}],
['KT3-blocked',()=>{const x=creditTrajectory('K2',[50000,50000],creditFixture);assert.equal(x.cash,0);assert.equal(x.borrowed,0);assert.equal(x.negativeWeeks,1)}],
['KT4-priced',()=>{const x=creditTrajectory('K3',[50000,50000],creditFixture);assert.equal(x.interest,1510);assert.equal(x.cash,-1510);assert.equal(x.negativeWeeks,2)}],
['KT5-accounting',()=>{for(const k of ['K0','K1','K2','K3'] as const){const x=creditTrajectory(k,[-20000,10000,30000],creditFixture);assert.equal(x.equity,920000-x.interest)}}],
['KT6-comparison',()=>{for(const k of ['K0','K1','K2','K3'] as const){const x=creditTrajectory(k,Array.from({length:44},(_,i)=>i<22?-10000:20000),creditFixture);assert.ok(Number.isFinite(x.cash));console.log(JSON.stringify({kind:'synthetic-credit-trajectory',variant:k,...x}))}}]
);

// Second-stage synthetic experiment: dynamic board, loan interest and principal.
// Explicit experimental parameters; not a production settlement implementation.
function dynamicCredit(k:CreditVariant,flows:number[],initial:CreditInput,loanRate:number,repayment:number,wageBill=100000,stopAtBankruptcy=false){
 let cash=initial.cash,debt=initial.debt,interest=0,overdraftInterest=0,principal=0,borrowed=0,negativeWeeks=0,crisisWeeks=0,elapsed=0,bankrupt=false;
 const assets=initial.squadValue+initial.stadiumBookValue;
 for(const flow of flows){
  if(stopAtBankruptcy&&solv(cash,initial.squadValue,initial.stadiumBookValue,debt).isBankrupt){bankrupt=true;break;}
  elapsed++;
  const level=board({cash,debt,equity:cash+assets-debt,wageBill,projectedIncome:300000,weeklyCashflow:flow}).level;
  const crisis=level==='Krise';if(crisis)crisisWeeks++;
  const p=creditExperiment(k,{...initial,cash,debt,crisis});
  const i=Math.round(debt*loanRate);interest+=i;overdraftInterest+=p.overdraftInterest;cash-=i+p.overdraftInterest;
  const amount=Math.min(p.loanLimit,Math.max(0,-cash));cash+=amount;debt+=amount;borrowed+=amount;
  cash+=flow;
  const paid=Math.min(debt,repayment,Math.max(0,cash));cash-=paid;debt-=paid;principal+=paid;
  if(cash<0)negativeWeeks++;
  if(stopAtBankruptcy&&solv(cash,initial.squadValue,initial.stadiumBookValue,debt).isBankrupt){bankrupt=true;break;}
 }
 return {cash,debt,interest,overdraftInterest,principal,borrowed,negativeWeeks,crisisWeeks,elapsed,bankrupt,equity:cash+assets-debt};
}
tests.push(
['KD1-interest',()=>{const x=dynamicCredit('K0',[0],{...creditFixture,cash:100000,debt:110000},0.01,0);assert.equal(x.interest,1100);assert.equal(x.cash,98900)}],
['KD2-principal',()=>{const x=dynamicCredit('K0',[0],{...creditFixture,cash:100000,debt:110000},0,10000);assert.equal(x.cash,90000);assert.equal(x.debt,100000);assert.equal(x.equity,990000)}],
['KD3-no-negative-repayment',()=>{const x=dynamicCredit('K0',[-200000],{...creditFixture,cash:100000,debt:110000},0,10000);assert.equal(x.principal,0);assert.equal(x.cash,-100000)}],
['KD4-conservation',()=>{for(const k of ['K0','K1','K2','K3'] as const){const x=dynamicCredit(k,[-20000,10000,30000],creditFixture,0.01,10000);assert.equal(x.equity,920000-x.interest-x.overdraftInterest);assert.equal(x.debt,x.borrowed-x.principal)}}],
['KD5-dynamic-crisis',()=>{const x=dynamicCredit('K2',[-200000,300000],{...creditFixture,cash:100000,debt:0},0,0);assert.equal(x.crisisWeeks,0);assert.equal(x.negativeWeeks,1)}],
['KD6-comparison',()=>{for(const k of ['K0','K1','K2','K3'] as const){for(const rate of [0.005,0.01,0.02]){const x=dynamicCredit(k,Array.from({length:44},(_,i)=>i<22?-10000:20000),{...creditFixture,weeklyOverdraftRate:rate},0.2/22,10000);assert.equal(x.equity,1120000-x.interest-x.overdraftInterest);console.log(JSON.stringify({kind:'dynamic-credit-trajectory',variant:k,rate,...x}))}}}]
);

// Crisis coverage: deliberate severe operating losses, followed by recovery.
const crisisFlows=[-200000,-200000,300000,300000];
tests.push(
['KC1-trigger',()=>{const x=dynamicCredit('K0',crisisFlows,creditFixture,0,0,300000);assert.ok(x.crisisWeeks>0,'crisis coverage required')}],
['KC2-policy-effect',()=>{const a=dynamicCredit('K0',crisisFlows,creditFixture,0,0,300000);const b=dynamicCredit('K2',crisisFlows,creditFixture,0,0,300000);assert.ok(b.crisisWeeks>0);assert.ok(a.borrowed>b.borrowed,'restriction must affect borrowing')}],
['KC3-recovery',()=>{const a=dynamicCredit('K2',crisisFlows,{...creditFixture,recoveryPlan:true},0,0,300000);const b=dynamicCredit('K2',crisisFlows,creditFixture,0,0,300000);assert.ok(a.borrowed>b.borrowed);assert.ok(a.cash>0);assert.equal(a.equity,b.equity)}],
['KC4-combined',()=>{const x=dynamicCredit('K3',crisisFlows,creditFixture,0,0,300000);assert.ok(x.crisisWeeks>0);assert.ok(x.overdraftInterest>0);assert.equal(x.equity,1100000-x.overdraftInterest)}],
['KC5-negative-control',()=>{const requireCrisis=(n:number)=>assert.ok(n>0,'crisis coverage required');const x=dynamicCredit('K0',[10000,10000],{...creditFixture,cash:100000},0,0);assert.throws(()=>requireCrisis(x.crisisWeeks),{name:'AssertionError'})}],
['KC6-matrix',()=>{for(const k of ['K0','K1','K2','K3'] as const){for(const recoveryPlan of [false,true]){const x=dynamicCredit(k,crisisFlows,{...creditFixture,recoveryPlan},0.2/22,10000,300000);assert.ok(x.crisisWeeks>0);assert.equal(x.equity,1100000-x.interest-x.overdraftInterest);console.log(JSON.stringify({kind:'crisis-credit-trajectory',variant:k,recoveryPlan,...x}))}}}]
);

// Long-horizon synthetic stress matrix, not full game careers.
for(const weeks of [22,44,440]){
 for(const profile of ['recovery','persistent','cyclical'] as const){
  tests.push(['KL-'+weeks+'-'+profile,()=>{
   const flows=Array.from({length:weeks},(_,i)=>profile==='recovery'?(i<2?-200000:30000):profile==='persistent'?-200000:(i%4<2?-200000:300000));
   for(const k of ['K0','K1','K2','K3'] as const)for(const recoveryPlan of [false,true]){
    const x=dynamicCredit(k,flows,{...creditFixture,recoveryPlan},0.2/22,10000,300000);
    assert.ok(x.crisisWeeks>0,'crisis coverage required');
    assert.ok(x.debt>=0);assert.ok(x.negativeWeeks<=weeks);assert.ok(x.crisisWeeks<=weeks);
    assert.equal(x.debt,x.borrowed-x.principal);
    assert.equal(x.equity,900000+flows.reduce((a,b)=>a+b,0)-x.interest-x.overdraftInterest);
    console.log(JSON.stringify({kind:'long-credit-trajectory',weeks,profile,variant:k,recoveryPlan,...x}));
   }
  }]);
 }
}

// Bankruptcy-aware synthetic trajectories using existing production solvency function.
const severeFlows=Array(440).fill(-200000);
tests.push(
['KB1-initial-bankruptcy',()=>{const x=dynamicCredit('K0',[100000],{...creditFixture,cash:-1500000},0.2/22,10000,300000,true);assert.equal(x.bankrupt,true);assert.equal(x.elapsed,0);assert.equal(x.interest,0)}],
['KB2-boundary',()=>{const x=dynamicCredit('K0',[-1],{...creditFixture,cash:-1499999},0,0,300000,true);assert.equal(x.elapsed,1);assert.equal(x.bankrupt,true)}],
['KB3-stop-matrix',()=>{for(const k of ['K0','K1','K2','K3'] as const)for(const recoveryPlan of [false,true]){const x=dynamicCredit(k,severeFlows,{...creditFixture,recoveryPlan},0.2/22,10000,300000,true);assert.ok(x.bankrupt);assert.ok(x.elapsed<440);assert.equal(x.equity,900000-200000*x.elapsed-x.interest-x.overdraftInterest);console.log(JSON.stringify({kind:'bankruptcy-credit-trajectory',variant:k,recoveryPlan,...x}))}}],
['KB4-no-post-bankruptcy',()=>{for(const k of ['K0','K1','K2','K3'] as const){const a=dynamicCredit(k,severeFlows,creditFixture,0.2/22,10000,300000,true);const b=dynamicCredit(k,severeFlows.slice(0,a.elapsed),creditFixture,0.2/22,10000,300000,true);assert.deepEqual(a,b)}}],
['KB5-recovery',()=>{for(const k of ['K0','K1','K2','K3'] as const){const x=dynamicCredit(k,[-200000,-200000,...Array(438).fill(30000)],creditFixture,0.2/22,10000,300000,true);assert.equal(x.bankrupt,false);assert.equal(x.elapsed,440);assert.equal(x.debt,0)}}],
['KB6-negative-control',()=>{const x=dynamicCredit('K0',severeFlows,creditFixture,0.2/22,10000,300000,false);assert.throws(()=>assert.ok(x.bankrupt&&x.elapsed<440),{name:'AssertionError'})}]
);

// Isolated intervention scenarios: assumed operating savings, not actual club actions.
// Interventions start at a predetermined week; no production policy changes.
type Intervention='I0'|'I1'|'I2'|'I3';
function intervention(k:CreditVariant,i:Intervention,flows:number[],start:number,savings:number,cap:number){
 const adjusted=flows.map((f,n)=>n>=start&&(i==='I1'||i==='I3')?f+savings:f);
 // Rate cap is applied from inception in this experiment, independently of savings timing.
 const rate=i==='I2'||i==='I3'?Math.min(creditFixture.weeklyOverdraftRate,cap):creditFixture.weeklyOverdraftRate;
 return dynamicCredit(k,adjusted,{...creditFixture,weeklyOverdraftRate:rate},0.2/22,10000,300000,true);
}
const interventionFlows=Array(44).fill(-200000);
tests.push(
['KI1-reference',()=>{assert.deepEqual(intervention('K3','I0',interventionFlows,2,220000,0.005),dynamicCredit('K3',interventionFlows,creditFixture,0.2/22,10000,300000,true))}],
['KI2-recovery',()=>{const x=intervention('K2','I1',interventionFlows,2,230000,0.005);assert.equal(x.bankrupt,false);assert.equal(x.elapsed,44);assert.ok(x.cash>0)}],
['KI3-rate-cap',()=>{const a=intervention('K3','I0',interventionFlows,2,0,0.005);const b=intervention('K3','I2',interventionFlows,2,0,0.005);assert.ok(b.overdraftInterest<a.overdraftInterest);assert.ok(b.bankrupt)}],
['KI4-late-action',()=>{const a=intervention('K2','I1',interventionFlows,10,230000,0.005);assert.ok(a.bankrupt);assert.equal(a.elapsed,7)}],
['KI5-insufficient-action',()=>{const a=intervention('K2','I1',interventionFlows,2,100000,0.005);assert.ok(a.bankrupt);assert.ok(a.elapsed>7)}],
['KI6-matrix',()=>{for(const k of ['K0','K1','K2','K3'] as const)for(const i of ['I0','I1','I2','I3'] as const)for(const start of [2,6,10]){const x=intervention(k,i,interventionFlows,start,230000,0.005);const total=interventionFlows.slice(0,x.elapsed).reduce((a,b,n)=>a+b+(n>=start&&(i==='I1'||i==='I3')?230000:0),0);assert.equal(x.equity,900000+total-x.interest-x.overdraftInterest);assert.equal(x.debt,x.borrowed-x.principal);console.log(JSON.stringify({kind:'intervention-credit-trajectory',variant:k,intervention:i,start,...x}))}}]
);

let passed=0;
for(const [id,test] of tests){try{test();passed++;console.log('PASS A2-T1.'+id)}catch(e){console.error('FAIL A2-T1.'+id,e)}}
console.log(JSON.stringify({suite:'A2-T1',passed,total:tests.length}));if(passed!==tests.length)process.exitCode=1;
