/**
 * Deterministic economy stress scenarios using the real GameProvider actions,
 * match probabilities, settlement, retirement, promotion and save/reload.
 * Run: npx --yes tsx scripts/economy-stress.ts [division-index 0..3] [strategy]
 * Outcomes are illustrative scenarios, not a population-wide statistical forecast.
 */
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createNewClubGameState, GameProvider, getCurrentFixture, getMatchTacticalSetup, getUpcomingCupFixture, loadGameState, useGame, type GameState } from '../src/context/GameContext';
import { LEAGUES, simulateDetailedMatch, type ScheduledMatch } from '../src/data/leagues';
import { getRecommendedLineup } from '../src/components/MatchView';
import { calculateLoanOffer, calculateSquadValue, calculatePeriodSummary, calculateSeasonSummary, estimateWeeklySalary, STADIUM_UPGRADE_COST } from '../src/lib/economy';
import { getAccountingEntries, getArchivedTransactionCount } from '../src/lib/economyHistory';
import { getStadiumUpgradePreview, getWeekForecast } from '../src/lib/economyPreview';
import { getFacilityUpgradeCost, MEDICAL_FACILITY_COSTS, TRAINING_FACILITY_COSTS } from '../src/lib/facilities';
import { isCareerComplete, isGameOver } from '../src/lib/career';
import { seededRandom } from '../src/lib/seededRandom';
import { decodeGameSave } from '../src/platform/saveCodec';
import type { Player, PlayerPosition } from '../src/types/player';

const profiles = {
  cautious: { target:11, reserve:3000000, coach:0, academy:0, facility:1, loan:false },
  balanced: { target:13, reserve:2000000, coach:2, academy:2, facility:2, loan:false },
  aggressive: { target:18, reserve:500000, coach:5, academy:5, facility:5, loan:true },
} as const;
type Strategy=keyof typeof profiles;
const positions: readonly PlayerPosition[]=['GK','DF','MF','FW'];
const lineupTargets={GK:1,DF:4,MF:4,FW:2};
let saved='';
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  getItem:()=>saved||null,setItem:(_key:string,value:string)=>{
    // Conservative 5 MiB UTF-16 test budget, not an actual browser quota measurement.
    assert.ok(value.length*2<=5*1024*1024,'save exceeds simulated web storage budget');
    saved=value;
  },removeItem:()=>{saved='';},
}});
const read=()=>decodeGameSave(saved) as GameState;
const capture=(state:GameState)=>{
  let actions!: ReturnType<typeof useGame>;
  const Capture=()=>{actions=useGame();return null;};
  renderToStaticMarkup(createElement(GameProvider,{initialState:state,children:createElement(Capture)}));
  return actions;
};
const price=(p:Player)=>p.askingPrice??p.value;
const rank=(p:Player,strategy:Strategy)=>strategy==='cautious'
  ? (price(p)+22*estimateWeeklySalary(p))/Math.max(p.asi,1)
  : strategy==='balanced' ? (price(p)+11*estimateWeeklySalary(p))/Math.max(p.asi,1)**2 : -p.asi;

