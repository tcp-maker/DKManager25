import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import App from '../App';
import MatchView from '../components/MatchView';
import ConfirmAction from '../components/ConfirmAction';
import { choosePenaltyZone, createNewClubGameState, finishRoundMatch, GameProvider, getUpcomingCupFixture, loadGameState, MATCH_DURATION_MS, startRoundMatch, type GameState } from '../context/GameContext';
import { getSeasonFixtures, LEAGUES } from './leagues';
import { getTeamSquadRecord } from './players';
import { getMatchDayStage, MATCH_DAY_STATUS } from '../lib/matchDay';
import { getFormationSlots } from '../lib/formations';
import { MIN_MATCH_SQUAD_SIZE } from '../types/squads';

const club=LEAGUES[3].teams[0];
const fresh=()=>createNewClubGameState(club);
const reload=(state:GameState)=>loadGameState(JSON.parse(JSON.stringify(state)))!;
const state=(week=1)=>{
  const players=getTeamSquadRecord(club);
  return loadGameState({...fresh(),week,budget:1000000000,squad:{clubId:club.id,players},startingLineup:Object.keys(players).slice(0,11)})!;
};
const markup=(state:GameState, view:typeof App|typeof MatchView=MatchView)=>
  renderToStaticMarkup(createElement(GameProvider,{initialState:state,children:createElement(view)}));

