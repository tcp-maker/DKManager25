import { createKeyedTestStorage } from './keyedTestStorage';
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createNewClubGameState, GameProvider, getUpcomingCupFixture, loadGameState, purchasePlayer, useGame, type GameState } from '../context/GameContext';
import { LEAGUES, getSeasonFixtures } from './leagues';
import { getTeamSquad, selectMatchSquad } from './players';
import { calculatePeriodSummary, calculateBoardStatus, createEconomyTransaction } from '../lib/economy';
import { getStadiumUpgradePreview, getLoanPreview, getWeekForecast } from '../lib/economyPreview';
import { getTrainingWeeklyMaintenance, getMedicalWeeklyMaintenance, TRAINING_FACILITY_COSTS, MEDICAL_FACILITY_COSTS, getTrainingMatchBonus, getMedicalMatchBonus } from '../lib/facilities';
import { getTrainingDevelopmentFactor } from '../lib/developmentRules';
import { playRequiredCupMatch } from './cupTestHelper';
import ClubView from '../components/ClubView';
import EconomyView from '../components/EconomyView';
import MatchView from '../components/MatchView';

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
const club=LEAGUES[0].teams[0];
const buyXI=(state:GameState)=>selectMatchSquad(getTeamSquad(state.selectedClub)).reduce((next,p)=>purchasePlayer(next,p.id),state);

it('uses exactly the approved 1–5 maintenance rates, retaining all prices and sporting effects',()=>{
  assert.deepEqual(TRAINING_FACILITY_COSTS,[750000,900000,1200000,1500000]);
  assert.deepEqual(MEDICAL_FACILITY_COSTS,[600000,750000,950000,1200000]);
  for(let level=1;level<=5;level++){
    assert.equal(getTrainingWeeklyMaintenance(level),(level-1)*3000);
    assert.equal(getMedicalWeeklyMaintenance(level),(level-1)*2000);
    assert.equal(getTrainingMatchBonus(level),(level-1)*1.5);
    assert.equal(getMedicalMatchBonus(level),level-1);
    assert.equal(getTrainingDevelopmentFactor(level),1+(level-1)*0.1);
  }
  for(const invalid of [undefined,null,NaN,Infinity,-1,0,'5']) {
    assert.equal(getTrainingWeeklyMaintenance(invalid),0);
    assert.equal(getMedicalWeeklyMaintenance(invalid),0);
  }
  assert.equal(getTrainingWeeklyMaintenance(100),12000);
  assert.equal(getMedicalWeeklyMaintenance(100),8000);
});

it('includes all 25 facility combinations in home, away, average, board, loan and stadium forecasts without changing normal operations',()=>{
  for(const league of LEAGUES){
    const base=buyXI(createNewClubGameState(league.teams[0]));
    const fixtures=getSeasonFixtures(base.selectedClub,base.leagueMembership);
    for(const fixture of [fixtures.find(f=>f.isHome)!,fixtures.find(f=>!f.isHome)!]){
      const current=loadGameState({...base,week:fixture.week})!;
      const baseline=getWeekForecast(current);
      assert.equal(baseline.facilityMaintenance,0);
      for(let training=1;training<=5;training++)for(let medical=1;medical<=5;medical++){
        const state=loadGameState({...current,trainingFacilityLevel:training,medicalFacilityLevel:medical})!;
        const forecast=getWeekForecast(state);
        const fee=(training-1)*3000+(medical-1)*2000;
        assert.equal(forecast.trainingMaintenance,(training-1)*3000);
        assert.equal(forecast.medicalMaintenance,(medical-1)*2000);
        assert.equal(forecast.facilityMaintenance,fee);
        assert.equal(forecast.operationsCost,baseline.operationsCost);
        assert.equal(forecast.income,baseline.income);
        assert.equal(forecast.expenses,baseline.expenses+fee);
        assert.equal(forecast.net,baseline.net-fee);
        assert.equal(forecast.averageWeekNet,baseline.averageWeekNet-fee);
        assert.equal(forecast.cashAfterSettlement,baseline.cashAfterSettlement-fee);
        assert.equal(forecast.projectedSolvency.equity,baseline.projectedSolvency.equity-fee);
        assert.deepEqual(state.economy.boardStatus,calculateBoardStatus({cash:state.budget,debt:state.economy.debt,
          equity:forecast.equity,wageBill:forecast.totalWageBill,projectedIncome:forecast.averageWeekIncome,weeklyCashflow:forecast.averageWeekNet}));
        assert.equal(getLoanPreview(state,100000).forecast.facilityMaintenance,fee);
        const preview=getStadiumUpgradePreview(state);
        assert.equal(preview.after.facilityMaintenance,fee);
        assert.equal(preview.netChange,getStadiumUpgradePreview(current).netChange);
      }
    }
  }
});

