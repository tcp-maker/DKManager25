/** Reproduce the pre-6C 4-4-2 recommendation for a controlled benchmark only.
 * Never used in the live game or to change persisted manager selections. */
import { selectMatchSquad } from '../src/data/players';
import { getFormationSlots,getPositionFit } from '../src/lib/formations';
import type { Player } from '../src/types/player';

export const recommendLegacy442=(players:Player[]):string[]=>{
  const positions=getFormationSlots('4-4-2');
  const remaining=[...selectMatchSquad(players)];
  const lineup=positions.map(()=>'');
  for(const fit of ['primary','secondary','position','out-of-position'] as const){
    positions.forEach((position,index)=>{
      if(lineup[index])return;
      const playerIndex=remaining.findIndex(player=>getPositionFit(player,position)===fit);
      if(playerIndex>=0)lineup[index]=remaining.splice(playerIndex,1)[0].id;
    });
  }
  return lineup;
};
