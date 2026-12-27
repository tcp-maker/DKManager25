import { createKeyedTestStorage } from './keyedTestStorage';
import assert from 'node:assert/strict';
import { describe,it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import MatchView from '../components/MatchView';
import { canChangeTactics,createNewClubGameState,finishRoundMatch,GameProvider,getMatchTacticalSetup,getUpcomingCupFixture,loadGameState,MATCH_DURATION_MS,startRoundMatch,useGame,type GameState } from '../context/GameContext';
import { getSeasonFixtures,LEAGUES,getMatchProbabilities,simulateScore } from './leagues';
import { getTeamSquadRecord,SKILL_KEYS } from './players';
import { DEFAULT_FORMATION,FORMATION_DEFINITIONS,FORMATIONS,getFormationRatingEffect,getFormationAttackDefenseShift,getFormationSlots,getPositionFit,MAX_FORMATION_RATING_BONUS,MIN_FORMATION_RATING_BONUS,recommendLineup,type Formation } from '../lib/formations';
import { DEFAULT_TACTICS,MENTALITIES,PLAY_STYLES,normalizeMatchTactics,TACTICAL_POSITIONS } from '../lib/tactics';
import type { Player,PlayerSkills } from '../types/player';

const club=LEAGUES[3].teams[0];
const squad=getTeamSquadRecord(club);
const fixtures=getSeasonFixtures(club);
const base=()=>loadGameState({...createNewClubGameState(club),budget:1000000000,squad:{clubId:club.id,players:squad},startingLineup:recommendLineup(Object.values(squad))})!;
const perfect=(formation:Formation):Player[]=>getFormationSlots(formation).map((slot,index)=>({
  ...Object.values(squad)[0],id:`slot-${index}`,position:slot.position,primaryRole:slot.roles[0],secondaryRoles:[],
  skills:Object.fromEntries(SKILL_KEYS.map(key=>[key,60])) as unknown as PlayerSkills,
}));
const capture=(state:GameState)=>{
  let actions!:ReturnType<typeof useGame>;
  const Capture=()=>{actions=useGame();return null;};
  renderToStaticMarkup(createElement(GameProvider,{initialState:state,children:createElement(Capture)}));
  return actions;
};
const reload=(state:GameState)=>loadGameState(JSON.parse(JSON.stringify(state)))!;
const withStorage=(callback:()=>void)=>{
  const prior=Object.getOwnPropertyDescriptor(globalThis,'localStorage');let saved:string|null=null;
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:createKeyedTestStorage(() => saved, value => { saved = value; })});
  try{callback();}finally{if(prior)Object.defineProperty(globalThis,'localStorage',prior);else Reflect.deleteProperty(globalThis,'localStorage');}
};
const seededRoll=(roll:number)=>{
  let first=true,seed=1234567;
  return ()=>{if(first){first=false;return roll;}seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
};
const seedStart=(state:GameState,fixtureId:string,roll:number)=>{
  const original=Math.random;
  Math.random=seededRoll(roll);
  try{return startRoundMatch(state,fixtureId,1000);}finally{Math.random=original;}
};

describe('formation slots and assignment',()=>{
  it('defines six genuine eleven-player shapes, one goalkeeper, distinct named slots, and the original 4-4-2 order',()=>{
    for(const formation of FORMATIONS){
      const slots=getFormationSlots(formation);
      assert.equal(slots.length,11);
      assert.equal(slots.filter(slot=>slot.position==='GK').length,1);
      assert.equal(new Set(slots.map(slot=>slot.label)).size,11);
      assert.equal(FORMATION_DEFINITIONS[formation].shape.reduce((a,b)=>a+b,0),0);
      assert.deepEqual(FORMATION_DEFINITIONS[formation].rows.map(row=>row.length),[1,...formation.split('-').map(Number)]);
      assert.ok(perfect(formation).every((player,i)=>getPositionFit(player,slots[i])==='primary'));
      const ids=recommendLineup(Object.values(squad),formation);
      assert.equal(ids.length,11);assert.equal(new Set(ids).size,11);
      assert.ok(ids.every(id=>id in squad));
      assert.equal(squad[ids[0]].position,'GK');
    }
    assert.deepEqual(getFormationSlots(DEFAULT_FORMATION).map(slot=>slot.tacticalPosition),TACTICAL_POSITIONS);
  });
  it('treats native, secondary, same-line and misplaced roles differently; vacancies and a missing keeper cost rating',()=>{
    const slots=getFormationSlots('4-4-2'),players=perfect('4-4-2'),strength={defense:60,midfield:60,attack:60};
    const effect=(lineup:readonly (Player|undefined)[])=>getFormationRatingEffect('4-4-2',lineup,strength,0);
    assert.equal(effect(players),0);
    const secondary={...players[1],primaryRole:'center-back' as const,secondaryRoles:['full-back' as const]};
    const sameLine={...secondary,secondaryRoles:[]};
    const misplaced={...players[9],secondaryRoles:[]};
    assert.equal(getPositionFit(secondary,slots[1]),'secondary');
    assert.equal(getPositionFit(sameLine,slots[1]),'position');
    assert.equal(getPositionFit(misplaced,slots[1]),'out-of-position');
    const replace=(p:Player|undefined,index=1)=>players.map((x,i)=>i===index?p:x);
    assert.ok(effect(replace(secondary))<0);
    assert.ok(effect(replace(sameLine))<effect(replace(secondary)));
    assert.ok(effect(replace(misplaced))<effect(replace(sameLine)));
    assert.ok(effect(replace(undefined,0))<effect(replace(undefined,1)));
    assert.ok(effect([...players.reverse()])<0);
  });
  it('gives no universal shape advantage; defensive, central and attacking profiles benefit different squads/opponents',()=>{
    const strength={defense:60,midfield:60,attack:60};
    const effect=(f:Formation,difference:number,s=strength)=>getFormationRatingEffect(f,perfect(f),s,difference);
    for(const f of FORMATIONS)assert.equal(effect(f,0),0);
    assert.ok(effect('5-3-2',-25)>effect('4-3-3',-25));
    assert.ok(effect('4-3-3',25)>effect('5-3-2',25));
    assert.ok(effect('3-5-2',0,{defense:40,midfield:85,attack:40})>effect('4-3-3',0,{defense:40,midfield:85,attack:40}));
    assert.ok(effect('4-3-3',0,{defense:40,midfield:40,attack:85})>effect('3-5-2',0,{defense:40,midfield:40,attack:85}));
  });
  it('defaults legacy saves to 4-4-2 without changing selected players or inventing historic formation data',()=>{
    const current=base(),{formation:_,...legacy}=current;
    assert.equal(loadGameState(legacy)!.formation,DEFAULT_FORMATION);
    assert.deepEqual(loadGameState(legacy)!.startingLineup,current.startingLineup);
    assert.equal(loadGameState({...current,formation:'9-9-9'})!.formation,DEFAULT_FORMATION);
    const old={...DEFAULT_TACTICS,styleRatingBonus:0};
    assert.deepEqual(normalizeMatchTactics(old),old);
    assert.deepEqual(normalizeMatchTactics({...old,formation:'invalid',lineup:current.startingLineup}),old);
  });
});

describe('formation-aware match engine and UI',()=>{
  it('uses correctly occupied 4-4-2 with normal/varied tactics as the exact zero-effect match baseline',()=>{
    assert.deepEqual(FORMATION_DEFINITIONS['4-4-2'].shape,[0,0,0]);
    assert.equal(getFormationAttackDefenseShift('4-4-2'),0);
    const initial=base(),players=perfect('4-4-2');
    const state:GameState={...initial,formation:'4-4-2',tactics:DEFAULT_TACTICS,
      squad:{clubId:club.id,players:Object.fromEntries(players.map(player=>[player.id,player]))},
      startingLineup:players.map(player=>player.id)};
    for(const isHome of [true,false])for(const opponentRating of [40,65,90]){
      const fixture={...fixtures.find(f=>f.isHome===isHome)!,opponentRating};
      const setup=getMatchTacticalSetup(state,fixture)!;
      assert.equal(setup.snapshot.formationRatingBonus,0);
      assert.equal(setup.snapshot.styleRatingBonus,0);
      assert.equal(setup.modifiers.tacticalMentality?.mentality,'normal');
      const {tacticalMentality:_,...noMentality}=setup.modifiers;
      assert.deepEqual(getMatchProbabilities(setup.homeRating,setup.awayRating,setup.modifiers),
        getMatchProbabilities(setup.homeRating,setup.awayRating,noMentality));
      const startingLineup=[...state.startingLineup];
      [startingLineup[0],startingLineup[9]]=[startingLineup[9],startingLineup[0]];
      const misplaced=getMatchTacticalSetup({...state,startingLineup},fixture)!;
      assert.ok(misplaced.snapshot.formationRatingBonus!<0);
      assert.ok(misplaced.probabilities.win<setup.probabilities.win);
    }
  });

  it('validates 540 combinations of shape, mentality, style, venue and opponent strength against the score engine',()=>{
    const current=base();let combinations=0;
    for(const formation of FORMATIONS){
      const startingLineup=recommendLineup(Object.values(squad),formation);
      for(const mentality of MENTALITIES)for(const style of PLAY_STYLES)for(const isHome of [true,false])for(const opponentRating of [40,65,90]){
        const fixture={...fixtures.find(f=>f.isHome===isHome)!,opponentRating};
        const state={...current,formation,startingLineup,tactics:{mentality,style}};
        const setup=getMatchTacticalSetup(state,fixture)!;
        const {win,draw,loss}=setup.probabilities;
        assert.ok([win,draw,loss].every(p=>Number.isFinite(p)&&p>=0&&p<=1));
        assert.ok(Math.abs(win+draw+loss-1)<1e-10);
        assert.equal(setup.snapshot.formation,formation);
        assert.deepEqual(setup.snapshot.lineup,startingLineup);
        assert.ok(setup.snapshot.formationRatingBonus!>=MIN_FORMATION_RATING_BONUS&&setup.snapshot.formationRatingBonus!<=MAX_FORMATION_RATING_BONUS);
        const counts={win:0,draw:0,loss:0};
        const n=200;
        for(let i=0;i<n;i++){
          let first=true;
          const score=simulateScore(setup.homeRating,setup.awayRating,()=>{if(first){first=false;return (i+.5)/n;}return .5;},setup.modifiers);
          const margin=(score.homeGoals-score.awayGoals)*(isHome?1:-1);
          counts[margin>0?'win':margin<0?'loss':'draw']++;
        }
        for(const key of ['win','draw','loss'] as const)assert.ok(Math.abs(counts[key]/n-setup.probabilities[key])<=.0051);
        combinations++;
      }
    }
    assert.equal(combinations,540);
  });
  it('uses the exact preview at kickoff in all formations and locks saved formation, positions and tactics without rerolling',()=>withStorage(()=>{
    for(const formation of FORMATIONS){
      const current={...base(),formation,startingLineup:recommendLineup(Object.values(squad),formation)};
      const setup=getMatchTacticalSetup(current,fixtures[0])!;
      const started=seedStart(current,fixtures[0].id,.5);
      const restored=reload(started);
      const record=restored.pendingMatch!.records.find(r=>r.isUserMatch)!;
      assert.deepEqual(record.tactics,setup.snapshot);
      assert.deepEqual(JSON.parse(JSON.stringify(restored.pendingMatch)),JSON.parse(JSON.stringify(started.pendingMatch)));
      const score=simulateScore(setup.homeRating,setup.awayRating,seededRoll(.5),setup.modifiers);
      assert.deepEqual({homeGoals:record.homeGoals,awayGoals:record.awayGoals},score);
      assert.equal(startRoundMatch(restored,fixtures[0].id,1001),restored);
      globalThis.localStorage.setItem('dkmanager25_gamestate',JSON.stringify(restored));
      const actions=capture(restored);
      assert.notEqual(actions.setFormation('4-3-3'),null);
      actions.setStartingLineup([]);
      assert.notEqual(actions.setTactics({mentality:'defensive',style:'counter'}),null);
      const locked=loadGameState()!;
      assert.equal(locked.formation,restored.formation);
      assert.deepEqual(locked.startingLineup,restored.startingLineup);
      const finished=finishRoundMatch(restored,restored.pendingMatch!,1000+MATCH_DURATION_MS);
      assert.deepEqual(finished.leagueMatches.find(r=>r.isUserMatch)?.tactics,setup.snapshot);
      assert.equal(canChangeTactics(finished),false);
    }
  }));
  it('puts formation selection before individual roles, preserves players when changing shape, and permits a fresh cup setup',()=>withStorage(()=>{
    const initial=base(), actions=capture(initial);
    const html=renderToStaticMarkup(createElement(GameProvider,{initialState:initial,children:createElement(MatchView)}));
    assert.ok(html.indexOf('Formation')<html.indexOf('Vælg spillere på pladserne'));
    for(const f of FORMATIONS)assert.match(html,new RegExp(f));
    assert.match(html,/Anbefal startopstilling/);
    assert.match(html,/Ryd opstilling/);
    assert.equal(actions.setFormation('4-1-2-1-2'),null);
    const changed=loadGameState()!;
    assert.equal(changed.formation,'4-1-2-1-2');
    assert.deepEqual([...changed.startingLineup].sort(),[...initial.startingLineup].sort());
    assert.match(renderToStaticMarkup(createElement(GameProvider,{initialState:changed,children:createElement(MatchView)})),/Offensiv midtbane/);
    actions.setStartingLineup([changed.startingLineup[0],changed.startingLineup[0]]);
    assert.equal(loadGameState()!.startingLineup.filter(Boolean).length,1);
    actions.setStartingLineup(changed.startingLineup);
    for(const fixture of fixtures.slice(0,2)){
      actions.recordMatchResult(fixture,3,0);
      assert.notEqual(actions.handleNextWeek(),null);
      const nextWeek=loadGameState()!;
      assert.equal(nextWeek.formation,changed.formation);
      assert.deepEqual(nextWeek.startingLineup,changed.startingLineup);
    }
    actions.recordMatchResult(fixtures[2],3,0);
    const leagueDone=loadGameState()!,cup=getUpcomingCupFixture(leagueDone)!;
    assert.ok(cup);
    assert.equal(actions.setFormation('5-3-2'),null);
    const cupSetup=loadGameState()!;
    assert.equal(cupSetup.formation,'5-3-2');
    assert.equal(cupSetup.leagueMatches.find(r=>r.week===3&&r.isUserMatch)?.tactics?.formation,'4-1-2-1-2');
    const pending=seedStart(cupSetup,cup.id,.5);
    assert.equal(pending.pendingMatch?.competition,'cup');
    assert.equal(pending.pendingMatch?.records.find(r=>r.isUserMatch)?.tactics?.formation,'5-3-2');
    assert.equal(canChangeTactics(pending),false);
  }));
});
