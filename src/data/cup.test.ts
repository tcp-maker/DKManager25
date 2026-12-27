import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildCupRoundRecords, createCupSeason, CUP_ROUND_WEEKS, getCupChampion, getCupRoundFixtures, normalizeCupSeasons } from './cup';
import { getSeasonFixtures, createInitialLeagueMembership, LEAGUES } from './leagues';
import { canChangeTactics, choosePenaltyZone, createNewClubGameState, finishRoundMatch, GameProvider, getCurrentCupRecord, getUpcomingCupFixture, getPendingPenaltyKicks, loadGameState, MATCH_DURATION_MS, startRoundMatch, useGame, type GameState } from '../context/GameContext';
import { getTeamSquadRecord } from './players';
import MatchView from '../components/MatchView';
import { getShootoutScore, type PenaltyZone } from '../lib/penalties';
import { getWeekForecast, getStadiumUpgradePreview } from '../lib/economyPreview';
import { getCupPrize, isCompletedCupHomeMatch, CUP_WIN_PRIZES, CUP_FINALIST_PRIZE } from '../lib/cupEconomy';
import { calculateAttendanceEstimate } from '../lib/economy';
import EconomyView from '../components/EconomyView';

const club=LEAGUES[3].teams[0];
const reload=(state:GameState)=>loadGameState(JSON.parse(JSON.stringify(state)))!;
const validLineup = (players: ReturnType<typeof getTeamSquadRecord>) => {
  const ids = Object.keys(players);
  const anchors = (['GK', 'DF', 'MF', 'FW'] as const).map(position => ids.find(id => players[id].position === position)!);
  assert.ok(anchors.every(Boolean), 'Cup fixture requires all four tactical lines');
  return [...new Set([...anchors, ...ids])].slice(0, 11);
};
const state=()=> {
  const players=getTeamSquadRecord(club);
  return loadGameState({...createNewClubGameState(club),budget:1000000000,squad:{clubId:club.id,players},startingLineup:validLineup(players)})!;
};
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
it('draws 48 unique clubs, gives 16 first round byes, eliminates 47 teams and archives the champion',()=>{
  let cup=createCupSeason(1,createInitialLeagueMembership());
  assert.equal(cup.teamIds.length,48);assert.equal(cup.seededTeamIds.length,16);
  const losers=new Set<string>();
  for(const [round,week] of CUP_ROUND_WEEKS.entries()){
    const fixtures=getCupRoundFixtures(cup,round);
    assert.equal(fixtures.length,[16,16,8,4,2,1][round]);
    const participants=fixtures.flatMap(f=>[f.homeTeamId,f.awayTeamId]);
    assert.equal(new Set(participants).size,participants.length);
    assert.ok(participants.every(id=>!losers.has(id)));
    if(round===0)assert.ok(participants.every(id=>!cup.seededTeamIds.includes(id)));
    if(round===1)assert.ok(cup.seededTeamIds.every(id=>participants.includes(id)));
    const records=buildCupRoundRecords(cup,week,'no-managed-team');
    assert.deepEqual(records,buildCupRoundRecords(cup,week,'no-managed-team'));
    assert.equal(records.length,fixtures.length);
    for(const result of records){
      const tied=result.homeGoals===result.awayGoals;
      assert.equal(!!result.penalties,tied);
      if(tied)assert.notEqual(result.penalties!.home,result.penalties!.away);
      losers.add(result.winnerId===result.homeTeamId?result.awayTeamId:result.homeTeamId);
    }
    cup={...cup,matches:[...cup.matches,...records]};
    assert.deepEqual(buildCupRoundRecords(cup,week,'no-managed-team'),[]);
    assert.deepEqual(JSON.parse(JSON.stringify(normalizeCupSeasons([cup],1,week,'no-managed-team'))),JSON.parse(JSON.stringify([cup])));
  }
  assert.equal(cup.matches.length,47);assert.equal(losers.size,47);
  assert.ok(!losers.has(getCupChampion(cup)!));
});
it('does not let a manager play the cup before league kickoff or advance before the cup result',()=>withStorage(()=>{
  const initial=state(),actions=capture(initial);
  for(const fixture of getSeasonFixtures(club).slice(0,2)){actions.recordMatchResult(fixture,3,0);assert.notEqual(actions.handleNextWeek(),null);}
  const before=loadGameState()!,cup=getUpcomingCupFixture(before)!;
  assert.ok(cup);assert.equal(startRoundMatch(before,cup.id,1000),before);
  actions.recordMatchResult(getSeasonFixtures(club)[2],3,0);
  const leagueDone=loadGameState()!;
  assert.ok(canChangeTactics(leagueDone));
  assert.equal(actions.handleNextWeek(),null);
  const forecast=getWeekForecast(leagueDone);
  const html=renderToStaticMarkup(createElement(GameProvider,{initialState:leagueDone,children:createElement(MatchView)}));
  assert.match(html,/Start pokalkamp/);
  assert.match(html,/Spil pokalkampen først/);
  actions.recordMatchResult(cup,3,0);
  const done=loadGameState()!;
  assert.equal(getCurrentCupRecord(done)?.winnerId,club.id);
  assert.equal(done.leagueMatches.length,leagueDone.leagueMatches.length);
  assert.deepEqual(done.economy,leagueDone.economy);
  assert.deepEqual(done.squad,leagueDone.squad);
  assert.equal(done.fanCount,leagueDone.fanCount);
  assert.equal(done.budget,leagueDone.budget);
  assert.equal(canChangeTactics(done),false);
  assert.notEqual(actions.handleNextWeek('1-3'),null);
  assert.equal(actions.handleNextWeek('1-3'),null);
  const completedForecast=getWeekForecast(done);
  assert.equal(completedForecast.cupPrizeIncome,50000);
  assert.equal(completedForecast.cupTicketRevenue,cup.isHome?Math.min(done.fanCount,done.stadiumCapacity)*150:0);
  const expectedOperations=cup.isHome?Math.max(0,Math.min(done.fanCount,done.stadiumCapacity)-500)*120:0;
  assert.equal(forecast.cupOperationsCost,0);
  assert.equal(completedForecast.cupOperationsCost,expectedOperations);
  assert.equal(completedForecast.cashAfterSettlement,forecast.cashAfterSettlement+completedForecast.cupPrizeIncome+completedForecast.cupTicketRevenue-expectedOperations);
  assert.equal(loadGameState()!.budget,completedForecast.cashAfterSettlement);
}));
it('starts actual cup playback, resumes interactive penalties on a draw and commits only the chosen winner',()=>withStorage(()=>{
  const actions=capture(state());
  for(const fixture of getSeasonFixtures(club).slice(0,2)){actions.recordMatchResult(fixture,3,0);actions.handleNextWeek();}
  actions.recordMatchResult(getSeasonFixtures(club)[2],3,0);
  const leagueDone=loadGameState()!,fixture=getUpcomingCupFixture(leagueDone)!;
  // Search for a naturally simulated draw: do not fake full-time events or bypass the actual kickoff.
  let live:GameState|undefined;
  for(let n=0;n<200;n++){
    const candidate=startRoundMatch(leagueDone,fixture.id,1000+n);
    const record=candidate.pendingMatch?.records.find(match=>match.isUserMatch);
    if(record?.homeGoals===record?.awayGoals&&record){live=candidate;break;}
  }
  assert.ok(live?.pendingMatch);
  const pending=live.pendingMatch!;
  assert.equal(pending.competition,'cup');
  const unresolved=pending.records.find(record=>record.isUserMatch)!;
  assert.equal('winnerId' in unresolved&&unresolved.winnerId,'');
  assert.equal('penalties' in unresolved,false);
  assert.equal(getCurrentCupRecord(reload(live)),undefined);
  const opened=finishRoundMatch(live,pending,pending.startedAt+MATCH_DURATION_MS);
  assert.deepEqual(opened.pendingMatch?.shootout,[]);
  assert.equal(getCurrentCupRecord(opened),undefined);
  assert.equal(getWeekForecast(opened).cupPrizeIncome,0);
  assert.equal(getWeekForecast(opened).cupTicketRevenue,0);
  assert.equal(getWeekForecast(opened).cupOperationsCost,0);
  assert.equal(finishRoundMatch(opened,opened.pendingMatch!,Date.now()),opened);
  let progress=reload(opened),kicks=0;
  assert.deepEqual(progress.pendingMatch!.shootout,[]);
  const html=renderToStaticMarkup(createElement(GameProvider,{initialState:progress,children:createElement(MatchView)}));
  assert.match(html,/Del 1 · Pokalkamp afsluttet/);
  assert.match(html,/Del 2 · Straffesparkskonkurrence/);
  assert.equal(choosePenaltyZone(progress,5,0,'wrong-fixture'),progress);
  while(progress.pendingMatch&&kicks<100){
    const previous=progress;
    const zone=(kicks%5+1) as PenaltyZone;
    const expected=[...previous.pendingMatch!.shootout!,zone];
    const expectedScore=getShootoutScore(getPendingPenaltyKicks({...previous.pendingMatch!,shootout:expected}));
    progress=choosePenaltyZone(previous,zone,kicks,fixture.id);
    kicks++;
    assert.notEqual(progress,previous);
    if(progress.pendingMatch){
      assert.equal(choosePenaltyZone(progress,zone,kicks-1,fixture.id),progress);
      assert.equal(expectedScore.done,false);
      progress=reload(progress);
      assert.deepEqual(progress.pendingMatch?.shootout,expected);
    }else{
      assert.ok(expectedScore.done);
      assert.equal(getCurrentCupRecord(progress)?.winnerId,expectedScore.user>expectedScore.opponent?club.id:fixture.opponentId);
      assert.deepEqual(getCurrentCupRecord(progress)?.penalties,fixture.isHome?{home:expectedScore.user,away:expectedScore.opponent}:{home:expectedScore.opponent,away:expectedScore.user});
    }
  }
  assert.equal(progress.pendingMatch,null);
  assert.equal(progress.cupSeasons[0].matches.length,16);
  assert.equal(getCurrentCupRecord(progress)?.penaltyReport?.choices.length,kicks);
  assert.deepEqual(progress.economy,leagueDone.economy);
  assert.deepEqual(progress.leagueMatches,leagueDone.leagueMatches);
  assert.deepEqual(getCurrentCupRecord(reload(progress)),getCurrentCupRecord(progress));
  const finishedForecast=getWeekForecast(progress);
  assert.equal(finishedForecast.cupPrizeIncome,getCurrentCupRecord(progress)?.winnerId===club.id?50000:0);
  assert.equal(finishedForecast.cupTicketRevenue,fixture.isHome?Math.min(progress.fanCount,progress.stadiumCapacity)*150:0);
  assert.equal(finishedForecast.cupOperationsCost,fixture.isHome?Math.max(0,Math.min(progress.fanCount,progress.stadiumCapacity)-500)*120:0);
  const settle=capture(reload(progress));
  assert.notEqual(settle.handleNextWeek('1-3'),null);
  assert.equal(loadGameState()!.budget,finishedForecast.cashAfterSettlement);
  assert.equal(settle.handleNextWeek('1-3'),null);
}));
it('continues a cup automatically after elimination, and defers legacy midseason saves',()=>withStorage(()=>{
  const actions=capture(state());
  for(const fixture of getSeasonFixtures(club)){
    actions.recordMatchResult(fixture,4,0);
    const current=loadGameState()!,cup=getUpcomingCupFixture(current);
    if(cup){assert.equal(fixture.week,3);actions.recordMatchResult(cup,0,3);}
    assert.notEqual(actions.handleNextWeek(),null);
  }
  const done=loadGameState()!;
  assert.equal(done.cupSeasons[0].matches.length,47);
  assert.equal(done.cupSeasons[0].matches.filter(m=>m.isUserMatch).length,1);
  assert.equal(done.cupSeasons[1].season,2);
  assert.deepEqual(done.cupSeasons[1].seededTeamIds.slice(0,12).sort(),[...done.leagueMembership.Superliga].sort());
  const {cupSeasons:_,...legacy}=state();
  assert.equal(loadGameState({...legacy,week:5})!.cupSeasons.length,0);
  assert.equal(loadGameState(legacy)!.cupSeasons.length,1);
}));

