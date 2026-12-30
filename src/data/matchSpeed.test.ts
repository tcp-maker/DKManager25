import { createKeyedTestStorage } from './keyedTestStorage';
import assert from 'node:assert/strict';
import {describe,it} from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import MatchView,{getRecommendedLineup} from '../components/MatchView';
import {createNewClubGameState,finishRoundMatch,GameProvider,loadGameState,MATCH_DURATION_MS,setMatchPlaybackSpeed,startRoundMatch,useGame,type GameState} from '../context/GameContext';
import {getElapsedMatchMs,getLiveMatchTick,MATCH_SPEEDS,normalizeMatchPlayback,normalizeMatchSpeed,type MatchSpeed} from '../lib/matchClock';
import {getLivePhase,getSeasonFixtures,LEAGUES,MATCH_TIMELINE} from './leagues';
import {getTeamSquadRecord} from './players';

const club=LEAGUES[0].teams[0];
const squad=getTeamSquadRecord(club);
const initial=()=>loadGameState({...createNewClubGameState(club),budget:100000000,squad:{clubId:club.id,players:squad},startingLineup:getRecommendedLineup(Object.values(squad))})!;
const fixture=getSeasonFixtures(club)[0];
const startedAt=100000;
const render=(state:GameState)=>renderToStaticMarkup(createElement(GameProvider,{initialState:state,children:createElement(MatchView)}));
const start=(speed:MatchSpeed=1)=>startRoundMatch({...initial(),matchSpeed:speed},fixture.id,startedAt);
const reload=(state:GameState)=>loadGameState(JSON.parse(JSON.stringify(state)))!;

