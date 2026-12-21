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
import { getWeekForecast } from '../lib/economyPreview';

const club=LEAGUES[3].teams[0];
const reload=(state:GameState)=>loadGameState(JSON.parse(JSON.stringify(state)))!;
const state=()=> {
  const players=getTeamSquadRecord(club);
  return loadGameState({...createNewClubGameState(club),budget:1000000000,squad:{clubId:club.id,players},startingLineup:Object.keys(players).slice(0,11)})!;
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
  assert.equal(loadGameState()!.budget,forecast.cashAfterSettlement);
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
  assert.equal(finishRoundMatch(opened,opened.pendingMatch!,Date.now()),opened);
  let progress=reload(opened),kicks=0;
  assert.deepEqual(progress.pendingMatch!.shootout,[]);
  const html=renderToStaticMarkup(createElement(GameProvider,{initialState:progress,children:createElement(MatchView)}));
  assert.match(html,/Del 1 · Pokalkamp afsluttet/);
  assert.match(html,/Del 2 · Straffesparkskonkurrence/);
  assert.equal(choosePenaltyZone(progress,7,0,'wrong-fixture'),progress);
  while(progress.pendingMatch&&kicks<100){
    const previous=progress;
    const zone=(kicks%7+1) as PenaltyZone;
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