it('allocates exactly 6.4m in the 47-game prize pool, only for actual victories and the final loser',()=>{
  let cup=createCupSeason(1,createInitialLeagueMembership());
  let pool=0;
  assert.deepEqual([...CUP_WIN_PRIZES],[50000,100000,150000,250000,400000,750000]);
  assert.equal(CUP_FINALIST_PRIZE,250000);
  for(const week of CUP_ROUND_WEEKS){
    const records=buildCupRoundRecords(cup,week,'no-managed-team');
    for(const record of records){
      const actual={...record,isUserMatch:true};
      const loser=record.homeTeamId===record.winnerId?record.awayTeamId:record.homeTeamId;
      pool+=getCupPrize(actual,record.winnerId)+getCupPrize(actual,loser);
      assert.equal(getCupPrize(actual,loser),record.round===5?250000:0);
      assert.equal(getCupPrize(record,record.winnerId),0);
      assert.equal(getCupPrize(actual,'not-a-team'),0);
      assert.equal(getCupPrize({...actual,winnerId:''},record.winnerId),0);
      assert.equal(isCompletedCupHomeMatch({...actual,winnerId:''},record.homeTeamId),false);
    }
    cup={...cup,matches:[...cup.matches,...records]};
  }
  assert.equal(pool,6400000);
  assert.equal(getCupPrize(undefined,club.id),0);
});

