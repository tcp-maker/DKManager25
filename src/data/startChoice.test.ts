import assert from 'node:assert/strict';
import { describe,it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup,renderToString } from 'react-dom/server';
import App from '../App';
import SelectStartView from '../components/SelectStartView';
import { createNewClubGameState, GameProvider, loadGameState, useGame, startRoundMatch, finishRoundMatch, MATCH_DURATION_MS, getCurrentFixture, type GameState } from '../context/GameContext';
import { LEAGUES } from './leagues';
import { PLAYER_REGISTRY, selectMatchSquad, calculateSquadStrength } from './players';
import { hasAiNaturalXI } from '../lib/aiSquadDevelopment';
import { summarizeOpening,START_ROSTER_SIZE } from '../lib/startChoice';
import { recommendLineup } from '../lib/formations';
import { createKeyedTestStorage } from './keyedTestStorage';
import { playRequiredCupMatch } from './cupTestHelper';
import { formatCurrency } from '../lib/economy';

const roundTrip = (state:GameState) => {
  const reloaded = loadGameState(JSON.parse(JSON.stringify(state)));
  assert.ok(reloaded);
  assert.deepEqual(summarizeOpening(state),summarizeOpening(reloaded));
  assert.deepEqual(Object.keys(state.squad.players).sort(),Object.keys(reloaded.squad.players).sort());
  assert.deepEqual(Object.keys(state.transferMarket).sort(),Object.keys(reloaded.transferMarket).sort());
  return reloaded;
};

