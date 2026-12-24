import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import App from '../App';
import MatchView from '../components/MatchView';
import ConfirmAction from '../components/ConfirmAction';
import { choosePenaltyZone, createNewClubGameState, finishRoundMatch, GameProvider, getActiveMatchPlayers, getMatchTacticalSetup, getUpcomingCupFixture, loadGameState, MATCH_DURATION_MS, startRoundMatch, type GameState } from '../context/GameContext';
import { getSeasonFixtures, LEAGUES } from './leagues';
import { calculateASI, calculateSquadStrength, getCalibratedMatchPerformanceRating, getMatchPerformanceRating, getTeamSquad, getTeamSquadRecord, selectMatchSquad } from './players';
import { getCoachMatchBonus } from '../lib/coaches';
import { getMatchDayStage, MATCH_DAY_STATUS } from '../lib/matchDay';

const club=LEAGUES[3].teams[0];
const fresh=()=>createNewClubGameState(club);
const reload=(state:GameState)=>loadGameState(JSON.parse(JSON.stringify(state)))!;
const state=(week=1)=>{
  const players=getTeamSquadRecord(club);
  return loadGameState({...fresh(),week,budget:1000000000,squad:{clubId:club.id,players},startingLineup:[...new Set([...(['GK','DF','MF','FW'] as const).map(position=>Object.values(players).find(player=>player.position===position)!.id),...Object.keys(players)])].slice(0,11)})!;
};
const markup=(state:GameState, view:typeof App|typeof MatchView=MatchView)=>
  renderToStaticMarkup(createElement(GameProvider,{initialState:state,children:createElement(view)}));

