import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createNewClubGameState, GameProvider, loadGameState, useGame, type GameState } from '../context/GameContext';
import { LEAGUES, getSeasonFixtures } from './leagues';
import { calculateLoanOffer, calculateSquadValue, calculateStadiumBookValue, createEconomyTransaction, STADIUM_UPGRADE_COST, STADIUM_UPGRADE_SEATS, TICKET_PRICE, getStartingStadiumCapacity, calculateStadiumChange } from '../lib/economy';
import { getStadiumUpgradePreview, getWeekForecast } from '../lib/economyPreview';
import StadiumView from '../components/StadiumView';

const capture=(state:GameState)=>{
  let actions!:ReturnType<typeof useGame>;
  const Capture=()=>{actions=useGame();return null;};
  renderToStaticMarkup(createElement(GameProvider,{initialState:state,children:createElement(Capture)}));
  return actions;
};
const withStorage=(callback:()=>void)=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');let saved:string|null=null;
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>saved,setItem:(_key:string,value:string)=>{saved=value;},removeItem:()=>{saved=null;}}});
  try{callback();}finally{if(old)Object.defineProperty(globalThis,'localStorage',old);else Reflect.deleteProperty(globalThis,'localStorage');}
};
const offer=(state:GameState)=>calculateLoanOffer({cash:state.budget,debt:state.economy.debt,
  stadiumBookValue:state.economy.stadiumBookValue,squadValue:calculateSquadValue(state.squad.players)});
const club=LEAGUES[0].teams[0];

it('charges precisely 2.5m for 2,500 seats while retaining all starting stadium valuations and ticket prices',()=>{
  assert.equal(STADIUM_UPGRADE_COST,2500000);
  assert.equal(STADIUM_UPGRADE_SEATS,2500);
  assert.equal(TICKET_PRICE,150);
  for(const [index,l] of LEAGUES.entries())for(const team of l.teams){
    const initial=createNewClubGameState(team);
    assert.equal(initial.stadiumCapacity,getStartingStadiumCapacity(team.league));
    assert.equal(initial.economy.stadiumBookValue,[3800000,2800000,2100000,1500000][index]);
    assert.equal(calculateStadiumBookValue(team,8000),initial.economy.stadiumBookValue+1000000);
  }
});

it('preserves old investments, debt, balances and loan limits, including reloading a legacy save without a book value',()=>{
  for(const l of LEAGUES){
    const initial=createNewClubGameState(l.teams[0]),baseValue=initial.economy.stadiumBookValue;
    const entries=[createEconomyTransaction(1,1,1,'expense','stadium_upgrade',500000,'Tidligere udvidelse'),
      createEconomyTransaction(2,1,2,'expense','stadium_upgrade',500000,'Tidligere udvidelse')];
    const raw={...initial,budget:4200000,stadiumCapacity:8000,week:3,economy:{...initial.economy,
      debt:1000000,stadiumBookValue:baseValue+1000000,transactions:entries,transactionSequence:2}};
    const state=loadGameState(raw)!;
    assert.equal(state.budget,raw.budget);
    assert.equal(state.stadiumCapacity,8000);
    assert.equal(state.economy.stadiumBookValue,baseValue+1000000);
    assert.equal(state.economy.debt,1000000);
    assert.deepEqual(state.economy.transactions,entries);
    assert.deepEqual(offer(state),offer(raw));
    assert.deepEqual(offer(loadGameState(JSON.parse(JSON.stringify(state)))!),offer(state));
    const legacy=loadGameState({...raw,economy:{...raw.economy,stadiumBookValue:undefined}})!;
    assert.equal(legacy.economy.stadiumBookValue,baseValue+1000000);
    assert.deepEqual(offer(legacy),offer(state));
  }
});

it('adds only the actual new investment to book value, exactly matches the preview and preserves equity/loan capacity across reload and repeated purchases',()=>withStorage(()=>{
  const initial=createNewClubGameState(club);
  const oldValue=initial.economy.stadiumBookValue+1000000;
  const legacy=loadGameState({...initial,budget:6000000,stadiumCapacity:8000,fanCount:12000,
    economy:{...initial.economy,stadiumBookValue:oldValue,debt:500000}})!;
  const cash=legacy.budget,oldOffer=offer(legacy),oldEquity=getWeekForecast(legacy).equity;
  const actions=capture(legacy);
  let previous=legacy;
  for(let n=1;n<=2;n++){
    const preview=getStadiumUpgradePreview(previous);
    actions.upgradeStadium();
    const upgraded=loadGameState()!;
    assert.equal(upgraded.budget,cash-n*2500000);
    assert.equal(upgraded.stadiumCapacity,8000+n*2500);
    assert.equal(upgraded.economy.stadiumBookValue,oldValue+n*2500000);
    assert.equal(upgraded.economy.transactions.length,n);
    assert.equal(upgraded.economy.transactions.at(-1)?.amount,2500000);
    assert.equal(upgraded.economy.transactions.at(-1)?.category,'stadium_upgrade');
    assert.equal(upgraded.economy.transactions.at(-1)?.type,'expense');
    assert.equal(getWeekForecast(upgraded).equity,oldEquity);
    assert.deepEqual(offer(upgraded),oldOffer);
    assert.deepEqual(getWeekForecast(upgraded),preview.after);
    assert.equal(loadGameState(JSON.parse(JSON.stringify(upgraded)))!.economy.stadiumBookValue,oldValue+n*2500000);
    previous=upgraded;
  }
  actions.upgradeStadium();
  assert.deepEqual(loadGameState(),previous);
}));

