import { createKeyedTestStorage } from './keyedTestStorage';
import { playRequiredCupMatch } from './cupTestHelper';
import assert from 'node:assert/strict';
import {describe,it} from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import App from '../App';
import ClubView from '../components/ClubView';
import EconomyView from '../components/EconomyView';
import TransferMarketView from '../components/TransferMarketView';
import {canChangeAcademy,createNewClubGameState,GameProvider,getStartingBudget,loadGameState,sellOwnedPlayer,updateOwnedPlayer,useGame,type GameState} from '../context/GameContext';
import {getSeasonFixtures,LEAGUES} from './leagues';
import {calculateASI,getTeamSquadRecord} from './players';
import {AcademyState,createAcademyState,createGeneratedYouth,getAcademySaleWeeksRemaining,normalizeAcademyState,retireAndRenewPlayers,settleAcademyWeek} from '../lib/academy';
import {ACADEMY_LEVELS,ACADEMY_RULES,ACADEMY_CYCLE_WEEKS,getAcademyWeeklyCost,getCareerWeekIndex,normalizeAcademyLevel,type AcademyLevel} from '../lib/academyRules';
import {calculateSquadValue,estimateWeeklySalary} from '../lib/economy';
import {getWeekForecast} from '../lib/economyPreview';
import {agePlayerAtSeasonEnd} from '../lib/playerDevelopment';
import { MAX_SQUAD_SIZE } from '../types/squads';

const club=LEAGUES[3].teams[0];
const source=Object.values(getTeamSquadRecord(club));
const runCycle=(level:AcademyLevel,initial=createAcademyState(),start=0)=>{
  let state={...initial,level};
  for(let week=1;week<=ACADEMY_CYCLE_WEEKS;week++)state=settleAcademyWeek(state,club.id,start+week,week===22,false,{},{});
  return state;
};
const base=()=>{
  const baseline=createNewClubGameState(club);
  const players=Object.fromEntries(source.map((p,i)=>[p.id,{...p,age:i===0?39:19,salary:1000}]));
  const market=source[0];
  const oldMarket=createGeneratedYouth('old-market',market.primaryRole,39,50);
  return loadGameState({...baseline,budget:1000000000,squad:{clubId:club.id,players},startingLineup:Object.keys(players).slice(0,11),transferMarket:{[oldMarket.id]:oldMarket}})!;
};
const render=(View:typeof ClubView,state:GameState)=>renderToStaticMarkup(createElement(GameProvider,{initialState:state,children:createElement(View)}));