describe('AP3 selectable starting careers',()=>{
  for (const [d,league] of LEAGUES.entries()) {
    it(`${league.name}: all clubs have equal opening equity and a valid assigned XI, survive JSON reload`,()=>{
      for(const club of league.teams){
        const A=createNewClubGameState(club,'A'), B=createNewClubGameState(club,'B');
        const a=summarizeOpening(A),b=summarizeOpening(B);
        assert.equal(a.count,0); assert.equal(b.count,18-d);
        assert.equal(b.count,START_ROSTER_SIZE[league.name]);
        assert.equal(a.equity,b.equity);assert.equal(a.cash,b.cash+b.squadValue);
        assert.ok(b.cash>=a.cash*.25);
        assert.equal(A.economy.stadiumBookValue,B.economy.stadiumBookValue);
        assert.equal(A.economy.debt,B.economy.debt);
        assert.deepEqual(A.economy.transactions,B.economy.transactions);
        assert.deepEqual(Object.keys(A.transferMarket).sort(),[...Object.keys(B.squad.players),...Object.keys(B.transferMarket)].sort());
        for(const [id,p] of Object.entries(B.squad.players)){
          assert.ok(!B.transferMarket[id]);assert.equal(p.isForSale,false);
          assert.deepEqual(p,{...A.transferMarket[id],isForSale:false,askingPrice:undefined});
        }
        for(const [id,p] of Object.entries(B.transferMarket))assert.deepEqual(p,A.transferMarket[id]);
        const xi=selectMatchSquad(Object.values(B.squad.players));
        assert.equal(xi.length,11);assert.ok(hasAiNaturalXI(xi));assert.equal(B.startingLineup.filter(Boolean).length,0);
        roundTrip(A);
        const reloaded=roundTrip(B);
        const nextXI=selectMatchSquad(Object.values(reloaded.squad.players));
        assert.deepEqual(nextXI.map(p=>p.id),xi.map(p=>p.id));
        assert.equal(calculateSquadStrength(xi).overall,calculateSquadStrength(nextXI).overall);
        assert.deepEqual(createNewClubGameState(club,'B'),B);
      }
    });
  }
  it('only alters synthetic transfer records for new careers, never rewrites an existing market on import',()=>{
    const club=LEAGUES[0].teams[0],state=createNewClubGameState(club);
    const seeds=Object.values(state.transferMarket).filter(p=>PLAYER_REGISTRY.playersById[p.id]?.source==='repo-seed');
    for(const p of seeds) assert.equal(p.asi,PLAYER_REGISTRY.playersById[p.id].player.asi);
    const id=Object.keys(state.transferMarket).find(id=>PLAYER_REGISTRY.playersById[id]?.source==='synthetic')!;
    const custom={...state.transferMarket[id],age:24,value:321000,asi:42,salary:9000};
    const old={...state,budget:1234567,transferMarket:{...state.transferMarket,[id]:custom}};
    const loaded=loadGameState(JSON.parse(JSON.stringify(old)))!;
    assert.equal(loaded.budget,old.budget);
    for(const field of ['age','value','asi','salary'] as const)assert.equal(loaded.transferMarket[id][field],custom[field]);
  });
  it('renders actual club-specific start options with no automatic selection or action',()=>{
    const club=LEAGUES[3].teams[3],A=createNewClubGameState(club,'A'),B=createNewClubGameState(club,'B');
    let commits=0;
    const markup=renderToStaticMarkup(createElement(SelectStartView,{club,restart:false,onCancel:()=>{},onConfirm:()=>{commits++;return null;}}));
    assert.equal(commits,0);
    assert.match(markup,/Køb selv spillere/);assert.match(markup,/Få tildelt en trup/);
    assert.ok(markup.includes(formatCurrency(A.budget)));assert.ok(markup.includes(formatCurrency(B.budget)));
    assert.ok(markup.includes(formatCurrency(summarizeOpening(B).equity)));
    assert.match(markup,/disabled=""[^>]*>Bekræft og start/);
    assert.doesNotMatch(markup,/checked=""/);
  });
  it('confirmation is a single state commit; stale double confirmations cannot reset or duplicate archives; persisted B can play and settle week 1',()=>{
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,'localStorage');let saved:string|null=null;
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:createKeyedTestStorage(()=>saved,v=>{saved=v;})});
    try{
      const club=LEAGUES[2].teams[0];let actions!:ReturnType<typeof useGame>;let commits=0;
      const Capture=()=>{actions=useGame();return null;};
      const mount=(state?:GameState)=>renderToString(createElement(GameProvider,{initialState:state,observeStateCommit:()=>commits++,children:createElement(Capture)}));
      mount();const empty=actions.gameState;
      assert.equal(commits,0);assert.equal(saved,null);
      assert.equal(actions.selectClub(club,'B',empty),null);assert.equal(commits,1);
      const firstSaved=saved;assert.ok(firstSaved);
      assert.notEqual(actions.selectClub(club,'B',empty),null);assert.equal(commits,1);assert.equal(saved,firstSaved);
      const B=loadGameState()!;assert.equal(summarizeOpening(B).count,16);
      // Actual persisted career is unchanged by a preview or server render.
      renderToStaticMarkup(createElement(SelectStartView,{club,restart:true,onCancel:()=>{},onConfirm:()=>null}));
      assert.equal(saved,firstSaved);assert.equal(commits,1);
      mount(B);
      const xi=recommendLineup(Object.values(B.squad.players),B.formation);
      const withXI={...B,startingLineup:xi};
      const fixture=getCurrentFixture(withXI)!;
      const started=startRoundMatch(withXI,fixture.id,1000);assert.ok(started.pendingMatch);
      const finished=finishRoundMatch(started,started.pendingMatch!,1000+MATCH_DURATION_MS);
      assert.ok(!finished.pendingMatch);
      mount(finished);playRequiredCupMatch(actions,finished);
      assert.notEqual(actions.handleNextWeek(),null);const after=loadGameState()!;assert.equal(after.week,2);
      assert.equal(after.economy.lastProcessedWeekKey,'1-1');
      const bankrupt=loadGameState({...after,economy:{...after.economy,isBankrupt:true}})!;
      mount(bankrupt);
      const before=commits,expected=actions.gameState;
      assert.match(renderToString(createElement(GameProvider,{initialState:bankrupt,children:createElement(App)})),/Klubben er gået konkurs/);
      assert.equal(actions.restartCurrentClub('A',expected),null);assert.equal(commits,before+1);
      const restarted=loadGameState()!;assert.equal(restarted.managerArchive.length,1);assert.equal(restarted.week,1);
      assert.equal(summarizeOpening(restarted).count,0);
      assert.notEqual(actions.restartCurrentClub('A',expected),null);assert.equal(commits,before+1);
      assert.equal(loadGameState()!.managerArchive.length,1);
      mount(restarted);assert.equal(actions.restartCurrentClub('B',actions.gameState),null);
      const finalB=loadGameState()!;
      assert.equal(finalB.managerArchive.length,1);assert.equal(summarizeOpening(finalB).count,16);
      mount(finalB);
      const importCount=commits;
      const exported=JSON.parse(JSON.stringify(after));
      assert.equal(actions.restoreGameState(exported),true);assert.equal(commits,importCount+1);
      const imported=loadGameState()!;
      assert.equal(imported.week,after.week);assert.deepEqual(summarizeOpening(imported),summarizeOpening(after));
      assert.deepEqual(Object.keys(imported.transferMarket).sort(),Object.keys(after.transferMarket).sort());
    }finally{if(descriptor)Object.defineProperty(globalThis,'localStorage',descriptor);else Reflect.deleteProperty(globalThis,'localStorage');}
  });
});
