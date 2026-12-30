import { createKeyedTestStorage } from './keyedTestStorage';
import assert from 'node:assert/strict';
import { describe,it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import MatchView,{getRecommendedLineup} from '../components/MatchView';
import { canChangeTactics,createNewClubGameState,finishRoundMatch,GameProvider,getMatchTacticalSetup,loadGameState,MATCH_DURATION_MS,startRoundMatch,useGame,type GameState } from '../context/GameContext';
import { getMatchProbabilities,getSeasonFixtures,LEAGUES,normalizeLeagueMatchRecord,simulateScore } from './leagues';
import { getTeamSquadRecord,SKILL_KEYS } from './players';
import { applyMentality,DEFAULT_TACTICS,getStyleRatingBonus,MENTALITIES,PLAY_STYLES,MAX_STYLE_RATING_BONUS,normalizeMatchTactics,normalizeTactics,TACTICAL_POSITIONS,type Tactics } from '../lib/tactics';
import type { Player,PlayerSkills,SkillKey } from '../types/player';

const club=LEAGUES[0].teams[0];
const squad=getTeamSquadRecord(club);
const basePlayer=Object.values(squad)[0];
const fixtureList=getSeasonFixtures(club);
const home=fixtureList.find(f=>f.isHome)!;
const away=fixtureList.find(f=>!f.isHome)!;
const starter= (id:string,boost:readonly SkillKey[]=[]):Player=>({
  ...basePlayer,id,age:25,skills:Object.fromEntries(SKILL_KEYS.map(skill=>[skill,boost.includes(skill)?95:60])) as unknown as PlayerSkills,
});
const neutral=()=>TACTICAL_POSITIONS.map((_,i)=>starter(`s${i}`));
const expectedPoints=(p:{win:number;draw:number})=>3*p.win+p.draw;
const approx=(a:number,b:number,tolerance=1e-10)=>assert.ok(Math.abs(a-b)<=tolerance,`${a} != ${b}`);
const stateFor=(fixture=home):GameState=>{
  const baseline=createNewClubGameState(club);
  return loadGameState({...baseline,budget:100000000,squad:{clubId:club.id,players:squad},startingLineup:getRecommendedLineup(Object.values(squad)),week:fixture.week})!;
};
const render=(state:GameState)=>renderToStaticMarkup(createElement(GameProvider,{initialState:state,children:createElement(MatchView)}));
const seededStart=(state:GameState,first:number)=>{
  const orig=Math.random;
  let seed=1234567,firstCall=true;
  Math.random=()=>{
    if(firstCall){firstCall=false;return first;}
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
  try {return startRoundMatch(state,fixtureList.find(f=>f.week===state.week)!.id,1000);}
  finally{Math.random=orig;}
};

describe('positional tactical fit',()=>{
  it('keeps normal/varied neutral for legacy saves and rejects invalid settings',()=>{
    assert.deepEqual(normalizeTactics(undefined),DEFAULT_TACTICS);
    for(const value of [null,5,'wings',{mentality:'normal',style:'bogus'},{mentality:'bogus',style:'press'}]) assert.deepEqual(normalizeTactics(value),DEFAULT_TACTICS);
    for(const mentality of MENTALITIES) for(const style of PLAY_STYLES) assert.deepEqual(normalizeTactics({mentality,style}),{mentality,style});
    assert.equal(normalizeMatchTactics({mentality:'normal',style:'varied',styleRatingBonus:1}),undefined);
    assert.equal(normalizeMatchTactics({mentality:'normal',style:'press',styleRatingBonus:5}),undefined);
    assert.equal(normalizeMatchTactics({mentality:'normal',style:'press',styleRatingBonus:NaN}),undefined);
    for(const style of PLAY_STYLES) assert.equal(getStyleRatingBonus(style,neutral(),0),0);
    const {tactics:_tactics,...legacy}=stateFor();
    assert.deepEqual(loadGameState(legacy)!.tactics,DEFAULT_TACTICS);
  });
  it('rewards flank specialists in wide slots, and central specialists in central slots',()=>{
    const wide=neutral().map((p,i)=>[1,4,5,8].includes(i)?starter(p.id,['wingPlay','pace','dribbling']):p);
    const misplaced=[...wide];
    for(const [a,b] of [[1,2],[4,3],[5,6],[8,7]]) [misplaced[a],misplaced[b]]=[misplaced[b],misplaced[a]];
    assert.ok(getStyleRatingBonus('wings',wide,0)>getStyleRatingBonus('wings',misplaced,0)+1);
    assert.ok(getStyleRatingBonus('wings',wide,0)>getStyleRatingBonus('central',wide,0));
    const central=neutral().map((p,i)=>[6,7,9,10].includes(i)?starter(p.id,['passing','vision','midfieldPlay','intelligence','finishing','attackingPlay']):p);
    const moved=[...central];
    [moved[5],moved[6]]=[moved[6],moved[5]];
    [moved[7],moved[8]]=[moved[8],moved[7]];
    assert.ok(getStyleRatingBonus('central',central,0)>getStyleRatingBonus('central',moved,0));
    assert.ok(getStyleRatingBonus('central',central,0)>getStyleRatingBonus('wings',central,0));
  });
  it('fits pressing to stamina/defensive intelligence and counters to fast transitions',()=>{
    const pressing=neutral().map((p,i)=>i?starter(p.id,['stamina','intelligence','defending']):p);
    const counter=neutral().map((p,i)=>i?starter(p.id,['pace','vision','finishing','attackingPlay']):p);
    assert.ok(getStyleRatingBonus('press',pressing,15)>getStyleRatingBonus('counter',pressing,15));
    assert.ok(getStyleRatingBonus('counter',counter,-15)>getStyleRatingBonus('press',counter,-15));
    assert.ok(getStyleRatingBonus('press',pressing,20)>=getStyleRatingBonus('press',pressing,-20));
    assert.ok(getStyleRatingBonus('counter',counter,-20)>=getStyleRatingBonus('counter',counter,20));
    for(const lineup of [pressing,counter,neutral()]) for(const style of PLAY_STYLES) for(const diff of [-150,0,150]){
      const rating=getStyleRatingBonus(style,lineup,diff);
      assert.ok(Math.abs(rating)<=MAX_STYLE_RATING_BONUS);
      const withKeeper=[...lineup];withKeeper[0]=starter('keeper',SKILL_KEYS);
      assert.equal(getStyleRatingBonus(style,withKeeper,diff),rating);
      assert.equal(getStyleRatingBonus(style,[],diff),0);
    }
  });
  it('assigns natural specialists across the entire available squad, including for 4-4-2',()=>{
    for(const team of LEAGUES.flatMap(league=>league.teams)){
      const teamSquad=getTeamSquadRecord(team),available=Object.values(teamSquad);
      const ids=getRecommendedLineup(available);
      assert.equal(ids.length,11);
      assert.equal(new Set(ids).size,11);
      assert.ok(ids.every(id=>id in teamSquad));
      const fullbacks=available.filter(p=>p.primaryRole==='full-back').length;
      const wingers=available.filter(p=>p.primaryRole==='winger').length;
      const centerbacks=available.filter(p=>p.primaryRole==='center-back').length;
      if(fullbacks>=2)for(const i of [1,4])assert.equal(teamSquad[ids[i]].primaryRole,'full-back');
      if(wingers>=2)for(const i of [5,8])assert.equal(teamSquad[ids[i]].primaryRole,'winger');
      if(centerbacks>=2)for(const i of [2,3])assert.equal(teamSquad[ids[i]].primaryRole,'center-back');
      assert.equal(teamSquad[ids[0]].primaryRole,'goalkeeper');
    }
  });
});
describe('match probability balance',()=>{
  it('reproduces existing home/away odds and all medical/coach margins with normal/varied',()=>{
    for(const rating of [0,30,70,100,150]) for(const opponent of [0,30,70,100,150]) for(const bonus of [0,6,14]){
      const mods={homeRatingBonus:bonus,awayDrawBonus:.04};
      const h=Math.min(.75,Math.max(.15,.45+(rating+bonus-opponent)/200));
      const d=Math.min(1-h,.26);
      const normal=getMatchProbabilities(rating,opponent,{...mods,tacticalMentality:{team:'home',mentality:'normal',attackDefenseBalance:50}});
      approx(normal.homeWin,h);approx(normal.draw,d);approx(normal.awayWin,1-h-d);
      assert.deepEqual(normal,getMatchProbabilities(rating,opponent,mods));
    }
  });
  it('demonstrates the 6-point draw-risk shift with no universal optimal mentality',()=>{
    const even={win:.39,draw:.22,loss:.39};
    const offensive=applyMentality(even,'offensive',0);
    const defensive=applyMentality(even,'defensive',0);
    approx(offensive.win,.42);approx(offensive.draw,.16);approx(offensive.loss,.42);
    approx(defensive.win,.36);approx(defensive.draw,.28);approx(defensive.loss,.36);
    const underdog={win:.18,draw:.22,loss:.60};
    const favorite={win:.60,draw:.22,loss:.18};
    assert.ok(expectedPoints(applyMentality(underdog,'defensive',-40))>expectedPoints(applyMentality(underdog,'offensive',-40)));
    assert.ok(expectedPoints(applyMentality(favorite,'offensive',40))>expectedPoints(applyMentality(favorite,'defensive',40)));
    assert.ok(applyMentality(even,'offensive',0,20).win>offensive.win);
    assert.ok(applyMentality(even,'defensive',0,-20).loss<defensive.loss);
  });
  it('tests all 15 combinations at home and away across five matchups, including extreme rating caps',()=>{
    const combos=MENTALITIES.flatMap(mentality=>PLAY_STYLES.map(style=>({mentality,style})));
    const profiles=[neutral(),neutral().map((p,i)=>[1,4,5,8].includes(i)?starter(p.id,['wingPlay','pace','dribbling']):p),
      neutral().map((p,i)=>[6,7,9,10].includes(i)?starter(p.id,['passing','vision','midfieldPlay','finishing','attackingPlay']):p)];
    for(const isHome of [true,false]) for(const difference of [-100,-20,0,20,100]) for(const profile of profiles) for(const tactics of combos){
      const bonus=getStyleRatingBonus(tactics.style,profile,difference);
      const ownRating=70+difference;
      const mods={...(isHome?{homeRatingBonus:bonus,homeDrawBonus:.04}:{awayRatingBonus:bonus,awayDrawBonus:.04}),
        tacticalMentality:{team:isHome?'home' as const:'away' as const,mentality:tactics.mentality,attackDefenseBalance:0}};
      const h=isHome?ownRating:70,a=isHome?70:ownRating;
      const p=getMatchProbabilities(h,a,mods);
      approx(p.homeWin+p.draw+p.awayWin,1);
      assert.ok([p.homeWin,p.draw,p.awayWin].every(x=>x>=0&&x<=1));
      let w=0,d=0,l=0;
      // Uniform midpoint stratification samples the real score engine deterministically.
      for(let i=0;i<1000;i++){
        let first=true;
        const score=simulateScore(h,a,()=>{if(first){first=false;return (i+.5)/1000;}return .5;},mods);
        if(score.homeGoals>score.awayGoals)w++;else if(score.homeGoals===score.awayGoals)d++;else l++;
      }
      approx(w/1000,p.homeWin,.0011);approx(d/1000,p.draw,.0011);approx(l/1000,p.awayWin,.0011);
    }
  });
  it('uses the preview to change the actual kickoff result for both venues',()=>{
    for(const fixture of [home,away]){
      const state=stateFor(fixture);
      const offense={...state,tactics:{mentality:'offensive',style:'varied'} as Tactics};
      const normal=getMatchTacticalSetup(state,fixture)!;
      const preview=getMatchTacticalSetup(offense,fixture)!;
      assert.ok(preview.probabilities.win>normal.probabilities.win);
      assert.ok(preview.probabilities.draw<normal.probabilities.draw);
      const midpoint=(preview.probabilities.win+normal.probabilities.win)/2;
      const roll=fixture.isHome?midpoint:1-midpoint;
      const recordNormal=seededStart(state,roll).pendingMatch!.records.find(r=>r.isUserMatch)!;
      const recordOffense=seededStart(offense,roll).pendingMatch!.records.find(r=>r.isUserMatch)!;
      assert.equal(recordNormal.homeGoals,recordNormal.awayGoals);
      assert.ok(fixture.isHome?recordOffense.homeGoals>recordOffense.awayGoals:recordOffense.awayGoals>recordOffense.homeGoals);
    }
  });
});

describe('tactical persistence and match UI',()=>{
  it('stores the chosen tactics and effect at kickoff, locks changes through settlement, and preserves match history',()=>{
    const state=stateFor();
    const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');let saved:string|null=null;
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:createKeyedTestStorage(() => saved, value => { saved = value; })});
    const capture=(initialState:GameState)=>{
      let actions!:ReturnType<typeof useGame>;
      const Capture=()=>{actions=useGame();return null;};
      renderToStaticMarkup(createElement(GameProvider,{initialState,children:createElement(Capture)}));
      return actions;
    };
    try{
      const actions=capture(state);
      const chosen:Tactics={mentality:'defensive',style:'counter'};
      assert.equal(canChangeTactics(state),true);
      assert.equal(actions.setTactics(chosen),null);
      const selected=loadGameState()!;
      assert.deepEqual(selected.tactics,chosen);
      assert.deepEqual(selected.squad,state.squad);
      assert.equal(selected.budget,state.budget);
      assert.notEqual(actions.setTactics({mentality:'invalid',style:'counter'} as unknown as Tactics),null);
      const preview=getMatchTacticalSetup(selected,home)!;
      const started=seededStart(selected,.5);
      const restored=loadGameState(JSON.parse(JSON.stringify(started)))!;
      assert.ok(restored.pendingMatch);
      const record=restored.pendingMatch!.records.find(r=>r.isUserMatch)!;
      assert.deepEqual(record.tactics,preview.snapshot);
      assert.equal(restored.pendingMatch!.records.filter(r=>!r.isUserMatch&&r.tactics).length,0);
      assert.equal(canChangeTactics(restored),false);
      const locked=capture(restored);
      assert.notEqual(locked.setTactics(DEFAULT_TACTICS),null);
      const finished=finishRoundMatch(restored,restored.pendingMatch!,1000+MATCH_DURATION_MS);
      assert.equal(canChangeTactics(finished),false);
      assert.deepEqual(finished.leagueMatches.find(r=>r.isUserMatch)?.tactics,preview.snapshot);
      assert.equal(normalizeLeagueMatchRecord({...record,isUserMatch:false})?.tactics,undefined);
      const complete=capture(finished);
      assert.notEqual(complete.setTactics(DEFAULT_TACTICS),null);
      assert.notEqual(complete.handleNextWeek(),null);
      const settled=loadGameState()!;
      assert.equal(canChangeTactics(settled),true);
      assert.equal(complete.setTactics(DEFAULT_TACTICS),null);
      const changed=loadGameState()!;
      assert.deepEqual(changed.tactics,DEFAULT_TACTICS);
      assert.deepEqual(changed.leagueMatches.find(r=>r.isUserMatch)?.tactics,preview.snapshot);
      assert.match(render(selected),/Venstre fløj/);
      assert.match(render(selected),/Mentalitet/);
      assert.match(render(selected),/Angreb fra midten/);
      assert.match(render(selected),/Spillestilens ratingeffekt/);
      assert.match(render(restored),/Defensiv · Kontraangreb/);
      assert.doesNotMatch(render(restored),/Låses ved kampstart/);
      assert.match(render(finished),/Defensiv · Kontraangreb/);
      const end=loadGameState({...changed,season:20,week:22,economy:{...changed.economy,lastProcessedWeekKey:'20-22'}})!;
      assert.equal(canChangeTactics(end),false);
      assert.notEqual(capture(end).setTactics(chosen),null);
      assert.notEqual(capture(loadGameState({...changed,economy:{...changed.economy,isBankrupt:true}})!).setTactics(chosen),null);
    }finally{
      if(previous)Object.defineProperty(globalThis,'localStorage',previous);else Reflect.deleteProperty(globalThis,'localStorage');
    }
  });
});
