import { createKeyedTestStorage } from './keyedTestStorage';
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createNewClubGameState, GameProvider, getUpcomingCupFixture, loadGameState, purchasePlayer, useGame, type GameState } from '../context/GameContext';
import { getSeasonFixtures, LEAGUES } from './leagues';
import { getTeamSquad, selectMatchSquad } from './players';
import { calculateAttendanceEstimate, calculatePeriodSummary, calculateWeeklyMediaIncome, calculateWeeklySponsorIncome, calculateWeeklyOperationsCost, calculateTicketRevenue, createEconomyTransaction, TICKET_PRICE } from '../lib/economy';
import { getWeekForecast, getStadiumUpgradePreview } from '../lib/economyPreview';
import { playRequiredCupMatch } from './cupTestHelper';
import EconomyView from '../components/EconomyView';
import StadiumView from '../components/StadiumView';

const budgets=[15000000,12000000,10500000,9500000];
// AP3 isolated linear comparison tariff; historical AP2 remains unchanged.
const media=[90000,80000,70000,60000];
const buyXI=(state:GameState)=>selectMatchSquad(getTeamSquad(state.selectedClub)).reduce((next,p)=>purchasePlayer(next,p.id),state);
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
it('can buy a full club XI with at least 1.7m reserve at every starting club, and all 48 clubs have 11 home and 11 away fixtures',()=>{
  let lowest=Infinity;
  for(const [i,league] of LEAGUES.entries())for(const club of league.teams){
    const initial=createNewClubGameState(club);
    assert.equal(initial.budget,budgets[i]);
    assert.equal(calculateWeeklyMediaIncome(club),media[i]);
    const xi=buyXI(initial);
    assert.equal(Object.keys(xi.squad.players).length,11,club.name);
    assert.ok(xi.budget>=1700000,`${club.name}: ${xi.budget}`);
    lowest=Math.min(lowest,xi.budget);
    const fixtures=getSeasonFixtures(club,xi.leagueMembership);
    assert.equal(fixtures.filter(f=>f.isHome).length,11);
    assert.equal(fixtures.filter(f=>!f.isHome).length,11);
  }
  assert.equal(lowest,1710000);
});
it('graduated media and ordinary operating contribution increase at every adjacent promotion for the same club',()=>{
  const base=LEAGUES[3].teams[0];
  const clubs=LEAGUES.map(league=>({...base,league:league.name}));
  const sponsors=clubs.map(c=>calculateWeeklySponsorIncome(c,1200,75,3000,'none'));
  const operating=clubs.map(c=>calculateWeeklyOperationsCost(c,1200,3000));
  const contribution=clubs.map((c,i)=>calculateWeeklyMediaIncome(c)+sponsors[i]-operating[i]);
  assert.deepEqual(clubs.map(c=>calculateWeeklyMediaIncome(c)),media);
  for(let i=0;i<3;i++)assert.ok(sponsors[i]>sponsors[i+1]);
  assert.deepEqual(contribution.slice(0,3).map((n,i)=>n-contribution[i+1]),[17000,9000,11000]);
});
it('changes actual gate receipts and marginal attendance costs with venue, while representative weekly net and payback stay identical',()=>{
  for(const [i,{teams}] of LEAGUES.entries()){
    const club=teams[0],base=buyXI(createNewClubGameState(club));
    const fixtures=getSeasonFixtures(club,base.leagueMembership);
    const home=loadGameState({...base,week:fixtures.find(f=>f.isHome)!.week})!;
    const away=loadGameState({...base,week:fixtures.find(f=>!f.isHome)!.week})!;
    const h=getWeekForecast(home),a=getWeekForecast(away);
    assert.equal(h.mediaIncome,media[i]);assert.equal(a.mediaIncome,h.mediaIncome);
    const attendance=Math.min(1200,base.stadiumCapacity);
    const marginalCost=120*Math.max(0,attendance-500); // AP3 A120/500 comparison tariff
    assert.equal(h.ticketRevenue,attendance*TICKET_PRICE);assert.equal(a.ticketRevenue,0);
    assert.equal(h.income-a.income,h.ticketRevenue);
    assert.equal(h.expenses-a.expenses,marginalCost);
    assert.equal(h.operationsCost-a.operationsCost,marginalCost);
    assert.equal(h.averageWeekIncome,a.averageWeekIncome);
    assert.equal(h.averageWeekNet,a.averageWeekNet);
    assert.equal(h.averageTicketRevenue,h.ticketRevenue/2);
    assert.equal(h.cashAfterSettlement-a.cashAfterSettlement,h.ticketRevenue-marginalCost);
    assert.deepEqual(home.economy.boardStatus,away.economy.boardStatus);
    const previewHome=getStadiumUpgradePreview({...home,fanCount:5500});
    const previewAway=getStadiumUpgradePreview({...away,fanCount:5500});
    const newCapacity=base.stadiumCapacity+2500;
    assert.equal(previewHome.ticketChange,75*(Math.min(5500,newCapacity)-Math.min(5500,base.stadiumCapacity)));
    assert.equal(previewHome.netChange,previewAway.netChange);
    assert.equal(previewHome.paybackWeeks,previewAway.paybackWeeks);
    assert.equal(previewHome.after.ticketRevenue,Math.min(5500,newCapacity)*TICKET_PRICE);
    assert.equal(previewAway.after.ticketRevenue,0);
  }
});
it('settles every real league week exactly once in all four divisions, with 11 home ticket entries and 22 media entries regardless of cup participation',()=>withStorage(()=>{
  for(const [i,{teams}] of LEAGUES.entries()){
    const club=teams[0],initial=buyXI(createNewClubGameState(club)),actions=capture(initial);
    const fixtures=getSeasonFixtures(club,initial.leagueMembership);
    let cash=initial.budget,operatingNet=0;
    for(const fixture of fixtures){
      const [user,opponent]=fixture.week%3===1?[2,0]:fixture.week%3===2?[1,1]:[0,2];
      actions.recordMatchResult(fixture,user,opponent);
      const played=loadGameState()!;
      assert.equal(played.week,fixture.week);
      const cupFixture=getUpcomingCupFixture(played);
      playRequiredCupMatch(actions,played);
      const cupHome=Boolean(cupFixture?.isHome);
      const preSettlement=loadGameState()!;
      const expectedCupOperations=cupHome?120*Math.max(0,Math.min(preSettlement.fanCount,preSettlement.stadiumCapacity)-500):0;
      const forecast=getWeekForecast(loadGameState()!);
      assert.equal(actions.handleNextWeek(`1-${fixture.week}`),fixture.isHome?forecast.ticketRevenue:0);
      assert.equal(actions.handleNextWeek(`1-${fixture.week}`),null);
      const settled=loadGameState()!;
      const entries=settled.economy.transactions.filter(t=>t.season===1&&t.week===fixture.week);
      assert.equal(entries.filter(t=>t.category==='ticket_sales').length,Number(fixture.isHome));
      assert.equal(entries.filter(t=>t.category==='media_income').length,1);
      assert.equal(entries.find(t=>t.category==='media_income')?.amount,media[i]);
      assert.equal(entries.filter(t=>t.category==='wages').length,1);
      assert.equal(entries.filter(t=>t.category==='sponsor').length,1);
      assert.equal(entries.filter(t=>t.category==='operations').length,1);
      const cupCosts=entries.filter(t=>t.category==='cup_operations');
      assert.equal(cupCosts.length,Number(cupHome));
      assert.ok(cupCosts.every(t=>t.type==='expense'));
      assert.equal(cupCosts.reduce((n,t)=>n+t.amount,0),expectedCupOperations);
      assert.equal(settled.budget,forecast.cashAfterSettlement);
      assert.equal(settled.budget,cash+forecast.net);
      assert.equal(settled.economy.lastWeekSummary?.net,calculatePeriodSummary(entries,1,fixture.week).net);
      cash=settled.budget;operatingNet+=forecast.net;
    }
    const final=loadGameState()!;
    assert.equal(final.season,2);
    assert.equal(final.economy.transactions.filter(t=>t.season===1&&t.category==='ticket_sales').length,11);
    assert.equal(final.economy.transactions.filter(t=>t.season===1&&t.category==='media_income').reduce((n,t)=>n+t.amount,0),22*media[i]);
    const completedCupMatches=final.cupSeasons[0].matches.filter(m=>m.isUserMatch);
    assert.equal(final.economy.transactionSequence,11+99+completedCupMatches.length+2*completedCupMatches.filter(m=>m.homeTeamId===club.id).length);
    assert.equal(final.budget,initial.budget+operatingNet);
    assert.ok(final.cupSeasons[0].matches.length===47);
  }
}));
it('keeps already-settled legacy accounts intact and excludes the old away gate from attendance',()=>{
  const club=LEAGUES[3].teams[0],initial=buyXI(createNewClubGameState(club));
  const fixtures=getSeasonFixtures(club,initial.leagueMembership);
  const h=fixtures.find(f=>f.isHome)!,a=fixtures.find(f=>!f.isHome)!;
  const home=createEconomyTransaction(1,1,h.week,'income','ticket_sales',180000,'Historisk billetsalg');
  const away=createEconomyTransaction(2,1,a.week,'income','ticket_sales',199950,'Historisk billetsalg');
  const legacy=loadGameState({...initial,budget:6000000,week:Math.max(h.week,a.week)+1,economy:{...initial.economy,
    transactions:[home,away],lastProcessedWeekKey:`1-${Math.max(h.week,a.week)}`,transactionSequence:2}})!;
  assert.equal(legacy.budget,6000000);
  assert.deepEqual(legacy.economy.transactions,[home,away]);
  assert.equal(getWeekForecast(legacy).mediaIncome,60000); // new unsettled weeks use candidate profile; old postings remain unchanged
  const estimate=calculateAttendanceEstimate(legacy.economy.transactions,1,1200,3000,new Set(fixtures.filter(f=>f.isHome).map(f=>f.week)));
  assert.equal(estimate.average,1200);assert.equal(estimate.periodCount,1);
  assert.equal(calculateTicketRevenue(1200,3000),180000);
});
it('labels venue-specific gate income, media payment and representative stadium payback in the views',()=>{
  const club=LEAGUES[0].teams[0],base=buyXI(createNewClubGameState(club));
  const away=getSeasonFixtures(club).find(f=>!f.isHome)!;
  const state=loadGameState({...base,week:away.week})!;
  const econ=renderToStaticMarkup(createElement(GameProvider,{initialState:state,children:createElement(EconomyView)}));
  assert.match(econ,/Billetsalg · udekamp \(0 kr\)/);assert.match(econ,/Medie- og TV-indtægter/);assert.match(econ,/90[.]000 kr/);
  const stadium=renderToStaticMarkup(createElement(GameProvider,{initialState:state,children:createElement(StadiumView)}));
  assert.match(stadium,/Ligaudekamp: intet billetsalg/);assert.match(stadium,/11 hjemme- og 11 udekampe/);
});