it('charges a single combined fee each actual week, including cup weeks, with no second payment or change to other transactions over 22 rounds',()=>withStorage(()=>{
  const base=buyXI(createNewClubGameState(club));
  const initial=loadGameState({...base,budget:20000000,trainingFacilityLevel:5,medicalFacilityLevel:5})!;
  let cash=initial.budget,fees=0;
  let state=initial;
  for(const fixture of getSeasonFixtures(club,initial.leagueMembership)){
    const actions=capture(state);
    actions.recordMatchResult(fixture,1,1);
    const played=loadGameState()!;
    const cupFixture=getUpcomingCupFixture(played);
    playRequiredCupMatch(actions,played);
    const cupHome=Boolean(cupFixture?.isHome);
    const preSettlement=loadGameState()!;
    const expectedCupOperations=cupHome?120*Math.max(0,Math.min(preSettlement.fanCount,preSettlement.stadiumCapacity)-500):0;
    const forecast=getWeekForecast(loadGameState()!);
    const key=`1-${fixture.week}`;
    assert.equal(actions.handleNextWeek(key),fixture.isHome?forecast.ticketRevenue:0);
    assert.equal(actions.handleNextWeek(key),null);
    state=loadGameState()!;
    const period=state.economy.transactions.filter(t=>t.season===1&&t.week===fixture.week);
    const maintenance=period.filter(t=>t.category==='facility_maintenance');
    assert.equal(maintenance.length,1);
    assert.equal(maintenance[0].amount,20000);
    assert.equal(maintenance[0].type,'expense');
    assert.match(maintenance[0].description,/træningsanlæg 12[.]000 kr[.], medicinsk anlæg 8[.]000 kr/);
    assert.equal(period.find(t=>t.category==='operations')?.amount,forecast.operationsCost);
    const cupCosts=period.filter(t=>t.category==='cup_operations');
    assert.equal(cupCosts.length,Number(cupHome));
    assert.ok(cupCosts.every(t=>t.type==='expense'));
    assert.equal(cupCosts.reduce((n,t)=>n+t.amount,0),expectedCupOperations);
    assert.equal(state.budget,cash+forecast.net);
    assert.equal(state.budget,forecast.cashAfterSettlement);
    assert.deepEqual(state.economy.lastWeekSummary,calculatePeriodSummary(period,1,fixture.week));
    cash=state.budget;fees+=maintenance[0].amount;
  }
  assert.equal(state.season,2);
  assert.equal(state.trainingFacilityLevel,5);assert.equal(state.medicalFacilityLevel,5);
  assert.equal(fees,440000);
  assert.equal(state.economy.transactions.filter(t=>t.category==='facility_maintenance').length,22);
  assert.equal(state.economy.transactions.filter(t=>t.category==='facility_maintenance').reduce((n,t)=>n+t.amount,0),440000);
  const completedCupMatches=state.cupSeasons[0].matches.filter(m=>m.isUserMatch);
    assert.equal(state.economy.transactionSequence,11+99+22+completedCupMatches.length+2*completedCupMatches.filter(m=>m.homeTeamId===club.id).length);
}));

