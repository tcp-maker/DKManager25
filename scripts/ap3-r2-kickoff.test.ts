import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createNewClubGameState,getActiveMatchPlayers,getCurrentFixture,hasPlayableStartingLineup,startRoundMatch,type GameState} from '../src/context/GameContext';
import {LEAGUES} from '../src/data/leagues';
import {getTeamSquadRecord} from '../src/data/players';
import {getFormationSlots,getPositionFit,getFormationRatingEffect,recommendLineup} from '../src/lib/formations';
import type {Player,PlayerPosition} from '../src/types/player';
import {referenceBelowEleven,referenceNaturalGateApplies,referenceMissingNaturalPositions} from './ap3-r2-policy.ts';

const positions:readonly PlayerPosition[]=['GK','DF','MF','FW'];
const club=LEAGUES[3].teams[0];
const all=Object.values(getTeamSquadRecord(club));
const pick=(position:PlayerPosition,except:Player[]=[])=>{
  const p=all.find(p=>p.position===position&&!except.some(q=>q.id===p.id));
  assert.ok(p,'fixture must contain '+position);return p;
};
const df=pick('DF'),mf=pick('MF'),fw=pick('FW'),extra=pick('DF',[df]),gk=pick('GK');
const slots=getFormationSlots('4-4-2');
const slotIndex=positions.map(pos=>slots.findIndex(slot=>slot.position===pos));
const build=(squad:Player[], anchors:Player[], fill=false):GameState=>{
  const startingLineup=Array(11).fill('') as string[];
  anchors.forEach((p,i)=>{startingLineup[slotIndex[i]]=p.id;});
  if(fill)for(const p of squad.filter(p=>!startingLineup.includes(p.id))){
    const i=startingLineup.indexOf('');if(i<0)break;startingLineup[i]=p.id;
  }
  return {...createNewClubGameState(club),formation:'4-4-2',squad:{clubId:club.id,players:Object.fromEntries(squad.map(p=>[p.id,p]))},startingLineup};
};
const kickoff=(s:GameState,expected:boolean)=>{
  const fixture=getCurrentFixture(s);assert.ok(fixture);
  assert.equal(hasPlayableStartingLineup(s),expected);
  assert.equal(Boolean(startRoundMatch(s,fixture.id,1000).pendingMatch),expected);
};

test('B.1 four distinct field players: all tactical lines occupied, including GK',()=>{
  const players=[extra,df,mf,fw];
  const s=build(players,players);
  assert.equal(referenceBelowEleven(players.length),true);
  assert.equal(referenceNaturalGateApplies(11),true);
  assert.deepEqual(referenceMissingNaturalPositions(positions,players),['GK']);
  assert.equal(getActiveMatchPlayers(s).length,4);
  assert.equal(getPositionFit(extra,slots[slotIndex[0]]),'out-of-position');
  kickoff(s,true);
});
test('B.2 4–11 distinct starters are valid, while old headcount gate rejects 4–10',()=>{
  const anchors=[gk,df,mf,fw];
  const pool=[...anchors,...all.filter(p=>!anchors.some(a=>a.id===p.id))];
  assert.ok(pool.length>=11);
  for(let n=4;n<=11;n++){
    const s=build(pool.slice(0,n),anchors,true);
    assert.equal(getActiveMatchPlayers(s).length,n);
    assert.equal(referenceBelowEleven(n),n<11);
    kickoff(s,true);
  }
});
test('B.3 13-player squad without natural GK can still kick off',()=>{
  const anchors=[extra,df,mf,fw];
  const pool=[...anchors,...all.filter(p=>p.position!=='GK'&&!anchors.some(a=>a.id===p.id))];
  assert.ok(pool.length>=11);
  const squad=pool.slice(0,13);
  assert.equal(referenceBelowEleven(squad.length),false);
  assert.deepEqual(referenceMissingNaturalPositions(positions,squad),['GK']);
  kickoff(build(squad,anchors,true),true);
});
test('B.4 ten players with no natural striker: occupied tactical FW is sufficient',()=>{
  const secondMF=pick('MF',[mf]);
  const anchors=[gk,df,mf,secondMF];
  const pool=[...anchors,...all.filter(p=>p.position!=='FW'&&!anchors.some(a=>a.id===p.id))];
  assert.ok(pool.length>=10);
  const squad=pool.slice(0,10);
  assert.equal(referenceBelowEleven(squad.length),true);
  assert.deepEqual(referenceMissingNaturalPositions(positions,squad),['FW']);
  kickoff(build(squad,anchors,true),true);
});
test('B.5 each missing chain, duplicate, foreign ID, and fewer than four distinct players are rejected',()=>{
  const base=build([extra,df,mf,fw],[extra,df,mf,fw]);
  for(const i of slotIndex){
    const startingLineup=[...base.startingLineup];startingLineup[i]='';
    kickoff({...base,startingLineup},false);
  }
  for(const id of [df.id,'nonexistent-player']){
    const startingLineup=[...base.startingLineup];startingLineup[slotIndex[0]]=id;
    kickoff({...base,startingLineup},false);
  }
});
test('B.6 goalkeeper fit penalty retained with full 4-4-2 formation',()=>{
  const lineup=recommendLineup(all,'4-4-2').map(id=>all.find(p=>p.id===id));
  assert.equal(lineup.filter(Boolean).length,11);
  const naturalGK=lineup[0];assert.ok(naturalGK && naturalGK.position==='GK');
  const field=all.find(p=>p.position!=='GK'&&!lineup.some(q=>q?.id===p.id)&&getPositionFit(p,slots[0])==='out-of-position');
  assert.ok(field,'fixture must contain a spare outfield player');
  const counterfactual=[...lineup];counterfactual[0]=field;
  const strength={defense:10,midfield:10,attack:10};
  assert.ok(getFormationRatingEffect('4-4-2',counterfactual,strength,0)<getFormationRatingEffect('4-4-2',lineup,strength,0));
});
