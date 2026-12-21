/** Compare old and uniform formation recommendations across every club.
 * Run: npx --yes tsx scripts/formation-audit.ts
 * Same squad, fixture ratings, mentality and optimal legal style;
 * only the 4-4-2 recommendation method changes. */
import assert from 'node:assert/strict';
import { LEAGUES,getSeasonFixtures } from '../src/data/leagues';
import { getTeamSquadRecord } from '../src/data/players';
import { createNewClubGameState,getMatchTacticalSetup,type GameState } from '../src/context/GameContext';
import { FORMATIONS,getFormationSlots,getPositionFit,recommendLineup } from '../src/lib/formations';
import { PLAY_STYLES } from '../src/lib/tactics';
import { recommendLegacy442 } from './legacy-lineup';

let betterLegacy=0,betterCurrent=0,equal=0,net=0,roleLegacy=0,roleCurrent=0,slots=0,changed=0;
const bestOld=Object.fromEntries(FORMATIONS.map(f=>[f,0])),bestCurrent={...bestOld};
for(const club of LEAGUES.flatMap(league=>league.teams)){
  const players=getTeamSquadRecord(club);
  const state:GameState={...createNewClubGameState(club),squad:{clubId:club.id,players}};
  const legacy=recommendLegacy442(Object.values(players)),current=recommendLineup(Object.values(players),'4-4-2');
  if(legacy.join('|')!==current.join('|'))changed++;
  for(const [i,position] of getFormationSlots('4-4-2').entries()){
    roleLegacy+=getPositionFit(players[legacy[i]],position)==='out-of-position'?1:0;
    roleCurrent+=getPositionFit(players[current[i]],position)==='out-of-position'?1:0;
    slots++;
  }
  for(const isHome of [true,false])for(const opponentRating of [40,65,90]){
    const fixture={...getSeasonFixtures(club).find(f=>f.isHome===isHome)!,opponentRating};
    const calc=(formation:typeof FORMATIONS[number],startingLineup:string[])=>Math.max(...PLAY_STYLES.map(style=>{
      const setup=getMatchTacticalSetup({...state,formation,startingLineup,tactics:{mentality:'normal',style}},fixture)!;
      return 3*setup.probabilities.win+setup.probabilities.draw;
    }));
    const oldPoints=calc('4-4-2',legacy),newPoints=calc('4-4-2',current);
    net+=newPoints-oldPoints;
    if(newPoints>oldPoints+1e-10)betterCurrent++;else if(oldPoints>newPoints+1e-10)betterLegacy++;else equal++;
    const scores=FORMATIONS.map(f=>{
      const current=f==='4-4-2'?newPoints:calc(f,recommendLineup(Object.values(players),f));
      return {f,legacy:f==='4-4-2'?oldPoints:current,current};
    });
    for(const key of ['legacy','current'] as const){
      const max=Math.max(...scores.map(score=>score[key]));
      const ties=scores.filter(score=>Math.abs(score[key]-max)<1e-10);
      for(const tie of ties)(key==='legacy'?bestOld:bestCurrent)[tie.f]+=1/ties.length;
    }
  }
}
assert.equal(betterLegacy+betterCurrent+equal,288);
assert.equal(slots,528);
console.log(JSON.stringify({betterLegacy,betterCurrent,equal,meanExpectedPointsDelta:net/288,roleLegacy,roleCurrent,slots,changed,bestOld,bestCurrent}));
