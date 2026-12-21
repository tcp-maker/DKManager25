import { calculateRoleScore, selectMatchSquad } from '../data/players';
import type { Player, PlayerPosition, PlayerRole } from '../types/player';
import type { TacticalPosition } from './tactics';

import { DEFAULT_FORMATION, MAX_FORMATION_RATING_BONUS, MIN_FORMATION_RATING_BONUS, type Formation } from './formationRules';
export * from './formationRules';

export interface FormationSlot {
  label:string;
  position:PlayerPosition;
  roles:readonly PlayerRole[];
  tacticalPosition:TacticalPosition;
}

const slot=(label:string,position:PlayerPosition,tacticalPosition:TacticalPosition,...roles:PlayerRole[]):FormationSlot =>
  ({label,position,tacticalPosition,roles});
const gk=slot('Målmand','GK','goalkeeper','goalkeeper');
const lb=slot('Venstre back','DF','wide-defense','full-back');
const rb=slot('Højre back','DF','wide-defense','full-back');
const cb=(index:number)=>slot('Centralt forsvar '+index,'DF','central-defense','center-back');
const lm=slot('Venstre fløj','MF','wide-midfield','winger');
const rm=slot('Højre fløj','MF','wide-midfield','winger');
const cm=(index:number)=>slot('Central midtbane '+index,'MF','central-midfield','central-midfielder','defensive-midfielder','attacking-midfielder');
const dm=(label:string)=>slot(label,'MF','central-midfield','defensive-midfielder');
const am=slot('Offensiv midtbane','MF','central-midfield','attacking-midfielder');
const st=(index:number)=>slot('Angreb '+index,'FW','forward','striker');
const wingBack=(side:string)=>slot(side+' wingback','MF','wide-defense','full-back','winger');
const wingForward=(side:string)=>slot(side+' kantangreb','FW','wide-midfield','winger');

interface FormationDefinition {
  rows:readonly (readonly FormationSlot[])[];
  description:string;
  /** Zero-sum allocation of defensive, midfield and attacking emphasis. */
  shape:readonly [number,number,number];
}
export const FORMATION_DEFINITIONS:Record<Formation,FormationDefinition>={
  '4-4-2':{rows:[[gk],[lb,cb(1),cb(2),rb],[lm,cm(1),cm(2),rm],[st(1),st(2)]],description:'Balanceret forsvar, midtbane og to angribere.',shape:[0,0,0]},
  '5-3-2':{rows:[[gk],[lb,cb(1),cb(2),cb(3),rb],[cm(1),dm('Defensiv midtbane'),cm(2)],[st(1),st(2)]],description:'Fem forsvarere styrker defensiven; færre spillere til at kontrollere midtbanen.',shape:[1.5,-.5,-1]},
  '3-5-2':{rows:[[gk],[cb(1),cb(2),cb(3)],[wingBack('Venstre'),cm(1),dm('Defensiv midtbane'),cm(2),wingBack('Højre')],[st(1),st(2)]],description:'Fem på midtbanen, med wingbacks og tre centrale forsvarere.',shape:[-.75,1.5,-.75]},
  '4-1-2-1-2':{rows:[[gk],[lb,cb(1),cb(2),rb],[dm('Defensiv midtbane')],[cm(1),cm(2)],[am],[st(1),st(2)]],description:'Diamant: central kontrol og to angribere, men færre naturlige fløje.',shape:[-.5,1,-.5]},
  '4-3-3':{rows:[[gk],[lb,cb(1),cb(2),rb],[cm(1),dm('Defensiv midtbane'),cm(2)],[wingForward('Venstre'),st(1),wingForward('Højre')]],description:'Bredt angreb med tre forreste spillere; mindre defensiv tyngde.',shape:[-1,-.5,1.5]},
  '4-2-3-1':{rows:[[gk],[lb,cb(1),cb(2),rb],[dm('Defensiv midtbane 1'),dm('Defensiv midtbane 2')],[lm,am,rm],[st(1)]],description:'To defensive midtbanespillere og tre bag en enlig angriber.',shape:[.25,.25,-.5]},
};
export const getFormationSlots=(formation:Formation)=>FORMATION_DEFINITIONS[formation].rows.flat();
export type PositionFit='primary'|'secondary'|'position'|'out-of-position';
export const FIT_LABELS:Record<PositionFit,string>={primary:'Primær rolle',secondary:'Sekundær rolle',position:'Samme kæde', 'out-of-position':'Ude af position'};
export const getPositionFit=(player:Player,position:FormationSlot):PositionFit =>
  position.roles.includes(player.primaryRole)?'primary':
  player.secondaryRoles.some(role=>position.roles.includes(role))?'secondary':
  player.position===position.position?'position':'out-of-position';