it('preserves legacy accounts and levels on reload and charges only the first still-unsettled week at its actual levels, alongside wages, academy, interest and principal',()=>withStorage(()=>{
  const base=buyXI(createNewClubGameState(club));
  const historical=createEconomyTransaction(base.economy.transactionSequence+1,1,1,'expense','operations',123000,'Historisk drift');
  const initial=loadGameState({...base,budget:10000000,week:2,trainingFacilityLevel:3,medicalFacilityLevel:4,coachLevel:2,
    academy:{...base.academy,level:2},economy:{...base.economy,debt:1000000,transactions:[historical],
      transactionSequence:base.economy.transactionSequence+1,lastProcessedWeekKey:'1-1'}})!;
  assert.equal(initial.budget,10000000);
  assert.deepEqual(initial.economy.transactions,[historical]);
  assert.equal(getWeekForecast(initial).facilityMaintenance,12000);
  const fixture=getSeasonFixtures(initial.selectedClub,initial.leagueMembership).find(f=>f.week===2)!;
  const actions=capture(initial);
  actions.recordMatchResult(fixture,3,1);
  const played=loadGameState()!;
  assert.equal(played.economy.transactions.length,1);
  const forecast=getWeekForecast(played);
  playRequiredCupMatch(actions,played);
  assert.notEqual(actions.handleNextWeek('1-2'),null);
  const settled=loadGameState()!;
  assert.deepEqual(settled.economy.transactions[0],historical);
  const period=settled.economy.transactions.filter(t=>t.week===2);
  for(const [category,amount] of [['facility_maintenance',12000],['coach_wages',20000],['academy',15000],['interest',forecast.interestCost],['loan_repayment',50000]] as const){
    const entries=period.filter(t=>t.category===category);assert.equal(entries.length,1);assert.equal(entries[0].amount,amount);
  }
  assert.equal(settled.budget,forecast.cashAfterSettlement);
  assert.equal(settled.economy.transactions.filter(t=>t.category==='facility_maintenance'&&t.week===1).length,0);
  assert.equal(getWeekForecast(loadGameState(JSON.parse(JSON.stringify(settled)))!).facilityMaintenance,12000);
}));

it('uses the post-upgrade facility level in the same next settlement and keeps the separate, unchanged one-time purchase costs',()=>withStorage(()=>{
  const initial=buyXI(createNewClubGameState(club));
  const actions=capture(initial);
  const baseline=getWeekForecast(initial);
  assert.equal(actions.upgradeTrainingFacility(),null);
  assert.equal(actions.upgradeMedicalFacility(),null);
  const upgraded=loadGameState()!;
  assert.equal(upgraded.budget,initial.budget-750000-600000);
  assert.equal(upgraded.trainingFacilityLevel,2);assert.equal(upgraded.medicalFacilityLevel,2);
  assert.equal(upgraded.economy.transactions.filter(t=>t.category==='facility_upgrade').reduce((n,t)=>n+t.amount,0),1350000);
  assert.equal(upgraded.economy.transactions.filter(t=>t.category==='facility_maintenance').length,0);
  assert.equal(getWeekForecast(upgraded).facilityMaintenance,5000);
  assert.equal(getWeekForecast(upgraded).cashAfterSettlement,baseline.cashAfterSettlement-1350000-5000);
  const fixture=getSeasonFixtures(club,upgraded.leagueMembership)[0];
  actions.recordMatchResult(fixture,2,1);
  const played=loadGameState()!;
  const forecast=getWeekForecast(played);
  playRequiredCupMatch(actions,played);
  assert.notEqual(actions.handleNextWeek('1-1'),null);
  const settled=loadGameState()!;
  assert.equal(settled.budget,forecast.cashAfterSettlement);
  assert.equal(settled.economy.transactions.find(t=>t.category==='facility_maintenance')?.amount,5000);
}));

it('charges the facility fee even with negative cash, and not at all at base level',()=>withStorage(()=>{
  for(const level of [1,5]){
    const base=buyXI(createNewClubGameState(club));
    const fixture=getSeasonFixtures(club,base.leagueMembership).find(f=>!f.isHome)!;
    const initial=loadGameState({...base,week:fixture.week,budget:-100000,trainingFacilityLevel:level,medicalFacilityLevel:level})!;
    const actions=capture(initial);
    actions.recordMatchResult(fixture,0,2);
    const played=loadGameState()!;
    const forecast=getWeekForecast(played);
    playRequiredCupMatch(actions,played);
    assert.equal(actions.handleNextWeek(`1-${fixture.week}`),0);
    const settled=loadGameState()!;
    assert.equal(settled.budget,forecast.cashAfterSettlement);
    assert.ok(settled.budget<0);
    const fees=settled.economy.transactions.filter(t=>t.category==='facility_maintenance');
    assert.equal(fees.length,level===1?0:1);
    assert.equal(fees[0]?.amount,level===1?undefined:20000);
  }
}));