it('rejects a purchase at one krone below the new price and allows an exactly funded expansion',()=>withStorage(()=>{
  const initial=createNewClubGameState(club);
  const low=loadGameState({...initial,budget:2499999})!;
  capture(low).upgradeStadium();
  assert.equal(loadGameState(),null);
  const exact=loadGameState({...initial,budget:2500000})!;
  const actions=capture(exact);
  actions.upgradeStadium();
  const next=loadGameState()!;
  assert.equal(next.budget,0);
  assert.equal(next.stadiumCapacity,5500);
  assert.equal(next.economy.stadiumBookValue,initial.economy.stadiumBookValue+2500000);
  actions.upgradeStadium();
  assert.deepEqual(loadGameState(),next);
}));

it('forecasts flexible stadium expansion with venue-specific tickets and unchanged equity',()=>{
  for(const l of LEAGUES){
    const team=l.teams[0],initial=createNewClubGameState(team);
    const fixtures=getSeasonFixtures(team,initial.leagueMembership);
    for(const fans of [1200,3000,3500,4000,5500]){
      const home=loadGameState({...initial,fanCount:fans,week:fixtures.find(f=>f.isHome)!.week})!;
      const away=loadGameState({...initial,fanCount:fans,week:fixtures.find(f=>!f.isHome)!.week})!;
      const h=getStadiumUpgradePreview(home),a=getStadiumUpgradePreview(away);
      assert.equal(h.netChange,a.netChange);
      assert.equal(h.paybackWeeks,a.paybackWeeks);
      const deltaGate=Math.min(fans,initial.stadiumCapacity+2500)-Math.min(fans,initial.stadiumCapacity);
      assert.equal(h.operationsChange,15000+120*deltaGate);
      assert.equal(a.operationsChange,15000);
      assert.equal(h.cash,initial.budget-2500000);
      assert.equal(h.before.equity,h.after.equity);
      assert.equal(h.after.ticketRevenue,Math.min(fans,initial.stadiumCapacity+2500)*150);
      assert.equal(a.after.ticketRevenue,0);
      assert.equal(h.paybackWeeks,h.netChange>0?Math.ceil(2500000/h.netChange):null);
    }
  }
});

it('validates all new stadium increments and prevents demolition below minimum',()=>{
  for(const seats of [500,1000,1500,2000,2500]){
    assert.equal(calculateStadiumChange(5500,'expand',seats)?.cost,seats*1000);
    assert.equal(calculateStadiumChange(5500,'reduce',seats)?.cost,seats*100);
  }
  assert.equal(calculateStadiumChange(500,'reduce',500),null);
  assert.equal(calculateStadiumChange(1000,'reduce',500)?.nextCapacity,500);
});

it('shows flexible construction prices, demand-aware forecasts and valid starting capacities',()=>{
  const initial=createNewClubGameState(club);
  const render=(state:GameState)=>renderToStaticMarkup(createElement(GameProvider,{initialState:state,children:createElement(StadiumView)}));
  const funded=render(loadGameState({...initial,fanCount:5500})!);
  assert.match(funded,/Stadionombygning/);
  assert.match(funded,/Udbyg stadion/);
  assert.match(funded,/Ny kapacitet/);
  assert.match(funded,/3[.]500 pladser/);
  const low=render(loadGameState({...initial,budget:499999})!);
  assert.match(low,/Klubben har ikke råd til ombygningen/);
});