const penalties:Record<PositionFit,number>={primary:0,secondary:.25,position:.6,'out-of-position':1.2};
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));
/** Formation shifts never award a flat bonus. Relative strengths and the
 * opponent determine whether the trade-off helps. Role and skill penalties
 * are bounded, and only the assigned, active players contribute. */
export const getFormationRatingEffect=(formation:Formation,slots:readonly (Player|undefined)[],
  strength:{defense:number;midfield:number;attack:number},neutralDifference:number)=>{
  const positions=getFormationSlots(formation);
  const penalty=positions.reduce((total,position,index)=>{
    const player=slots[index];
    if(!player)return total+(position.position==='GK'?2.4:1);
    const fit=getPositionFit(player,position);
    if(fit==='primary')return total;
    // Do not reward raw skill twice: only penalize the loss in effectiveness
    // when the assigned job differs from the player's strongest normal role.
    const loss=Math.max(0,calculateRoleScore(player)-Math.max(...position.roles.map(role=>calculateRoleScore(player,role))));
    return total+penalties[fit]+Math.min(.4,loss/50)+((position.position==='GK'||player.position==='GK') ? .8 : 0);
  },0)/1.5;
  const [defense,midfield,attack]=FORMATION_DEFINITIONS[formation].shape;
  const coverage=slots.filter(Boolean).length/11;
  const matchup=(attack-defense)*clamp(neutralDifference/25,-1,1)*.35;
  const shapeFit=(defense*strength.defense+midfield*strength.midfield+attack*strength.attack)/35;
  const effect=clamp(matchup+shapeFit,-2,2)*coverage-penalty;
  return Math.round(clamp(effect,MIN_FORMATION_RATING_BONUS,MAX_FORMATION_RATING_BONUS)*100)/100||0;
};
export const getFormationAttackDefenseShift=(formation:Formation)=>{
  const [defense,,attack]=FORMATION_DEFINITIONS[formation].shape;
  return (attack-defense)*4;
};

/** Preserve the legacy 4-4-2 selection. Other shapes select by slot fit,
 * match priority and role-specific ability. A switch may pass only the
 * existing starters, so it never silently adds a reserve. */
export const recommendLineup=(players:Player[],formation:Formation=DEFAULT_FORMATION,preservePlayers=false):string[]=>{
  const positions=getFormationSlots(formation);
  const remaining=formation===DEFAULT_FORMATION&&!preservePlayers?[...selectMatchSquad(players)]:[...players].sort((a,b)=>
    (a.matchPriority??4)-(b.matchPriority??4)||b.asi-a.asi||a.name.localeCompare(b.name,'da-DK'));
  const lineup=positions.map(()=>'');
  const assign=(index:number,match:(player:Player)=>boolean)=>{
    if(lineup[index])return;
    const candidates=remaining.map((player,i)=>({player,i})).filter(({player})=>match(player));
    if(formation!==DEFAULT_FORMATION||preservePlayers)candidates.sort((a,b)=>
      (a.player.matchPriority??4)-(b.player.matchPriority??4)||
      Math.max(...positions[index].roles.map(role=>calculateRoleScore(b.player,role)))-
      Math.max(...positions[index].roles.map(role=>calculateRoleScore(a.player,role)))||a.i-b.i);
    if(candidates.length)lineup[index]=remaining.splice(candidates[0].i,1)[0].id;
  };
  const order=positions.map((position,index)=>({position,index}));
  if(formation!==DEFAULT_FORMATION||preservePlayers)order.sort((a,b)=>a.position.roles.length-b.position.roles.length||a.index-b.index);
  for(const fit of ['primary','secondary','position','out-of-position'] as const)
    order.forEach(({position,index})=>assign(index,player=>getPositionFit(player,position)===fit));
  return lineup;
};
