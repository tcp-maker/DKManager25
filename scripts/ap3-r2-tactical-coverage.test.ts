import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createNewClubGameState,getCurrentFixture,startRoundMatch,type GameState} from '../src/context/GameContext';
import {LEAGUES} from '../src/data/leagues';
import {getTeamSquadRecord} from '../src/data/players';
import {getFormationSlots,recommendLineup} from '../src/lib/formations';
import type {Player} from '../src/types/player';
import {ensureTacticalCoverage,tacticalEvidence} from './ap3-r2-tactical-coverage';

const club=LEAGUES[3].teams[0], all=Object.values(getTeamSquadRecord(club));
const create=(players:Player[],startingLineup:string[]):GameState=>({...createNewClubGameState(club),formation:'4-4-2',squad:{clubId:club.id,players:Object.fromEntries(players.map(p=>[p.id,p]))},startingLineup});
const run=(state:GameState,playable:boolean)=>{
  const startingLineup=ensureTacticalCoverage(state,'4-4-2',state.startingLineup);
  const repaired={...state,startingLineup};
  const e=tacticalEvidence(repaired);
  assert.equal(e.playable,playable);
  assert.equal(new Set(startingLineup.filter(Boolean)).size,startingLineup.filter(Boolean).length);
  assert.ok(startingLineup.every(id=>!id||state.squad.players[id]?.id===id));
  const fixture=getCurrentFixture(repaired);assert.ok(fixture);
  assert.equal(Boolean(startRoundMatch(repaired,fixture.id,1000).pendingMatch),playable);
  return repaired;
};
test('B repair 1: four DF initially occupying only one chain are redistributed legally',()=>{
  const defenders=all.filter(p=>p.position==='DF').slice(0,4);assert.equal(defenders.length,4);
  const lineup=Array(11).fill('');[1,2,3,4].forEach((i,j)=>lineup[i]=defenders[j].id);
  const state=create(defenders,lineup);
  const result=run(state,true);
  assert.deepEqual(tacticalEvidence(result).chains,{GK:1,DF:1,MF:1,FW:1});
  assert.deepEqual(state.startingLineup,lineup);
});
test('B repair 2: legally recommended full XI is preserved exactly',()=>{
  const lineup=recommendLineup(all,'4-4-2');
  const state=create(all,lineup);assert.equal(tacticalEvidence(state).playable,true);
  assert.deepEqual(run(state,true).startingLineup,lineup);
});
test('B repair 3: cannot invent a fourth player, even with duplicates or foreign IDs',()=>{
  const players=all.slice(0,3);
  const state=create(players,[players[0].id,players[0].id,players[1].id,'foreign',players[2].id]);
  assert.equal(tacticalEvidence(run(state,false)).starters,3);
});
test('B repair 4: add missing chains from eligible reserves before relocating starters',()=>{
  const players=all.filter(p=>p.position==='DF').slice(0,5);
  const state=create(players,Array(11).fill(''));
  const r=run(state,true);assert.equal(tacticalEvidence(r).starters,5);
  const slots=getFormationSlots('4-4-2');assert.equal(slots.length,r.startingLineup.length);
});