describe('academy rules, deterministic intake and progress',()=>{
  it('creates exactly the approved number, ASI range and ages after 22 paid weeks at all five levels',()=>{
    for(const level of ACADEMY_LEVELS){
      const rule=ACADEMY_RULES[level];
      assert.equal(getAcademyWeeklyCost(level),rule.cost);
      const a=runCycle(level);
      assert.equal(a.candidates.length,rule.talents);
      assert.equal(a.paidWeeks,0);
      assert.equal(a.levelSum,0);
      assert.equal(new Set(a.candidates.map(c=>c.player.id)).size,rule.talents);
      assert.deepEqual(runCycle(level),a);
      for(const {player,intakeWeek} of a.candidates){
        assert.ok(player.age>=16&&player.age<=18);
        assert.ok(player.asi>=rule.minAsi&&player.asi<=rule.maxAsi);
        assert.equal(calculateASI(player.skills),player.asi);
        assert.equal(player.salary,estimateWeeklySalary(player));
        assert.ok(player.value>0&&player.salary>0&&player.id.startsWith('academy-'));
        assert.equal(intakeWeek,22);
      }
    }
    for(const value of [-1,6,'5',Infinity,NaN,null])assert.equal(normalizeAcademyLevel(value),0);
  });
  it('requires 22 actually paid weeks and uses the floor of funded average, not the last chosen level',()=>{
    let a:AcademyState={...createAcademyState(),level:1};
    for(let i=1;i<=21;i++)a=settleAcademyWeek(a,club.id,i,false,false,{},{});
    assert.equal(a.paidWeeks,21);
    assert.equal(a.candidates.length,0);
    a={...a,level:0};
    for(let i=22;i<=30;i++)a=settleAcademyWeek(a,club.id,i,i===22,false,{},{});
    assert.equal(a.paidWeeks,21);
    assert.equal(a.levelSum,21);
    a={...a,level:5};
    a=settleAcademyWeek(a,club.id,31,false,false,{},{});
    assert.equal(a.candidates.length,1);
    assert.ok(a.candidates[0].player.asi>=40&&a.candidates[0].player.asi<=45);
    assert.equal(a.lastIntakeWeek,31);
    assert.equal(a.paidWeeks,0);
    const original=a.candidates[0].player;
    a={...a,level:0};
    for(let i=32;i<=52;i++)a=settleAcademyWeek(a,club.id,i,i===44,false,{},{});
    assert.equal(a.candidates.length,1);
    assert.equal(a.candidates[0].player.age,original.age+1);
    a=settleAcademyWeek(a,club.id,53,false,false,{},{});
    assert.equal(a.candidates.length,0);
    assert.equal(a.paidWeeks,0);
  });
  it('normalizes saves without granting duplicate players or progress, and does not create talents at career expiry',()=>{
    const a=runCycle(5);
    assert.deepEqual(normalizeAcademyState(undefined,{},{},0),createAcademyState());
    const normalized=normalizeAcademyState({...a,candidates:[...a.candidates,a.candidates[0]],saleLocks:{unowned:50}},
      {[a.candidates[0].player.id]:a.candidates[0].player},{},22);
    assert.equal(normalized.candidates.length,2);
    assert.equal(Object.keys(normalized.saleLocks).length,0);
    assert.equal(normalizeAcademyState({...a,paidWeeks:21,levelSum:1000},{},{},22).paidWeeks,0);
    const final=settleAcademyWeek({...createAcademyState(),level:5,paidWeeks:21,levelSum:105},club.id,440,true,true,{},{});
    assert.equal(final.candidates.length,0);
    assert.equal(final.paidWeeks,0);
    assert.equal(final.lastIntakeWeek,null);
  });
});
describe('retirement and market generation',()=>{
  it('retires all players at 40, replenishes the market only, and avoids duplicate identities',()=>{
    const owned={old:createGeneratedYouth('old','striker',40,56),young:createGeneratedYouth('young','goalkeeper',39,65)};
    const market={oldM:createGeneratedYouth('oldM','full-back',45,47),youngM:createGeneratedYouth('youngM','winger',20,49)};
    const next=retireAndRenewPlayers(owned,market,club.id,1,false);
    assert.deepEqual(Object.keys(next.players),['young']);
    assert.equal(next.market.oldM,undefined);
    assert.equal(next.market.youngM,market.youngM);
    assert.equal(next.summary.retiredPlayers.length,1);
    assert.equal(next.summary.marketReplacements,2);
    const newPlayers=Object.values(next.market).filter(p=>p.id.startsWith('market-youth-'));
    assert.equal(newPlayers.length,2);
    assert.deepEqual(newPlayers.map(p=>p.primaryRole).sort(),['full-back','striker']);
    for(const p of newPlayers){
      assert.ok(p.age>=16&&p.age<=20);
      assert.ok(p.asi>=43&&p.asi<=62);
    }
    const terminal=retireAndRenewPlayers(owned,market,club.id,20,true);
    assert.equal(terminal.summary.marketReplacements,0);
    assert.deepEqual(Object.keys(terminal.market),['youngM']);
    assert.deepEqual(retireAndRenewPlayers(owned,market,club.id,1,false),next);
  });
  it('keeps a full player market renewed, unique and viable for 20 season rollovers',()=>{
    const initial=loadGameState(createNewClubGameState(club))!;
    const size=Object.keys(initial.transferMarket).length;
    assert.equal(size,401);
    let market=initial.transferMarket;
    let generated=0;
    for(let season=1;season<=20;season++){
      const aged=Object.fromEntries(Object.entries(market).map(([id,player])=>[id,agePlayerAtSeasonEnd(player)]));
      const next=retireAndRenewPlayers({},aged,club.id,season,false);
      generated+=next.summary.marketReplacements;
      market=next.market;
      assert.equal(Object.keys(market).length,size);
      assert.ok(Object.values(market).every(p=>p.age<40&&p.asi>=1&&p.asi<=100));
      assert.equal(new Set(Object.values(market).map(p=>p.id)).size,size);
      assert.deepEqual(new Set(Object.values(market).map(p=>p.position)),new Set(['GK','DF','MF','FW']));
    }
    assert.ok(generated>0);
  });
});
describe('academy budget, signing and long-term integration',()=>{
  it('uses the approved division budgets, and forecasts exact academy expense separately from wages',()=>{
    const budgets=[15000000,12000000,10500000,9500000];
    for(const [index,league] of LEAGUES.entries()){
      assert.equal(getStartingBudget(league.name),budgets[index]);
      const state=loadGameState(createNewClubGameState(league.teams[0]))!;
      const baseline=getWeekForecast(state);
      for(const level of ACADEMY_LEVELS){
        const future=getWeekForecast(state,{academyLevel:level});
        assert.equal(future.academyCost,ACADEMY_RULES[level].cost);
        assert.equal(future.net,baseline.net-ACADEMY_RULES[level].cost);
        assert.equal(future.totalWageBill,baseline.totalWageBill);
      }
    }
  });
  it('settles 22 paid academy weeks, retires at age 40, signs once and enforces 22 settled sale-lock weeks',()=>{
    const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');let saved:string|null=null;
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:createKeyedTestStorage(() => saved, value => { saved = value; })});
    const capture=(initialState:GameState)=>{
      let actions!: ReturnType<typeof useGame>;
      const Capture=()=>{actions=useGame();return null;};
      renderToStaticMarkup(createElement(GameProvider,{initialState,children:createElement(Capture)}));
      return actions;
    };
    try{
      const state=base(),oldId=source[0].id;
      let actions=capture(state);
      assert.equal(canChangeAcademy(state),true);
      assert.equal(actions.setAcademyLevel(5),null);
      assert.equal(loadGameState()!.budget,state.budget);
      assert.notEqual(actions.setAcademyLevel(6 as AcademyLevel),null);
      for(const fixture of getSeasonFixtures(state.selectedClub,state.leagueMembership)){
        actions.recordMatchResult(fixture,4,0);
        playRequiredCupMatch(actions);
        const pending=loadGameState()!;
        assert.equal(canChangeAcademy(pending),false);
        if(fixture.week===1)assert.notEqual(actions.setAcademyLevel(0),null);
        const forecast=getWeekForecast(pending);
        assert.equal(forecast.academyCost,50000);
        assert.notEqual(actions.handleNextWeek(`1-${fixture.week}`),null);
        assert.equal(actions.handleNextWeek(`1-${fixture.week}`),null);
        const after=loadGameState()!;
        assert.equal(after.budget,forecast.cashAfterSettlement);
        assert.equal(after.academy.candidates.length,fixture.week===22?3:0);
      }
      let current=loadGameState()!;
      assert.equal(current.season,2);
      assert.equal(current.academy.lastIntakeWeek,22);
      assert.equal(current.squad.players[oldId],undefined);
      assert.equal(current.transferMarket['old-market'],undefined);
      assert.equal(current.startingLineup.includes(oldId),false);
      assert.equal(current.academy.lastRetirement?.retiredPlayers[0].id,oldId);
      assert.equal(current.academy.lastRetirement?.marketReplacements,2);
      assert.equal(current.economy.transactions.filter(t=>t.category==='academy').length,22);
      assert.equal(current.economy.transactions.filter(t=>t.category==='academy').reduce((n,t)=>n+t.amount,0),1100000);
      assert.match(render(ClubView,current),/Talenter klar til seniortruppen/);
      assert.match(render(EconomyView,current),/Ungdomsakademi/);
      assert.match(render(App,current),/Nye akademitalenter/);
      const player=current.academy.candidates[0].player;
      const second=current.academy.candidates[1].player;
      const costBefore=current.budget,assetsBefore=calculateSquadValue(current.squad.players);
      actions=capture(current);
      assert.equal(actions.signAcademyPlayer(player.id),null);
      assert.notEqual(actions.signAcademyPlayer(player.id),null);
      assert.equal(actions.releaseAcademyPlayer(second.id),null);
      current=loadGameState()!;
      assert.equal(current.budget,costBefore);
      assert.equal(calculateSquadValue(current.squad.players),assetsBefore+player.value);
      assert.equal(current.academy.candidates.length,1);
      assert.equal(current.academy.saleLocks[player.id],44);
      assert.equal(getAcademySaleWeeksRemaining(current.academy,player.id,current.season,current.week),22);
      assert.equal(actions.sellPlayer(player.id),false);
      assert.equal(sellOwnedPlayer(current,player.id),current);
      assert.equal(updateOwnedPlayer(current,player.id,{isForSale:true}),current);
      assert.match(render(TransferMarketView,current),/salgsbinding: 22 uger/);
      assert.equal(getWeekForecast(current).wageBill-getWeekForecast(state).wageBill,player.salary-1000);
      // A full squad refuses a second signing rather than deleting the talent.
      const padded={...current.squad.players};
      while(Object.keys(padded).length<MAX_SQUAD_SIZE){const id=`test-fill-${Object.keys(padded).length}`;padded[id]={...source[1],id};}
      const full=loadGameState({...current,squad:{clubId:club.id,players:padded}})!;
      const fullActions=capture(full);
      assert.notEqual(fullActions.signAcademyPlayer(current.academy.candidates[0].player.id),null);
      actions=capture(current);
      assert.equal(actions.setAcademyLevel(0),null);
      for(const fixture of getSeasonFixtures(current.selectedClub,current.leagueMembership)){
        actions.recordMatchResult(fixture,4,0);
        playRequiredCupMatch(actions);
        assert.notEqual(actions.handleNextWeek(`2-${fixture.week}`),null);
        const after=loadGameState()!;
        if(fixture.week<22){
          assert.equal(actions.sellPlayer(player.id),false);
          assert.equal(getAcademySaleWeeksRemaining(after.academy,player.id,after.season,after.week),22-fixture.week);
        }
      }
      current=loadGameState()!;
      assert.equal(current.season,3);
      assert.equal(getCareerWeekIndex(current.season,current.week),44);
      assert.equal(current.academy.candidates.length,0);
      assert.equal(getAcademySaleWeeksRemaining(current.academy,player.id,current.season,current.week),0);
      const beforeSale=current.budget,salePrice=current.squad.players[player.id].value;
      assert.equal(actions.sellPlayer(player.id),true);
      assert.equal(loadGameState()!.budget,beforeSale+salePrice);
      assert.equal(loadGameState()!.transferMarket[player.id].id,player.id);
      assert.equal(actions.sellPlayer(player.id),false);
      const ended=loadGameState({...current,season:20,week:22,economy:{...current.economy,lastProcessedWeekKey:'20-22'}})!;
      assert.notEqual(capture(ended).setAcademyLevel(5),null);
      const bankrupt=loadGameState({...current,economy:{...current.economy,isBankrupt:true}})!;
      assert.notEqual(capture(bankrupt).setAcademyLevel(5),null);
    }finally{
      if(previous)Object.defineProperty(globalThis,'localStorage',previous);else Reflect.deleteProperty(globalThis,'localStorage');
    }
  });
});