describe('matchday navigation and polish',()=>{
  it('distinguishes an empty squad from an incomplete lineup and never offers kickoff without the four required tactical chains',()=>{
    assert.equal(getMatchDayStage(fresh()),'recruit');
    assert.equal(MATCH_DAY_STATUS.recruit.view,'transfers');
    const full=state(), unselected={...full,startingLineup:[]};
    assert.equal(getMatchDayStage(unselected),'lineup');
    assert.doesNotMatch(markup(unselected),/Gå til kampstart/);
    assert.match(markup(unselected),new RegExp(`mindst ${MIN_MATCH_SQUAD_SIZE} spillere`));
    const slots=getFormationSlots(full.formation);
    const reduced=slots.map((slot,i)=>slots.findIndex(s=>s.position===slot.position)===i ? full.startingLineup[i] : '');
    assert.equal(reduced.filter(Boolean).length,MIN_MATCH_SQUAD_SIZE);
    assert.equal(getMatchDayStage({...full,startingLineup:reduced}),'ready');
    const missing=[...reduced];missing[slots.findIndex(slot=>slot.position==='FW')]='';
    assert.equal(getMatchDayStage({...full,startingLineup:missing}),'lineup');
    assert.doesNotMatch(markup({...full,startingLineup:missing}),/Gå til kampstart/);
    const wrongChain=[...reduced];
    const fw=slots.findIndex(slot=>slot.position==='FW');
    const spareDf=slots.findIndex((slot,i)=>slot.position==='DF'&&!wrongChain[i]);
    wrongChain[spareDf]=wrongChain[fw];wrongChain[fw]='';
    assert.equal(wrongChain.filter(Boolean).length,MIN_MATCH_SQUAD_SIZE);
    assert.equal(getMatchDayStage({...full,startingLineup:wrongChain}),'lineup');
    assert.doesNotMatch(markup({...full,startingLineup:wrongChain}),/Gå til kampstart/);
  });
  it('keeps formation before manual roles, shows shortcuts only when ready, and collapses saved slots without removing them',()=>{
    const full=state(), html=markup(full);
    assert.match(html,/Gå til kampstart/);
    assert.match(html,/Taktik og chancer/);
    assert.match(html,/id="lineup-player-editor" hidden=""/);
    assert.equal((html.match(/id="lineup-slot-\d+"/g)??[]).length,11);
    assert.ok(html.indexOf('Formation')<html.indexOf('lineup-slot-0'));
    assert.equal((html.match(/id="match-kickoff-heading"/g)??[]).length,1);
    assert.match(markup({...full,startingLineup:[]}),/id="lineup-player-editor" class="grid/);
  });
  it('exposes an active match from the main menu without revealing the future score, then enables settlement after the final whistle',()=>{
    const full=state(), fixture=getSeasonFixtures(club)[0];
    const pending=startRoundMatch(full,fixture.id,Date.now());
    assert.ok(pending.pendingMatch);
    assert.equal(getMatchDayStage(reload(pending)),'live');
    const live=markup(pending);
    assert.doesNotMatch(live,/Gå til kampstart|Gå til ugeafregning|Start pokalkamp/);
    assert.match(markup(pending,App),/Se livekampen/);
    const finished=reload(finishRoundMatch(pending,pending.pendingMatch!,pending.pendingMatch!.startedAt+MATCH_DURATION_MS));
    assert.equal(getMatchDayStage(finished),'settlement');
    assert.match(markup(finished),/id="week-settlement-heading"/);
    assert.match(markup(finished,App),/Se resultat og ugeafregning/);
  });
  it('guides league → cup setup → live cup → penalties → settlement, including after reload',()=>{
    const full=state(3), fixture=getSeasonFixtures(club)[2];
    const league=startRoundMatch(full,fixture.id,1000);
    assert.ok(league.pendingMatch);
    const result=reload(finishRoundMatch(league,league.pendingMatch!,1000+MATCH_DURATION_MS));
    const cup=getUpcomingCupFixture(result)!;
    assert.ok(cup);
    assert.equal(getMatchDayStage(result),'cup-ready');
    assert.equal(getMatchDayStage({...result,startingLineup:[]}),'cup-lineup');
    assert.equal(getMatchDayStage({...result,squad:{...result.squad,players:{}},startingLineup:[]}),'cup-recruit');
    const cupHtml=markup(result);
    assert.match(cupHtml,/Gå til kampstart/);
    assert.match(cupHtml,/Start pokalkamp/);
    assert.doesNotMatch(cupHtml,/Gå til ugeafregning/);
    let live:GameState|undefined;
    for(let n=0;n<200;n++){
      const candidate=startRoundMatch(result,cup.id,2000+n);
      const record=candidate.pendingMatch?.records.find(r=>r.isUserMatch);
      if(record&&record.homeGoals===record.awayGoals){live=candidate;break;}
    }
    assert.ok(live?.pendingMatch);
    assert.equal(getMatchDayStage(live),'live');
    let penalty=reload(finishRoundMatch(live,live.pendingMatch,live.pendingMatch.startedAt+MATCH_DURATION_MS));
    assert.equal(getMatchDayStage(penalty),'penalties');
    assert.match(markup(penalty,App),/Spil straffespark/);
    assert.match(markup(penalty),/Gå til straffespark/);
    assert.doesNotMatch(markup(penalty),/Gå til ugeafregning/);
    for(let i=0;penalty.pendingMatch&&i<100;i++) penalty=reload(choosePenaltyZone(penalty,5,i,cup.id));
    assert.equal(getMatchDayStage(penalty),'settlement');
    assert.match(markup(penalty),/Gå til ugeafregning/);
  });
  it('does not guide a settled, bankrupt or completed career toward another match',()=>{
    const full=state();
    for(const stopped of [{...full,economy:{...full.economy,lastProcessedWeekKey:'1-1'}},
      {...full,economy:{...full.economy,isBankrupt:true}},
      {...full,season:20,week:22,economy:{...full.economy,lastProcessedWeekKey:'20-22'}}]) {
      assert.equal(getMatchDayStage(stopped),'unavailable');
    }
  });
  it('keeps destructive career actions out of the seven-item main menu',()=>{
    const html=markup(state(),App);
    const nav=html.slice(html.indexOf('<nav'),html.indexOf('</nav>'));
    assert.equal((nav.match(/<button/g)??[]).length,7);
    assert.doesNotMatch(nav,/Genstart klub|Nulstil spil/);
    assert.match(nav,/aria-current="page"/);
  });
  it('provides a labelled confirmation and cancellation controls',()=>{
    const html=renderToStaticMarkup(createElement(ConfirmAction,{label:'Køb',confirmLabel:'Bekræft køb',confirmMessage:'Bekræft?',onConfirm:()=>null,isOpen:true}));
    assert.match(html,/role="dialog"/);
    assert.match(html,/aria-labelledby=/);
    assert.match(html,/aria-describedby=/);
    assert.match(html,/Annuller/);
  });
});