function run(division:number,strategy:Strategy){
  const club=LEAGUES[division].teams[0],profile=profiles[strategy];
  const initial=createNewClubGameState(club);
  saved=JSON.stringify(initial);
  let actions=capture(initial),state=initial;
  let weeks=0,minCash=initial.budget,maxDebt=0,negativeWeeks=0,peakBytes=Buffer.byteLength(saved),peakUtf16=saved.length*2,blocked=false;
  let loanTotal=0,interest=0,pokal=0,gate=0,operating=0,win=0,draw=0,loss=0;
  let lastSeason=0;
  const seed=seededRandom(`economic-stress-v1:${club.id}`);
  Math.random=seed;
  const sync=()=>{state=read();return state;};
  const action=(fn:()=>unknown)=>{const result=fn();sync();return result;};
  const loan=()=>{
    const available=calculateLoanOffer({cash:state.budget,debt:state.economy.debt,
      stadiumBookValue:state.economy.stadiumBookValue,squadValue:calculateSquadValue(state.squad.players)}).amount;
    if(available>0)action(()=>actions.takeLoan(available));
  };
  const buy=(candidate:Player)=>{const result=action(()=>actions.addPlayer(candidate));return result===true;};
  const fill=(target:number)=>{
    // Fill real position gaps before extra reserves. Young players limit
    // short-term retirement costs. Never credit money or modify player data.
    const available=()=>Object.values(state.transferMarket).filter(p=>p.age<35&&price(p)<=state.budget)
      .sort((a,b)=>rank(a,strategy)-rank(b,strategy)||a.id.localeCompare(b.id));
    for(const position of positions){
      while(Object.values(state.squad.players).filter(p=>p.position===position).length<lineupTargets[position]&&Object.keys(state.squad.players).length<target){
        const missing=Object.keys(state.squad.players).length<8;
        const p=available().find(p=>p.position===position&&(missing||state.budget-price(p)>=profile.reserve));
        if(!p||!buy(p))break;
      }
    }
    while(Object.keys(state.squad.players).length<target){
      const size=Object.keys(state.squad.players).length;
      const p=available().find(p=>size<8||state.budget-price(p)>=profile.reserve);
      if(!p||!buy(p))break;
    }
  };
  const play=(fixture:ScheduledMatch)=>{
    const setup=getMatchTacticalSetup(state,fixture)!;
    const score=simulateDetailedMatch(setup.homeRating,setup.awayRating,
      fixture.isHome?club.name:fixture.opponent,fixture.isHome?fixture.opponent:club.name,
      seededRandom(`economic-stress-v1:${club.id}:${state.season}:${fixture.id}`),setup.modifiers);
    const u=fixture.isHome?score.homeGoals:score.awayGoals,o=fixture.isHome?score.awayGoals:score.homeGoals;
    action(()=>actions.recordMatchResult(fixture,u,o,score.details));
    return u-o;
  };
  while(!isGameOver(state)){
    const {season,week}=state,key=`${season}-${week}`;
    if(season!==lastSeason){
      lastSeason=season;
      // Real saved-state reload at each season boundary.
      const restored=loadGameState(decodeGameSave(saved))!;
      assert.equal(restored.budget,state.budget);assert.deepEqual(restored.economy.archivedWeeks,state.economy.archivedWeeks);
      actions=capture(restored);state=restored;
      if(profile.loan&&state.economy.debt===0)loan();
      for(const candidate of [...state.academy.candidates].sort((a,b)=>b.player.asi-a.player.asi)){
        if(Object.keys(state.squad.players).length>=profile.target)break;
        action(()=>actions.signAcademyPlayer(candidate.player.id));
      }
      fill(profile.target);
      action(()=>actions.setCoachLevel(profile.coach));
      action(()=>actions.setAcademyLevel(profile.academy));
      for(const [which,costs] of [['training',TRAINING_FACILITY_COSTS],['medical',MEDICAL_FACILITY_COSTS]] as const){
        const level=which==='training'?state.trainingFacilityLevel:state.medicalFacilityLevel;
        const cost=getFacilityUpgradeCost(level,costs);
        if(level<profile.facility&&cost!==null&&state.budget-cost>=profile.reserve){
          actions=capture(state);
          action(()=>which==='training'?actions.upgradeTrainingFacility():actions.upgradeMedicalFacility());
        }
      }
      const preview=getStadiumUpgradePreview(state);
      if(state.budget-STADIUM_UPGRADE_COST>=profile.reserve&&
        (strategy==='aggressive'&&state.stadiumCapacity<5500||state.fanCount>=state.stadiumCapacity&&preview.paybackWeeks!==null&&preview.paybackWeeks<=44)){
        actions=capture(state);action(()=>actions.upgradeStadium());
      }
    }
    if(isGameOver(state))break;
    if(Object.keys(state.squad.players).length<8){
      if(profile.loan&&state.economy.lastLoanWeekKey!==key)loan();
      fill(11);
      if(Object.keys(state.squad.players).length<8){blocked=true;break;}
    }
    action(()=>actions.setStartingLineup(getRecommendedLineup(Object.values(state.squad.players))));
    const fixture=getCurrentFixture(state)!;
    assert.ok(fixture, key);
    const difference=play(fixture);
    if(difference>0)win++;else if(difference===0)draw++;else loss++;
    const cup=getUpcomingCupFixture(state);
    if(cup)play(cup);
    const forecast=getWeekForecast(state);
    const sequence=state.economy.transactionSequence, openingDebt=state.economy.debt;
    assert.notEqual(actions.handleNextWeek(key),null,`settlement ${club.name} ${strategy} ${key}`);
    sync();
    assert.equal(actions.handleNextWeek(key),null);
    assert.equal(state.budget,forecast.cashAfterSettlement,`cash ${key}`);
    const entries=getAccountingEntries(state.economy,season,week);
    const weekSummary=calculatePeriodSummary(entries,season,week);
    assert.deepEqual(state.economy.lastWeekSummary,weekSummary);
    assert.equal(state.economy.transactionSequence,state.economy.transactions.length+getArchivedTransactionCount(state.economy.archivedWeeks));
    assert.equal(state.economy.debt,openingDebt-forecast.principalRepayment);
    const posted=state.economy.transactions.filter(t=>t.season===season&&t.week===week);
    assert.equal(posted.filter(t=>t.category==='wages').length,1);
    assert.equal(posted.filter(t=>t.category==='media_income').length,1);
    assert.equal(posted.filter(t=>t.category==='operations').length,1);
    assert.ok(state.economy.transactionSequence>sequence);
    // Forecast operating income/expenses including interest, excluding principal and transfer cash.
    operating+=forecast.net+forecast.principalRepayment;
    weeks++;minCash=Math.min(minCash,state.budget);maxDebt=Math.max(maxDebt,state.economy.debt);
    if(state.budget<0)negativeWeeks++;
    peakBytes=Math.max(peakBytes,Buffer.byteLength(saved));peakUtf16=Math.max(peakUtf16,saved.length*2);
    if(week===22||isGameOver(state)){
      const account=getAccountingEntries(state.economy);
      assert.equal(initial.budget+account.reduce((sum,t)=>sum+(t.type==='income'?t.amount:-t.amount),0),state.budget,
        `lifetime reconciles ${club.name} ${strategy} ${key}`);
      assert.equal(state.economy.historyIncompleteThroughSeason,0);
      if(season%5===0||isGameOver(state))console.log(JSON.stringify({progress:true,club:club.name,strategy,season,weeks,cash:state.budget,bytes:peakBytes}));
    }
  }
  const account=getAccountingEntries(state.economy);
  const sum=(c:string)=>account.filter(t=>t.category===c).reduce((n,t)=>n+t.amount,0);
  loanTotal=sum('loan');interest=sum('interest');pokal=sum('cup_prize');gate=sum('cup_ticket_sales');
  const summary=getWeekForecast(state);
  assert.equal(initial.budget+account.reduce((n,t)=>n+(t.type==='income'?t.amount:-t.amount),0),state.budget);
  assert.equal(loanTotal-sum('loan_repayment'),state.economy.debt);
  const lastSeasonSummary=calculateSeasonSummary(account,state.season);
  return {club:club.name,division:LEAGUES[division].name,strategy,status:state.economy.isBankrupt?'bankrupt':isCareerComplete(state)?'complete':blocked?'blocked':'other',
    weeks,season:state.season,finalDivision:state.selectedClub?.league,cash:state.budget,minCash,maxDebt,negativeWeeks,
    finalDebt:state.economy.debt,equity:summary.equity,loanTotal,interest,pokal,gate,operating,win,draw,loss,
    fans:state.fanCount,stadium:state.stadiumCapacity,players:Object.keys(state.squad.players).length,
    lastSeasonNet:lastSeasonSummary.net,transactions:state.economy.transactionSequence,archivedWeeks:state.economy.archivedWeeks.length,
    peakBytes,peakUtf16};
}
const divisionArg=process.argv[2],strategyArg=process.argv[3];
const divisions=divisionArg===undefined?[0,1,2,3]:[Number(divisionArg)];
const strategies=strategyArg===undefined?Object.keys(profiles) as Strategy[]:[strategyArg as Strategy];
for(const division of divisions)for(const strategy of strategies){
  assert.ok(LEAGUES[division]&&profiles[strategy]);
  console.log(JSON.stringify({result:run(division,strategy)}));
}
