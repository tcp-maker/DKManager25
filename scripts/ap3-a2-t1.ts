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

let passed=0;
for(const [id,test] of tests){try{test();passed++;console.log('PASS A2-T1.'+id)}catch(e){console.error('FAIL A2-T1.'+id,e)}}
console.log(JSON.stringify({suite:'A2-T1',passed,total:tests.length}));if(passed!==tests.length)process.exitCode=1;