describe('matchday navigation and polish',()=>{
  it('distinguishes an empty squad from an incomplete lineup and never offers kickoff below 4',()=>{
    assert.equal(getMatchDayStage(fresh()),'recruit');
    assert.equal(MATCH_DAY_STATUS.recruit.view,'transfers');
    const full=state(), unselected={...full,startingLineup:[]};
    assert.equal(getMatchDayStage(unselected),'lineup');
    assert.doesNotMatch(markup(unselected),/Gå til kampstart/);
    assert.match(markup(unselected),/Minimum 4 spillere krævet/);
    assert.equal(getMatchDayStage({...full,startingLineup:full.startingLineup.slice(0,3)}),'lineup');
    const onePerLine = (['GK','DF','MF','FW'] as const).map(position =>
      Object.values(full.squad.players).find(player => player.position === position)!.id);
    assert.equal(getMatchDayStage({...full,startingLineup:onePerLine}),'ready');
    assert.equal(getMatchDayStage({...full,startingLineup:onePerLine.slice(0,3).concat(onePerLine[0])}),'lineup');
  });
  it('K2 requires occupied tactical GK, DF, MF and FW slots, including alternate formations',()=>{
    const full=state(), fixture=getSeasonFixtures(club)[0];
    const players=(['GK','DF','MF','FW'] as const).map(pos=>Object.values(full.squad.players).find(p=>p.position===pos)!.id);
    const slots=Array(11).fill('') as string[];
    [0,1,5,9].forEach((index,i)=>{slots[index]=players[i];});
    const valid={...full,startingLineup:slots};
    assert.equal(getMatchDayStage(valid),'ready');
    assert.ok(startRoundMatch(valid,fixture.id,1000).pendingMatch);
    const wrong={...full,startingLineup:[...players]};
    assert.equal(getMatchDayStage(wrong),'lineup');
    assert.equal(startRoundMatch(wrong,fixture.id,1000).pendingMatch,null);
    const diamond={...full,formation:'4-1-2-1-2' as const,startingLineup:slots};
    assert.equal(getMatchDayStage(diamond),'ready');
    assert.ok(startRoundMatch(diamond,fixture.id,1000).pendingMatch);
  });
  it('enforces one player per line at league kickoff',()=>{
    const full=state();
    const squad=Object.values(full.squad.players);
    const onePerLine=(['GK','DF','MF','FW'] as const).map(position=>squad.find(player=>player.position===position)!.id);
    const fixture=getSeasonFixtures(club)[0];
    const valid={...full,startingLineup:onePerLine};
    assert.ok(startRoundMatch(valid,fixture.id,1000).pendingMatch,'four covered lines must start');
    for(const missing of ['GK','DF','MF','FW'] as const){
      const invalid=onePerLine.filter(id=>full.squad.players[id].position!==missing);
      const substitute=squad.find(player=>player.position!==missing&&!invalid.includes(player.id))!;
      const lineup=[...invalid,substitute.id];
      const candidate={...full,startingLineup:lineup};
      assert.equal(getMatchDayStage(candidate),'lineup');
      assert.ok(!startRoundMatch(candidate,fixture.id,1000).pendingMatch);
    }

  });

  it('K3 edge cases: validates IDs, ownership, duplicates, slots, persistence and cup kickoff',()=>{
    const full=state(), fixture=getSeasonFixtures(club)[0];
    const ids=(['GK','DF','MF','FW'] as const).map(position=>Object.values(full.squad.players).find(p=>p.position===position)!.id);
    const check=(lineup:unknown[],expected:string[],ready:boolean)=>{
      const candidate={...full,startingLineup:lineup as string[]};
      assert.deepEqual(getActiveMatchPlayers(candidate).map(p=>p.id),expected);
      assert.equal(getMatchDayStage(candidate)==='ready',ready);
      assert.equal(Boolean(startRoundMatch(candidate,fixture.id,1000).pendingMatch),ready);
    };
    const inconsistent={...full,squad:{...full.squad,players:{...full.squad.players,[ids[0]]:{...full.squad.players[ids[0]],id:'foreign-identity'}}}};
    assert.deepEqual(getActiveMatchPlayers(inconsistent).map(p=>p.id),getActiveMatchPlayers(full).map(p=>p.id).filter(id=>id!==ids[0])); // K3.11: reject mismatched record identity
    assert.equal(getMatchDayStage(inconsistent)==='ready',false);
    assert.equal(startRoundMatch(inconsistent,fixture.id,1000).pendingMatch,null);
    check(ids,ids,true); // K3.1
    check([ids[0],ids[0],...ids.slice(1)],[ids[0],...ids.slice(1)],true); // K3.2
    check([ids[0],'nonexistent-player',...ids.slice(1)],[ids[0],...ids.slice(1)],true); // K3.3
    check([ids[0],'other-club-player',...ids.slice(1)],[ids[0],...ids.slice(1)],true); // K3.4: absent from owned squad
    check([ids[0],'',...ids.slice(1)],[ids[0],...ids.slice(1)],true); // K3.5
    check([ids[0],42,null,...ids.slice(1)],[ids[0],...ids.slice(1)],true); // K3.6
    const extras=Object.keys(full.squad.players).filter(id=>!ids.includes(id));
    const twelve=[...ids,...extras].slice(0,12);
    assert.equal(getActiveMatchPlayers({...full,startingLineup:twelve}).length,11); // K3.7
    check([ids[0],ids[0],ids[1],ids[2],'nonexistent-player'],ids.slice(0,3),false); // K3.8
    const persisted=reload({...full,startingLineup:[ids[0],ids[0],...ids.slice(1)]});
    assert.deepEqual(getActiveMatchPlayers(persisted).map(p=>p.id),ids); // K3.9
    const third=state(3), leagueFixture=getSeasonFixtures(club)[2];
    const live=startRoundMatch(third,leagueFixture.id,1000);
    assert.ok(live.pendingMatch);
    const settled=reload(finishRoundMatch(live,live.pendingMatch!,1000+MATCH_DURATION_MS));
    const cup=getUpcomingCupFixture(settled);
    assert.ok(cup);
    const invalid={...settled,startingLineup:[ids[0],ids[0],ids[1],ids[2],'nonexistent-player']};
    assert.equal(getMatchDayStage(invalid),'cup-lineup');
    assert.equal(startRoundMatch(invalid,cup.id,2000).pendingMatch,null); // K3.10
  });
  it('verifies 4–11-player rating, ASI, line coverage, home advantage and coach bonus against the match setup',()=>{
    const full=state(), fixture=getSeasonFixtures(club)[0];
    const squad=Object.values(full.squad.players);
    const anchors=(['GK','DF','MF','FW'] as const).map(position=>squad.find(player=>player.position===position)!);
    const selected=[...anchors,...squad.filter(player=>!anchors.some(anchor=>anchor.id===player.id))].slice(0,11);
    const baseline=calculateSquadStrength(selectMatchSquad(getTeamSquad(club)));
    const ratings:number[]=[];
    for(let count=4;count<=11;count++){
      const players=selected.slice(0,count);
      const candidate={...full,startingLineup:players.map(player=>player.id)};
      const active=getActiveMatchPlayers(candidate);
      assert.equal(active.length,count);
      assert.equal(new Set(active.map(player=>player.id)).size,count);
      assert.ok((['GK','DF','MF','FW'] as const).every(position=>active.some(player=>player.position===position)));
      for(const player of active) assert.equal(player.asi,calculateASI(player.skills));
      const strength=calculateSquadStrength(active);
      const fullRating=getCalibratedMatchPerformanceRating(strength,baseline,club.baseRating,fixture.isHome);
      const factor=Math.pow(count/11,0.75);
      const expected=fullRating-Math.max(0,getMatchPerformanceRating(strength,false))*(1-factor);
      const setup=getMatchTacticalSetup(candidate,fixture);
      assert.ok(setup);
      const actual=fixture.isHome?setup.homeRating:setup.awayRating;
      assert.ok(Math.abs(actual-expected)<1e-8,`count ${count}: unexpected reduction factor`);
      assert.ok(Number.isFinite(actual),`count ${count}: non-finite rating`);
      assert.ok(Number.isFinite(setup.modifiers.homeRatingBonus??0));
      assert.ok(Number.isFinite(setup.modifiers.awayRatingBonus??0));
      ratings.push(actual);
      const coachBonus=getCoachMatchBonus(getMatchPerformanceRating(strength,false),5);
      assert.ok(coachBonus>=0&&Number.isFinite(coachBonus));
      const away=getMatchTacticalSetup(candidate,{...fixture,isHome:false});
      const home=getMatchTacticalSetup(candidate,{...fixture,isHome:true});
      assert.ok(away&&home);
      assert.ok(Math.abs(home.homeRating-away.awayRating-3)<1e-8,`count ${count}: home advantage`);
      const reloaded=reload(candidate);
      assert.deepEqual(getActiveMatchPlayers(reloaded).map(player=>player.id),active.map(player=>player.id));
    }
    assert.equal(ratings.length,8);
  });
  it('K5 compares actual 4–11-player probabilities and validates reduced-lineup handicap bounds',()=>{
    const full=state(), fixture=getSeasonFixtures(club)[0];
    const squad=Object.values(full.squad.players);
    const anchors=(['GK','DF','MF','FW'] as const).map(position=>squad.find(p=>p.position===position)!);
    const selected=[...anchors,...squad.filter(p=>!anchors.some(a=>a.id===p.id))].slice(0,11);
    const baseline=calculateSquadStrength(selectMatchSquad(getTeamSquad(club)));
    for(let count=4;count<=11;count++){
      const players=selected.slice(0,count);
      const setup=getMatchTacticalSetup({...full,startingLineup:players.map(p=>p.id)},fixture);
      assert.ok(setup);
      const strength=calculateSquadStrength(players);
      const fullRating=getCalibratedMatchPerformanceRating(strength,baseline,club.baseRating,fixture.isHome);
      const actual=fixture.isHome?setup.homeRating:setup.awayRating;
      const handicap=fullRating-actual;
      const maxHandicap=Math.max(0,getMatchPerformanceRating(strength,false));
      assert.ok(handicap>=-1e-8 && handicap<=maxHandicap+1e-8,`K5 count ${count}: handicap out of bounds`);
      assert.ok(Math.abs(handicap-maxHandicap*(1-Math.pow(count/11,0.75)))<1e-8);
      const {win,draw,loss}=setup.probabilities;
      assert.ok([win,draw,loss].every(p=>Number.isFinite(p)&&p>=0&&p<=1),`K5 count ${count}: invalid probability`);
      assert.ok(Math.abs(win+draw+loss-1)<1e-8,`K5 count ${count}: probabilities do not sum to 1`);
      if(count===11)assert.ok(Math.abs(handicap)<1e-8,'K5 full lineup must have no player-count handicap');
    }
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