it('AP3-U2.1 accounts for demolition cash, asset write-down, equity and loan limits across reload',()=>withStorage(()=>{
  const initial=createNewClubGameState(club);
  const original=loadGameState({...initial,budget:3000000,stadiumCapacity:3000,
    economy:{...initial.economy,debt:500000,stadiumBookValue:3600000}})!;
  const beforeEquity=getWeekForecast(original).equity;
  const beforeOffer=offer(original);
  const actions=capture(original);
  assert.equal(actions.changeStadium('reduce',500),null);
  const reduced=loadGameState()!;
  const demolitionCost=500*100;
  const writeDown=Math.round(original.economy.stadiumBookValue*500/original.stadiumCapacity);
  assert.equal(reduced.stadiumCapacity,2500);
  assert.equal(reduced.budget,original.budget-demolitionCost);
  assert.equal(reduced.economy.stadiumBookValue,original.economy.stadiumBookValue-writeDown);
  assert.equal(reduced.economy.debt,original.economy.debt);
  assert.equal(getWeekForecast(reduced).equity,beforeEquity-demolitionCost-writeDown);
  assert.equal(reduced.economy.transactions.length,original.economy.transactions.length+1);
  const entry=reduced.economy.transactions.at(-1)!;
  assert.equal(entry.amount,demolitionCost);
  assert.equal(entry.type,'expense');
  assert.match(entry.description,/Stadionreduktion/);
  assert.equal(reduced.economy.transactionSequence,original.economy.transactionSequence+1);
  assert.deepEqual(offer(reduced),calculateLoanOffer({cash:reduced.budget,debt:reduced.economy.debt,
    stadiumBookValue:reduced.economy.stadiumBookValue,squadValue:calculateSquadValue(reduced.squad.players)}));
  assert.ok(offer(reduced).maxDebt <= beforeOffer.maxDebt);
  const reloaded=loadGameState(JSON.parse(JSON.stringify(reduced)))!;
  assert.equal(getWeekForecast(reloaded).equity,getWeekForecast(reduced).equity);
  assert.deepEqual(offer(reloaded),offer(reduced));
  assert.deepEqual(reloaded.economy.transactions,reduced.economy.transactions);
  assert.equal(actions.changeStadium('reduce',2500),'Ugyldig stadionændring eller færre end 500 pladser.');
}));


it('AP3-U2 QA reconciles sponsor, media, ticket and operating forecasts for all stadium choices',()=>withStorage(()=>{
  for(const league of LEAGUES){
    const team=league.teams[0];
    const initial=createNewClubGameState(team);
    const base=loadGameState({...initial,budget:12000000,fanCount:5000,stadiumCapacity:5500})!;
    for(const direction of ['expand','reduce'] as const)for(const seats of [500,1000,1500,2000,2500]){
      const change=calculateStadiumChange(base.stadiumCapacity,direction,seats)!;
      const expectedBook=direction==='expand' ? base.economy.stadiumBookValue+change.cost
        : Math.max(0,base.economy.stadiumBookValue-Math.round(base.economy.stadiumBookValue*seats/base.stadiumCapacity));
      const projected=getWeekForecast(base,{cash:base.budget-change.cost,
        stadiumCapacity:change.nextCapacity,stadiumBookValue:expectedBook});
      const actions=capture(base);
      assert.equal(actions.changeStadium(direction,seats),null);
      const actual=loadGameState()!;
      assert.equal(actual.budget,base.budget-change.cost);
      assert.equal(actual.economy.stadiumBookValue,expectedBook);
      assert.equal(actual.stadiumCapacity,change.nextCapacity);
      const forecast=getWeekForecast(actual);
      for(const field of ['sponsorIncome','mediaIncome','ticketRevenue','operationsCost','averageWeekNet','equity','cashAfterSettlement'] as const)
        assert.equal(forecast[field],projected[field],team.name+' '+direction+' '+seats+' '+field);
      assert.deepEqual(getWeekForecast(loadGameState(JSON.parse(JSON.stringify(actual)))!),forecast);
    }
  }
}));

it('AP3-U2 QA compares 5, 10 and 20 season operating projections, without presenting them as simulated careers',()=>{
  const weeksPerSeason=22;
  for(const league of LEAGUES){
    const initial=createNewClubGameState(league.teams[0]);
    const baseline=getWeekForecast(initial);
    const projectedNet=baseline.averageWeekNet;
    const horizons=[5,10,20];
    const projections=horizons.map(seasons=>({
      seasons,weeks:seasons*weeksPerSeason,
      operatingCashDelta:projectedNet*seasons*weeksPerSeason,
      mediaIncome:baseline.mediaIncome*seasons*weeksPerSeason,
      sponsorIncome:baseline.sponsorIncome*seasons*weeksPerSeason,
      stadiumOperations:baseline.operationsCost*seasons*weeksPerSeason,
    }));
    assert.equal(projections[1].operatingCashDelta,projections[0].operatingCashDelta*2);
    assert.equal(projections[2].operatingCashDelta,projections[0].operatingCashDelta*4);
    assert.ok(projections.every(p=>Number.isFinite(p.operatingCashDelta)));
    assert.ok(projections.every(p=>p.mediaIncome>=0&&p.sponsorIncome>=0&&p.stadiumOperations>=0));
  }
});
