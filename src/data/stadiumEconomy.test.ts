import { createKeyedTestStorage } from './keyedTestStorage';
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createNewClubGameState, GameProvider, loadGameState, useGame, type GameState } from '../context/GameContext';
import { LEAGUES, getSeasonFixtures } from './leagues';
import { calculateLoanOffer, calculateSquadValue, calculateStadiumBookValue, createEconomyTransaction, STADIUM_UPGRADE_COST, STADIUM_UPGRADE_SEATS, TICKET_PRICE } from '../lib/economy';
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
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:createKeyedTestStorage(() => saved, value => { saved = value; })});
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
    assert.equal(initial.stadiumCapacity,[3000,1800,1000,500][index]);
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

it('forecasts the actual home or away week and demand-dependent payback at the new price, in every division',()=>{
  for(const l of LEAGUES){
    const team=l.teams[0],initial=createNewClubGameState(team);
    const fixtures=getSeasonFixtures(team,initial.leagueMembership);
    // Hold physical capacity fixed across divisions to isolate demand and venue.
    // Candidate formula: 75 kr average gate - 60 kr average marginal cost + 12 kr sponsor per extra spectator - 6 kr per built seat.
    for(const [fans,net,payback] of [[1200,-15000,null],[3000,-15000,null],[3500,-1500,null],[4000,12000,209],[5500,52500,48]] as const){
      const home=loadGameState({...initial,stadiumCapacity:3000,fanCount:fans,week:fixtures.find(f=>f.isHome)!.week})!;
      const away=loadGameState({...initial,stadiumCapacity:3000,fanCount:fans,week:fixtures.find(f=>!f.isHome)!.week})!;
      const h=getStadiumUpgradePreview(home),a=getStadiumUpgradePreview(away);
      assert.equal(h.netChange,net);
      assert.equal(h.paybackWeeks,payback);
      assert.equal(a.netChange,h.netChange);
      assert.equal(a.paybackWeeks,h.paybackWeeks);
      const extraAttendees=Math.max(0,Math.min(fans,5500)-Math.min(fans,3000));
      assert.equal(h.operationsChange,15000+120*extraAttendees);
      assert.equal(a.operationsChange,15000);
      assert.equal(h.cash,initial.budget-2500000);
      assert.equal(h.before.equity,h.after.equity);
      assert.equal(h.after.ticketRevenue,Math.min(fans,5500)*150);
      assert.equal(a.after.ticketRevenue,0);
    }
  }
});

it('displays the approved price and full-demand payback and does not promise returns without demand',()=>{
  const initial=createNewClubGameState(club);
  const render=(state:GameState)=>renderToStaticMarkup(createElement(GameProvider,{initialState:state,children:createElement(StadiumView)}));
  const funded=render(loadGameState({...initial,fanCount:3500})!);
  assert.match(funded,/Stadionombygning/);
  for(const step of [500,1000,1500,2000,2500])assert.match(funded,new RegExp(`<option value="${step}"`));
  assert.match(funded,/<option value="reduce">Reducér/);
  assert.match(funded,/Ombygningspris: <strong>500[.]000 kr<\/strong>/);
  assert.match(funded,/Udbyg stadion \(500[.]000 kr\)/);
  assert.match(funded,/tilbagebetalingstid: <strong>48 uger/);
  const low=render(loadGameState({...initial,budget:499999,fanCount:1200})!);
  assert.match(low,/Klubben har ikke råd/);
  assert.match(low,/Ingen tilbagebetalingstid/);
  assert.match(low,/Du mangler 1 kr/);
  assert.match(low,/<button[^>]*disabled[^>]*>Udbyg stadion/);
});
