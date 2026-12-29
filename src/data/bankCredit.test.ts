import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createKeyedTestStorage} from './keyedTestStorage';
import {createNewClubGameState, GameProvider, loadGameState, useGame} from '../context/GameContext';
import {calculateClubSolvency,calculateLoanOffer,calculateSquadValue,WEEKLY_INTEREST_RATE} from '../lib/economy';
import {getWeekForecast} from '../lib/economyPreview';
import {getSeasonFixtures,LEAGUES} from './leagues';
import {getTeamSquadRecord} from './players';
import {withAp2Harness} from './ap2Harness';
import {getCurrentFixture,getUpcomingCupFixture} from '../context/GameContext';
import EconomyView from '../components/EconomyView';
const club=LEAGUES[0].teams[0];
function base(){
 const initial=createNewClubGameState(club),players=getTeamSquadRecord(club);
 return {...initial,budget:-100000,squad:{clubId:club.id,players},startingLineup:Object.keys(players).slice(0,11),economy:{...initial.economy,debt:1000000}};
}
test('bank boundaries use a single zero-equity threshold for all cash signs',()=>{
 assert.equal(calculateClubSolvency(-799999,800000,0,0).isBankrupt,false);
 assert.equal(calculateClubSolvency(-800000,800000,0,0).isBankrupt,true);
 assert.equal(calculateClubSolvency(-800001,800000,0,0).isBankrupt,true);
 for(const cash of [-100000,0,100000]){
  const assets=800000+cash;
  for(const delta of [-1,0,1]){
   const debt=assets+delta,solvency=calculateClubSolvency(cash,800000,0,debt);
   assert.equal(solvency.equity,-delta||0);
   assert.equal(solvency.bankruptcyThreshold,0);
   assert.equal(solvency.isBankrupt,delta>=0);
  }
 }
 const loan=calculateLoanOffer({cash:-100000,debt:100000,stadiumBookValue:1000000,squadValue:0});
 assert.deepEqual(loan,{amount:300000,maxDebt:400000,available:true});
 assert.equal(calculateLoanOffer({cash:-300000,debt:100000,stadiumBookValue:1000000,squadValue:0}).available,false);
});
test('weekly interest forecast, two postings, reloading and idempotent settlement',()=>{
 let saved:string|null=null;
 const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:createKeyedTestStorage(()=>saved,v=>{saved=v;})});
 try{
  const state=loadGameState(base())!;
  assert.ok(!state.economy.isBankrupt);
  assert.equal(state.economy.bankWarningHistory?.length,1);
  let actions!:ReturnType<typeof useGame>;
  const Capture=()=>{actions=useGame();return null;};
  renderToStaticMarkup(createElement(GameProvider,{initialState:state,children:createElement(Capture)}));
  actions.recordMatchResult(getSeasonFixtures(club)[0],0,2);
  const opening=loadGameState()!;
  assert.equal(opening.economy.bankWarningHistory?.length,1);
  const f=getWeekForecast(opening);
  assert.equal(f.ordinaryInterestCost,Math.round(opening.economy.debt*WEEKLY_INTEREST_RATE));
  assert.equal(f.overdraftInterestCost,909);
  assert.equal(f.interestCost,f.ordinaryInterestCost+909);
  assert.notEqual(actions.handleNextWeek('1-1'),null);
  const after=loadGameState()!;
  assert.equal(after.budget,f.cashAfterSettlement);
  assert.equal(after.economy.debt,opening.economy.debt-f.principalRepayment);
  const interest=after.economy.transactions.filter(t=>t.category==='interest'&&t.season===1&&t.week===1);
  assert.deepEqual(interest.map(t=>[t.description,t.amount]),[['Ugentlig rente på almindeligt lån',f.ordinaryInterestCost],['Ugentlig rente på kassekredit',909]]);
  assert.equal(actions.handleNextWeek('1-1'),null);
  assert.deepEqual(loadGameState()!.economy.bankWarningHistory,after.economy.bankWarningHistory);
 }finally{
  if(original)Object.defineProperty(globalThis,'localStorage',original);
  else Reflect.deleteProperty(globalThis,'localStorage');
 }
});
test('imported warning jumps preserve the crossed levels and recovery is visible in the economy page',()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 let saved:string|null=null;
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:createKeyedTestStorage(()=>saved,v=>{saved=v;})});
 try{
  const start=base(),reference=calculateSquadValue(start.squad.players)+start.economy.stadiumBookValue-start.economy.debt;
  const state=loadGameState({...start,budget:-Math.ceil(reference*0.75)})!;
  assert.equal(state.economy.bankWarningHistory?.[0].from,0);
  assert.equal(state.economy.bankWarningHistory?.[0].to,5);
  assert.equal(state.economy.isBankrupt,false);
  const html=renderToStaticMarkup(createElement(GameProvider,{initialState:state,children:createElement(EconomyView)}));
  assert.match(html,/Bankadvarsel 5 af 5/);
  const recovered=loadGameState({...state,budget:100})!;
  assert.equal(recovered.economy.bankWarningHistory?.[1].to,0);
  const insolvent=loadGameState({...recovered,budget:-reference})!;
  assert.equal(insolvent.economy.isBankrupt,true);
  assert.equal(insolvent.economy.bankWarningHistory?.[2].to,6);
  assert.equal(loadGameState({...insolvent,budget:100000000})!.economy.isBankrupt,true);
 }finally{
  if(original)Object.defineProperty(globalThis,'localStorage',original);
  else Reflect.deleteProperty(globalThis,'localStorage');
 }
});

