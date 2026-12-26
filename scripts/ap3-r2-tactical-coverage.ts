import type {GameState} from '../src/context/GameContext';
import {hasPlayableStartingLineup} from '../src/context/GameContext';
import {getFormationSlots,getPositionFit,type Formation} from '../src/lib/formations';
import type {Player,PlayerPosition} from '../src/types/player';
import {MIN_MATCH_SQUAD_SIZE} from '../src/types/squads';

const chains:readonly PlayerPosition[]=['GK','DF','MF','FW'];
const fitRank={primary:0,secondary:1,position:2,'out-of-position':3} as const;
/** Test-manager only: preserve a legal recommended lineup exactly; repair an
 * uncovered tactical chain using spare players, or relocate from a surplus chain.
 * Never invent a player, double-use an ID, change the squad, or bypass the game. */
export function ensureTacticalCoverage(state:GameState,formation:Formation,recommended:readonly string[]):string[]{
  const slots=getFormationSlots(formation), players=state.squad.players;
  const validIds=new Set<string>();
  const lineup=slots.map((_,i)=>{
    const id=recommended[i];
    if(!id||players[id]?.id!==id||validIds.has(id))return '';
    validIds.add(id);return id;
  });
  const playable=()=>hasPlayableStartingLineup({...state,formation,startingLineup:lineup});
  if(playable())return lineup;
  const roster=Object.values(players).filter(p=>players[p.id]===p);
  if(roster.length<MIN_MATCH_SQUAD_SIZE)return lineup;
  const count=(chain:PlayerPosition)=>slots.filter((s,i)=>s.position===chain&&lineup[i]).length;
  for(const chain of chains){
    if(count(chain)>0)continue;
    const dest=slots.findIndex(s=>s.position===chain);
    const rank=(a:Player,b:Player)=>fitRank[getPositionFit(a,slots[dest])]-fitRank[getPositionFit(b,slots[dest])]||b.asi-a.asi||a.id.localeCompare(b.id);
    const spare=roster.filter(p=>!validIds.has(p.id)).sort(rank)[0];
    if(spare){lineup[dest]=spare.id;validIds.add(spare.id);continue;}
    const source=slots.map((s,i)=>({s,i,p:players[lineup[i]]})).filter(x=>x.p&&count(x.s.position)>1)
      .sort((a,b)=>rank(a.p,b.p)||a.i-b.i)[0];
    if(source){lineup[dest]=source.p.id;lineup[source.i]='';}
  }
  // When repairing, use any remaining owned players up to eleven rather than
  // artificially leaving an additional tactical performance deficit.
  for(const [i,slot] of slots.entries())if(!lineup[i]){
    const p=roster.filter(p=>!validIds.has(p.id)).sort((a,b)=>fitRank[getPositionFit(a,slot)]-fitRank[getPositionFit(b,slot)]||b.asi-a.asi||a.id.localeCompare(b.id))[0];
    if(p){lineup[i]=p.id;validIds.add(p.id);}
  }
  return lineup;
}
export function tacticalEvidence(state:GameState){
  const slots=getFormationSlots(state.formation),seen=new Set<string>();
  const covered=Object.fromEntries(chains.map(c=>[c,0])) as Record<PlayerPosition,number>;
  slots.forEach((s,i)=>{const id=state.startingLineup[i];if(id&&state.squad.players[id]?.id===id&&!seen.has(id)){seen.add(id);covered[s.position]++;}});
  return {playable:hasPlayableStartingLineup(state),starters:seen.size,chains:covered};
}