it('shows current and next maintenance costs in Club, forecast breakdown in Economy and actual combined fee in the post-match view',()=>withStorage(()=>{
  const initial=loadGameState({...buyXI(createNewClubGameState(club)),trainingFacilityLevel:3,medicalFacilityLevel:4})!;
  const render=(component:typeof ClubView,state:GameState)=>renderToStaticMarkup(createElement(GameProvider,{initialState:state,children:createElement(component)}));
  const clubHtml=render(ClubView,initial);
  assert.match(clubHtml,/Vedligeholdelse pr. uge: <strong>6[.]000 kr<\/strong>/);
  assert.match(clubHtml,/Ny vedligeholdelse pr. uge: <strong>9[.]000 kr<\/strong> \(\+3[.]000 kr\)/);
  assert.match(clubHtml,/Ny vedligeholdelse pr. uge: <strong>8[.]000 kr<\/strong> \(\+2[.]000 kr\)/);
  const econ=render(EconomyView,initial);
  assert.match(econ,/Vedligeholdelse · træningsanlæg<\/dt><dd[^>]*>-6[.]000 kr/);
  assert.match(econ,/Vedligeholdelse · medicinsk anlæg<\/dt><dd[^>]*>-6[.]000 kr/);
  const fixture=getSeasonFixtures(club,initial.leagueMembership)[0];
  const actions=capture(initial);actions.recordMatchResult(fixture,1,0);
  const played=loadGameState()!;
  assert.match(render(MatchView,played),/Vedligeholdelse af sportsfaciliteter<\/dt><dd[^>]*>12[.]000 kr/);
}));

it('includes maintenance in the exact bankruptcy threshold forecast and settlement',()=>withStorage(()=>{
  const base=buyXI(createNewClubGameState(club));
  const fixture=getSeasonFixtures(club,base.leagueMembership).find(f=>!f.isHome)!;
  const initial=loadGameState({...base,week:fixture.week,budget:10000000,trainingFacilityLevel:5,medicalFacilityLevel:5,coachLevel:5,
    academy:{...base.academy,level:5}})!;
  const actions=capture(initial);
  actions.recordMatchResult(fixture,0,3);
  const played=loadGameState()!;
  playRequiredCupMatch(actions,played);
  const ready=loadGameState()!;
  const forecast=getWeekForecast(ready);
  assert.ok(forecast.net<0);
  const assets=forecast.squadValue+ready.economy.stadiumBookValue;
  const closingCash=-assets;
  // Independently solve the opening balance including the new weekly overdraft interest.
  const rate=0.20/22;
  const candidate=Math.round((closingCash-forecast.net)/(1+rate));
  const options=Array.from({length:7},(_,i)=>candidate+i-3);
  const opening=options.find(c=>c+forecast.net-Math.round(Math.max(0,-c)*rate)===closingCash);
  assert.notEqual(opening,undefined,'fixture must hit exact one-krone bankruptcy boundary');
  const near=loadGameState({...ready,budget:opening!})!;
  assert.equal(near.economy.isBankrupt,false);
  const projected=getWeekForecast(near);
  assert.equal(projected.cashAfterSettlement,closingCash);
  assert.equal(projected.projectedSolvency.isBankrupt,true);
  assert.equal(getWeekForecast(near,{trainingFacilityLevel:1,medicalFacilityLevel:1}).projectedSolvency.isBankrupt,false);
  const finalActions=capture(near);
  assert.equal(finalActions.handleNextWeek(`1-${fixture.week}`),0);
  const closed=loadGameState()!;
  assert.equal(closed.budget,closingCash);
  assert.equal(closed.economy.isBankrupt,true);
  assert.equal(closed.economy.transactions.filter(t=>t.category==='facility_maintenance').length,1);
  assert.equal(finalActions.handleNextWeek(),null);
}));