test('positive-cash club fails at zero equity without drawing credit; actual loss, forecast and persisted state agree',()=>{
 withAp2Harness(9212,h=>{
  const original=base(),cash=10000000;
  const assets=calculateSquadValue(original.squad.players)+original.economy.stadiumBookValue+cash;
  const state=loadGameState({...original,budget:cash,fanCount:0,economy:{...original.economy,debt:assets-1}})!;
  assert.equal(state.economy.isBankrupt,false);assert.equal(getWeekForecast(state).equity,1);
  h.mount(state);assert.equal(h.actions().restoreGameState(state),true);
  const fixture=getCurrentFixture(h.read());assert.ok(fixture);
  h.actions().recordMatchResult(fixture,0,4);
  const cup=getUpcomingCupFixture(h.read());if(cup)h.actions().recordMatchResult(cup,0,4);
  const opening=h.read(),forecast=getWeekForecast(opening);
  assert.ok(forecast.cashAfterSettlement>0,'fixture must retain positive cash');
  assert.equal(forecast.overdraftInterestCost,0);
  assert.ok(forecast.ordinaryInterestCost>0);
  assert.equal(forecast.projectedBankCredit.used,0);
  assert.equal(forecast.projectedSolvency.isBankrupt,true);
  assert.equal(forecast.projectedBankCredit.warning,6);
  assert.equal(forecast.projectedBankCredit.insolvent,true);
  assert.equal(forecast.projectedBankCredit.overdraftBankrupt,false);
  assert.notEqual(h.actions().handleNextWeek('1-1'),null);
  const closed=h.read();
  assert.ok(closed.budget>0);
  assert.equal(closed.budget,forecast.cashAfterSettlement);
  assert.equal(closed.economy.isBankrupt,true);
  assert.equal(closed.economy.bankWarningHistory?.slice(-1)[0]?.to,6);
  assert.ok(getWeekForecast(closed).equity<=0);
  assert.equal(h.reload().economy.isBankrupt,true);
  const saved=h.primary();assert.equal(h.actions().handleNextWeek(),null);assert.notEqual(h.actions().takeLoan(1),null);assert.equal(h.primary(),saved);
 });
});
test('exact zero equity with positive cash closes on reload; an unselected career is not bankrupt',()=>{
 let saved:string|null=null;
 const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:createKeyedTestStorage(()=>saved,v=>{saved=v;})});
 try{
  let actions!:ReturnType<typeof useGame>;
  const Capture=()=>{actions=useGame();return null;};
  renderToStaticMarkup(createElement(GameProvider,{children:createElement(Capture)}));
  assert.equal(actions.gameState.selectedClub,null);
  assert.equal(actions.gameState.economy.isBankrupt,false);
  assert.deepEqual(actions.gameState.economy.bankWarningHistory??[],[]);
  const start=base(),cash=500000;
  const debt=cash+calculateSquadValue(start.squad.players)+start.economy.stadiumBookValue;
  const above=loadGameState({...start,budget:cash,economy:{...start.economy,debt:debt-1}})!;
  assert.equal(above.economy.isBankrupt,false);
  const at=loadGameState({...start,budget:cash,economy:{...start.economy,debt}})!;
  assert.equal(at.economy.isBankrupt,true);
  assert.equal(at.economy.bankWarningHistory?.slice(-1)[0]?.to,6);
  assert.equal(getWeekForecast(at).bankCredit.used,0);
  const html=renderToStaticMarkup(createElement(GameProvider,{initialState:at,children:createElement(EconomyView)}));
  assert.match(html,/egenkapitalen er opbrugt/i);
  assert.doesNotMatch(html,/−50% af klubværdien/);
 }finally{
  if(original)Object.defineProperty(globalThis,'localStorage',original);
  else Reflect.deleteProperty(globalThis,'localStorage');
 }
});