it('posts actual cup income and operations once on weekly settlement, including seeded byes, champion, runner-up, and home/away losses',()=>withStorage(()=>{
  const draw=createCupSeason(1,createInitialLeagueMembership());
  const first=getCupRoundFixtures(draw,0)[0];
  const scenarios=[
    {clubId:club.id,loseRound:-1,expected:1700000},
    {clubId:LEAGUES[0].teams[0].id,loseRound:-1,expected:1650000},
    {clubId:club.id,loseRound:5,expected:1200000},
    {clubId:LEAGUES[0].teams[0].id,loseRound:5,expected:1150000},
    {clubId:first.homeTeamId,loseRound:0,expected:0},
    {clubId:first.awayTeamId,loseRound:0,expected:0},
  ];
  for(const scenario of scenarios){
    const team=LEAGUES.flatMap(l=>l.teams).find(t=>t.id===scenario.clubId)!;
    const players=getTeamSquadRecord(team);
    const initial=loadGameState({...createNewClubGameState(team),budget:1000000000,squad:{clubId:team.id,players},startingLineup:validLineup(players)})!;
    const actions=capture(initial);
    let totalPrize=0,totalGate=0,totalOperations=0,homeCupCount=0,prizeCount=0;
    for(const fixture of getSeasonFixtures(team,initial.leagueMembership)){
      actions.recordMatchResult(fixture,3,0);
      const played=loadGameState()!,cupFixture=getUpcomingCupFixture(played),before=getWeekForecast(played);
      assert.equal(before.cupPrizeIncome,0);assert.equal(before.cupTicketRevenue,0);
      assert.equal(before.cupOperationsCost,0);
      if(cupFixture){
        assert.equal(actions.handleNextWeek(),null);
        const round=CUP_ROUND_WEEKS.findIndex(w=>w===fixture.week);
        const lost=round===scenario.loseRound;
        actions.recordMatchResult(cupFixture,lost?0:3,lost?3:0);
      }
      const done=reload(loadGameState()!),after=getWeekForecast(done);
      assert.equal(done.budget,played.budget);
      assert.equal(after.averageWeekNet,before.averageWeekNet);
      assert.equal(after.averageWeekIncome,before.averageWeekIncome);
      assert.equal(getStadiumUpgradePreview(done).netChange,getStadiumUpgradePreview(played).netChange);
      const homeAttendance=cupFixture?.isHome?Math.min(done.fanCount,done.stadiumCapacity):0;
      const expectedGate=homeAttendance*150;
      const expectedOperations=Math.max(0,homeAttendance-500)*120;
      const round=CUP_ROUND_WEEKS.findIndex(w=>w===fixture.week);
      const expectedPrize=cupFixture?(round===scenario.loseRound?(round===5?250000:0):[50000,100000,150000,250000,400000,750000][round]):0;
      assert.equal(after.cupPrizeIncome,expectedPrize);assert.equal(after.cupTicketRevenue,expectedGate);
      assert.equal(after.cupOperationsCost,expectedOperations);
      assert.equal(after.cashAfterSettlement,before.cashAfterSettlement+expectedPrize+expectedGate-expectedOperations);
      const key=`1-${fixture.week}`;
      assert.notEqual(actions.handleNextWeek(key),null);
      assert.equal(actions.handleNextWeek(key),null);
      const settled=reload(loadGameState()!);
      assert.equal(settled.budget,after.cashAfterSettlement);
      const entries=settled.economy.transactions.filter(t=>t.season===1&&t.week===fixture.week);
      assert.equal(entries.filter(t=>t.category==='cup_ticket_sales').length,Number(!!cupFixture?.isHome));
      const cupOperations=entries.filter(t=>t.category==='cup_operations');
      assert.equal(cupOperations.length,Number(!!cupFixture?.isHome));
      assert.ok(cupOperations.every(t=>t.type==='expense'));
      assert.equal(cupOperations[0]?.amount??0,expectedOperations);
      assert.equal(entries.filter(t=>t.category==='cup_prize').length,Number(expectedPrize>0));
      assert.equal(entries.find(t=>t.category==='cup_ticket_sales')?.amount??0,expectedGate);
      assert.equal(entries.find(t=>t.category==='cup_prize')?.amount??0,expectedPrize);
      for(const category of ['wages','media_income','operations','sponsor'])assert.equal(entries.filter(t=>t.category===category).length,1);
      totalPrize+=expectedPrize;totalGate+=expectedGate;totalOperations+=expectedOperations;
      homeCupCount+=Number(!!cupFixture?.isHome);prizeCount+=Number(expectedPrize>0);
    }
    const final=reload(loadGameState()!);
    assert.equal(totalPrize,scenario.expected);
    const tickets=final.economy.transactions.filter(t=>t.season===1&&t.category==='cup_ticket_sales');
    assert.equal(tickets.length,homeCupCount);assert.equal(tickets.reduce((n,t)=>n+t.amount,0),totalGate);
    const operations=final.economy.transactions.filter(t=>t.season===1&&t.category==='cup_operations');
    assert.equal(operations.length,homeCupCount);assert.equal(operations.reduce((n,t)=>n+t.amount,0),totalOperations);
    assert.ok(operations.every(t=>t.type==='expense'));
    const prizes=final.economy.transactions.filter(t=>t.season===1&&t.category==='cup_prize');
    assert.equal(prizes.length,prizeCount);assert.equal(prizes.reduce((n,t)=>n+t.amount,0),totalPrize);
    const entries=final.economy.transactions.filter(t=>t.season===1&&t.category==='ticket_sales');
    assert.equal(entries.length,11);
    assert.deepEqual(calculateAttendanceEstimate(final.economy.transactions,1,final.fanCount,final.stadiumCapacity),
      calculateAttendanceEstimate(entries,1,final.fanCount,final.stadiumCapacity));
    assert.equal(final.cupSeasons[0].matches.length,47);
  }
}));