describe('adjustable match playback',()=>{
  it('uses ×1 for new and legacy saves and validates all choices',()=>{
    assert.equal(initial().matchSpeed,1);
    const {matchSpeed:_speed,...old}=initial();
    assert.equal(loadGameState(old)!.matchSpeed,1);
    for(const speed of MATCH_SPEEDS) assert.equal(normalizeMatchSpeed(speed),speed);
    for(const value of [0,2,4,10,NaN,Infinity,'5',null]) assert.equal(normalizeMatchSpeed(value),1);
    const state=initial();
    assert.equal(setMatchPlaybackSpeed(state,2 as MatchSpeed,startedAt),state);
  });
  it('uses exact wall-clock boundaries at all speeds and keeps first-half/halftime/second-half phases intact',()=>{
    for(const speed of MATCH_SPEEDS){
      const live=start(speed);
      const pending=live.pendingMatch!;
      assert.equal(pending.playback?.speed,speed);
      assert.equal(getLiveMatchTick(pending,startedAt),0);
      assert.equal(getLiveMatchTick(pending,startedAt+1000/speed),1);
      const phaseAt=(tick:number)=>getLivePhase(getLiveMatchTick(pending,startedAt+tick*1000/speed),MATCH_TIMELINE).phase;
      assert.equal(phaseAt(45),'FIRST_HALF');
      assert.equal(phaseAt(46),'HALFTIME');
      assert.equal(phaseAt(60),'HALFTIME');
      assert.equal(phaseAt(61),'SECOND_HALF');
      assert.equal(phaseAt(105),'FULL_TIME');
      const finishAt=startedAt+MATCH_DURATION_MS/speed;
      assert.equal(finishRoundMatch(live,pending,finishAt-1),live);
      const done=finishRoundMatch(live,pending,finishAt);
      assert.equal(done.pendingMatch,null);
      assert.equal(JSON.stringify(done.leagueMatches),JSON.stringify(pending.records));
      assert.equal(done.matchSpeed,speed);
      assert.equal(finishRoundMatch(done,pending,finishAt),done);
    }
  });
  it('preserves fractional elapsed minutes when changing speed repeatedly and reloading',()=>{
    const live=start();
    const records=live.pendingMatch!.records;
    const roundStart=startedAt;
    const firstChange=roundStart+20555;
    const fast=setMatchPlaybackSpeed(live,5,firstChange);
    assert.equal(fast.pendingMatch!.records,records);
    assert.equal(getElapsedMatchMs(fast.pendingMatch!,firstChange),20555);
    assert.equal(getLiveMatchTick(fast.pendingMatch!,firstChange),20);
    const secondChange=firstChange+4873;
    assert.equal(getElapsedMatchMs(fast.pendingMatch!,secondChange),44920);
    const slow=setMatchPlaybackSpeed(fast,.5,secondChange);
    assert.equal(getElapsedMatchMs(slow.pendingMatch!,secondChange),44920);
    assert.equal(getLiveMatchTick(slow.pendingMatch!,secondChange+160),45);
    const restored=reload(slow);
    assert.equal(JSON.stringify(restored.pendingMatch!.records),JSON.stringify(records));
    assert.equal(restored.matchSpeed,.5);
    assert.equal(getElapsedMatchMs(restored.pendingMatch!,secondChange+10000),49920);
    const thirdChange=secondChange+10001;
    const normal=setMatchPlaybackSpeed(restored,1,thirdChange);
    assert.equal(normal.pendingMatch!.playback?.elapsedMs,49920.5);
    // A previous timer's stale reference cannot complete the changed match.
    assert.equal(finishRoundMatch(normal,restored.pendingMatch!,thirdChange+100000),normal);
    const finishAt=Math.ceil(thirdChange+MATCH_DURATION_MS-49920.5);
    assert.equal(finishRoundMatch(normal,normal.pendingMatch!,finishAt-1),normal);
    const done=finishRoundMatch(normal,normal.pendingMatch!,finishAt);
    assert.equal(JSON.stringify(done.leagueMatches),JSON.stringify(records));
    assert.equal(done.pendingMatch,null);
  });
  it('does not resimulate, rewind, duplicate finances or unlock match tactics when changing speed',()=>{
    const live=start(); const saved=live.pendingMatch!.records;
    const previous=Math.random;
    Math.random=()=>{throw new Error('Playback must not call the match engine');};
    try {
      const fast=setMatchPlaybackSpeed(live,5,startedAt+15000);
      assert.equal(fast.pendingMatch!.records,saved);
      assert.equal(fast.budget,live.budget);
      assert.deepEqual(fast.economy,live.economy);
      assert.deepEqual(fast.tactics,live.tactics);
      assert.equal(setMatchPlaybackSpeed(fast,5,startedAt+16000),fast);
      const backwards=setMatchPlaybackSpeed(fast,.5,startedAt+10000);
      assert.equal(backwards.pendingMatch!.playback!.updatedAt,startedAt+15000);
      assert.equal(getElapsedMatchMs(backwards.pendingMatch!,startedAt+10000),15000);
      const finishAt=startedAt+15000+Math.ceil((MATCH_DURATION_MS-15000)/5);
      const completed=setMatchPlaybackSpeed(fast,.5,finishAt);
      assert.equal(completed.pendingMatch,null);
      assert.equal(JSON.stringify(completed.leagueMatches),JSON.stringify(saved));
      assert.equal(completed.matchSpeed,.5);
      assert.equal(finishRoundMatch(completed,fast.pendingMatch!,finishAt),completed);
    }finally{Math.random=previous;}
  });
  it('retains the old four-times playback of in-progress legacy matches and permits seamless switching',()=>{
    const live=start();
    const {playback:_clock,...oldPending}=live.pendingMatch!;
    const restored=loadGameState({...live,pendingMatch:oldPending})!;
    assert.equal(restored.pendingMatch!.playback,undefined);
    assert.equal(getLiveMatchTick(restored.pendingMatch!,startedAt+250),1);
    assert.equal(getLiveMatchTick(restored.pendingMatch!,startedAt+2500),10);
    const oldFinish=startedAt+MATCH_DURATION_MS/4;
    assert.equal(finishRoundMatch(restored,restored.pendingMatch!,oldFinish-1),restored);
    assert.equal(JSON.stringify(finishRoundMatch(restored,restored.pendingMatch!,oldFinish).leagueMatches),JSON.stringify(oldPending.records));
    const switched=setMatchPlaybackSpeed(restored,1,startedAt+2530);
    assert.equal(switched.pendingMatch!.playback!.elapsedMs,10120);
    assert.equal(getElapsedMatchMs(switched.pendingMatch!,startedAt+3530),11120);
    assert.equal(JSON.stringify(switched.pendingMatch!.records),JSON.stringify(oldPending.records));
    assert.match(render(restored),/tidligere hastighed/);
    const broken=loadGameState({...live,pendingMatch:{...live.pendingMatch,playback:{speed:99,elapsedMs:0,updatedAt:startedAt}}})!;
    assert.ok(broken.pendingMatch);
    assert.equal(broken.pendingMatch!.playback,undefined);
    assert.equal(JSON.stringify(broken.pendingMatch!.records),JSON.stringify(live.pendingMatch!.records));
    assert.equal(normalizeMatchPlayback({speed:1,elapsedMs:-5,updatedAt:startedAt},startedAt,MATCH_DURATION_MS),undefined);
    assert.equal(normalizeMatchPlayback({speed:1,elapsedMs:0,updatedAt:startedAt-1},startedAt,MATCH_DURATION_MS),undefined);
  });
  it('persists user controls before and during the match and preserves selection for the next round',()=>{
    const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');let saved:string|null=null;
    const originalNow=Date.now;let time=startedAt;Date.now=()=>time;
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:createKeyedTestStorage(() => saved, value => { saved = value; })});
    const capture=(initialState:GameState)=>{
      let actions!: ReturnType<typeof useGame>;
      const Capture=()=>{actions=useGame();return null;};
      renderToStaticMarkup(createElement(GameProvider,{initialState,children:createElement(Capture)}));
      return actions;
    };
    try{
      const state=initial(),actions=capture(state);
      const html=render(state);
      assert.match(html,/Kamphastighed/);
      assert.match(html,/aria-pressed="true" aria-label="×1 – Normal"/);
      assert.equal(actions.setMatchSpeed(5),null);
      assert.equal(loadGameState()!.matchSpeed,5);
      assert.equal(actions.startMatch(fixture.id),true);
      const opened=loadGameState()!;
      assert.equal(opened.pendingMatch!.playback!.speed,5);
      assert.match(render(opened),/aria-pressed="true" aria-label="×5 – Hurtig"/);
      time+=2000;
      assert.equal(actions.setMatchSpeed(.5),null);
      const changed=loadGameState()!;
      assert.equal(changed.pendingMatch!.playback!.elapsedMs,10000);
      assert.equal(changed.matchSpeed,.5);
      assert.equal(actions.handleNextWeek(),null);
      assert.notEqual(actions.setTactics({mentality:'defensive',style:'counter'}),null);
      time+=192000;
      assert.equal(actions.setMatchSpeed(1),null);
      const finished=loadGameState()!;
      assert.equal(finished.pendingMatch,null);
      assert.equal(finished.leagueMatches.length,6);
      assert.deepEqual(finished.leagueMatches,opened.pendingMatch!.records);
      assert.notEqual(actions.handleNextWeek('1-1'),null);
      assert.equal(actions.handleNextWeek('1-1'),null);
      const next=loadGameState()!;
      assert.equal(next.week,2);
      assert.equal(next.matchSpeed,1);
      assert.equal(actions.startMatch(getSeasonFixtures(next.selectedClub,next.leagueMembership)[1].id),true);
      assert.equal(loadGameState()!.pendingMatch!.playback!.speed,1);
      assert.notEqual(capture(loadGameState({...next,economy:{...next.economy,isBankrupt:true}})!).setMatchSpeed(5),null);
    } finally {
      Date.now=originalNow;
      if(previous)Object.defineProperty(globalThis,'localStorage',previous);else Reflect.deleteProperty(globalThis,'localStorage');
    }
  });
});