it('never pays already settled old cup weeks on reload; shows confirmed entries in both player views',()=>withStorage(()=>{
  const actions=capture(state());
  for(const fixture of getSeasonFixtures(club).slice(0,3)){
    actions.recordMatchResult(fixture,3,0);
    if(fixture.week<3)actions.handleNextWeek();
  }
  const fixture=getUpcomingCupFixture(loadGameState()!)!;
  assert.ok(fixture);
  actions.recordMatchResult(fixture,3,0);
  const done=reload(loadGameState()!);
  const render=(component:typeof MatchView)=>renderToStaticMarkup(createElement(GameProvider,{initialState:done,children:createElement(component)}));
  assert.match(render(MatchView),/Pokalpræmie<\/dt><dd[^>]*>50[.]000 kr/);
  assert.match(render(EconomyView),/Pokalpræmie \(afsluttet kamp\)<\/dt><dd[^>]*>\+50[.]000 kr/);
  const legacy=reload({...done,economy:{...done.economy,lastProcessedWeekKey:'1-3'}});
  assert.equal(legacy.budget,done.budget);
  assert.equal(getWeekForecast(legacy).cupPrizeIncome,0);
  assert.equal(getWeekForecast(legacy).cupTicketRevenue,0);
  assert.equal(getWeekForecast(legacy).cupOperationsCost,0);
  assert.equal(capture(legacy).handleNextWeek('1-3'),null);
  assert.deepEqual(loadGameState()!.economy.transactions,legacy.economy.transactions);
}));
