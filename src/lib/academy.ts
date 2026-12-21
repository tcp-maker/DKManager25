import { calculateASI, createPlayer, estimatePlayerValue, getDeterministicPlayerName, normalizePlayer, SKILL_KEYS } from '../data/players';
import { estimateWeeklySalary } from './economy';
import { agePlayerAtSeasonEnd } from './playerDevelopment';
import type { Player, PlayerRole } from '../types/player';
import { ACADEMY_CYCLE_WEEKS, ACADEMY_RULES, getCareerWeekIndex, normalizeAcademyLevel, RETIREMENT_AGE, type AcademyLevel } from './academyRules';

export interface AcademyCandidate {player:Player;intakeWeek:number}
export interface RetirementSummary {season:number;retiredPlayers:{id:string;name:string;age:number}[];marketReplacements:number}
export interface AcademyState {
  level:AcademyLevel;
  paidWeeks:number;
  levelSum:number;
  candidates:AcademyCandidate[];
  saleLocks:Record<string,number>;
  lastIntakeWeek:number|null;
  lastRetirement:RetirementSummary|null;
}
export const createAcademyState=():AcademyState=>({
  level:0,paidWeeks:0,levelSum:0,candidates:[],saleLocks:{},lastIntakeWeek:null,lastRetirement:null,
});
const isInteger=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value);
const ROLES: readonly PlayerRole[]=['goalkeeper','center-back','full-back','defensive-midfielder','central-midfielder','attacking-midfielder','winger','striker'];
const POSITIONS:Record<PlayerRole,Player['position']>={
  goalkeeper:'GK','center-back':'DF','full-back':'DF','defensive-midfielder':'MF','central-midfielder':'MF','attacking-midfielder':'MF',winger:'MF',striker:'FW',
};
const rngFor=(id:string)=>{
  let state=2166136261;
  for(const char of id) state=Math.imul(state^char.charCodeAt(0),16777619)>>>0;
  return ()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
};
const randomInt=(rng:()=>number,min:number,max:number)=>min+Math.floor(rng()*(max-min+1));
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));

/** Generate a distinct fictional player with an exact ASI in the funded range.
 * Role-specific skills are preserved relative to the generated role profile. */
export const createGeneratedYouth=(id:string,role:PlayerRole,age:number,targetAsi:number):Player=>{
  const rng=rngFor(id);
  const seed=createPlayer({id,name:getDeterministicPlayerName(id),age,position:POSITIONS[role],primaryRole:role,base:targetAsi});
  const skills={...seed.skills};
  for(const key of SKILL_KEYS) skills[key]=clamp(skills[key]+randomInt(rng,-4,4)+targetAsi-seed.asi,1,100);
  // Correct the small rounding deviation after skill clamps, so the public
  // ASI ranges are exact and the individual skills remain meaningful.
  let asi=calculateASI(skills);
  while(asi!==targetAsi){
    const direction=asi<targetAsi?1:-1;
    for(const key of SKILL_KEYS) skills[key]=clamp(skills[key]+direction,1,100);
    asi=calculateASI(skills);
  }
  const value=estimatePlayerValue({age,primaryRole:role,skills,asi});
  const salary=estimateWeeklySalary({age,primaryRole:role,asi,value});
  return normalizePlayer({id,name:seed.name,age,position:POSITIONS[role],primaryRole:role,secondaryRoles:[],skills,asi,value,salary,isForSale:false})!;
};

const normalizeRetirement=(raw:unknown):RetirementSummary|null=>{
  if(!raw||typeof raw!=='object')return null;
  const r=raw as Partial<RetirementSummary>;
  if(!isInteger(r.season)||r.season<1||!isInteger(r.marketReplacements)||r.marketReplacements<0||!Array.isArray(r.retiredPlayers))return null;
  return {season:r.season,marketReplacements:r.marketReplacements,retiredPlayers:r.retiredPlayers.filter(p=>p&&typeof p.id==='string'&&typeof p.name==='string'&&isInteger(p.age)&&p.age>=RETIREMENT_AGE)};
};

export const normalizeAcademyState=(raw:unknown,owned:Record<string,Player>,market:Record<string,Player>,careerWeek:number):AcademyState=>{
  const initial=createAcademyState();
  if(!raw||typeof raw!=='object')return initial;
  const a=raw as Partial<AcademyState>;
  const paidWeeks=isInteger(a.paidWeeks)&&a.paidWeeks>=0&&a.paidWeeks<ACADEMY_CYCLE_WEEKS&&a.paidWeeks<=careerWeek?a.paidWeeks:0;
  const levelSum=isInteger(a.levelSum)&&a.levelSum>=paidWeeks&&a.levelSum<=5*paidWeeks?a.levelSum:0;
  const saleLocks:Record<string,number>={};
  if(a.saleLocks&&typeof a.saleLocks==='object')for(const [id,until] of Object.entries(a.saleLocks)){
    if(Object.prototype.hasOwnProperty.call(owned,id)&&isInteger(until)&&until>careerWeek&&until<=careerWeek+ACADEMY_CYCLE_WEEKS)saleLocks[id]=until;
  }
  const candidates:AcademyCandidate[]=[];
  const seen=new Set([...Object.keys(owned),...Object.keys(market)]);
  if(Array.isArray(a.candidates)) for(const c of a.candidates){
    if(!c||!isInteger(c.intakeWeek)||c.intakeWeek<0||c.intakeWeek>careerWeek||careerWeek-c.intakeWeek>=ACADEMY_CYCLE_WEEKS)continue;
    const player=normalizePlayer(c.player);
    if(!player||!player.id.startsWith('academy-')||seen.has(player.id)||player.age<16||player.age>19||candidates.length>=3)continue;
    seen.add(player.id);
    candidates.push({player:{...player,isForSale:false,askingPrice:undefined},intakeWeek:c.intakeWeek});
  }
  const lastIntakeWeek=isInteger(a.lastIntakeWeek)&&a.lastIntakeWeek>=0&&a.lastIntakeWeek<=careerWeek?a.lastIntakeWeek:null;
  return {level:normalizeAcademyLevel(a.level),paidWeeks:levelSum>0?paidWeeks:0,levelSum,candidates,saleLocks,lastIntakeWeek,lastRetirement:normalizeRetirement(a.lastRetirement)};
};

export const getAcademySaleWeeksRemaining=(academy:AcademyState,id:string,season:number,week:number):number=>
  Math.max(0,(academy.saleLocks[id]??0)-getCareerWeekIndex(season,week));
export const getEffectiveAcademyLevel=(paidWeeks:number,levelSum:number):AcademyLevel=>
  paidWeeks>0?normalizeAcademyLevel(Math.floor(levelSum/paidWeeks)):0;

/** One academy cycle requires 22 settled paid weeks. Changing the level
 * affects only future payments; quality is the floor of the paid levels' mean.
 * Unsigned candidates expire after 22 game weeks, even if the academy is paused. */
export const settleAcademyWeek=(academy:AcademyState,clubId:string,completedWeeks:number,seasonFinished:boolean,careerFinished:boolean,
  owned:Record<string,Player>,market:Record<string,Player>):AcademyState=>{
  const saleLocks=Object.fromEntries(Object.entries(academy.saleLocks).filter(([id,until])=>until>completedWeeks&&Object.prototype.hasOwnProperty.call(owned,id)));
  const candidates=academy.candidates.filter(c=>completedWeeks-c.intakeWeek<ACADEMY_CYCLE_WEEKS)
    .map(c=>seasonFinished?{...c,player:agePlayerAtSeasonEnd(c.player)}:c);
  if(academy.level===0)return {...academy,candidates,saleLocks};
  const paidWeeks=academy.paidWeeks+1,levelSum=academy.levelSum+academy.level;
  if(paidWeeks<ACADEMY_CYCLE_WEEKS)return {...academy,candidates,saleLocks,paidWeeks,levelSum};
  if(careerFinished)return {...academy,candidates:[],saleLocks,paidWeeks:0,levelSum:0};
  const level=getEffectiveAcademyLevel(paidWeeks,levelSum),rule=ACADEMY_RULES[level];
  const occupied=new Set([...Object.keys(owned),...Object.keys(market),...candidates.map(c=>c.player.id)]);
  // One intake per completed cycle: old intake candidates have either expired or been signed.
  const nextCandidates:AcademyCandidate[]=[];
  for(let i=0;i<rule.talents;i++){
    let id=`academy-${clubId}-w${completedWeeks}-${i+1}`;
    while(occupied.has(id))id+='-new';
    occupied.add(id);
    const rng=rngFor(id);
    const role=ROLES[randomInt(rng,0,ROLES.length-1)];
    const age=randomInt(rng,16,18);
    const asi=randomInt(rng,rule.minAsi,rule.maxAsi);
    nextCandidates.push({player:createGeneratedYouth(id,role,age,asi),intakeWeek:completedWeeks});
  }
  return {...academy,paidWeeks:0,levelSum:0,candidates:nextCandidates,saleLocks,lastIntakeWeek:completedWeeks};
};

/** End-of-season retirement at age 40. Replenish the open market (not the
 * manager's squad) with one new player per retiree, keeping position diversity.
 * No replacements are created after the manager's final season. */
export const retireAndRenewPlayers=(owned:Record<string,Player>,market:Record<string,Player>,clubId:string,season:number,careerFinished:boolean)=>{
  const retiredOwned=Object.values(owned).filter(p=>p.age>=RETIREMENT_AGE);
  const retiredMarket=Object.values(market).filter(p=>p.age>=RETIREMENT_AGE&&!Object.prototype.hasOwnProperty.call(owned,p.id));
  const players=Object.fromEntries(Object.entries(owned).filter(([,p])=>p.age<RETIREMENT_AGE));
  const nextMarket=Object.fromEntries(Object.entries(market).filter(([id,p])=>p.age<RETIREMENT_AGE&&!Object.prototype.hasOwnProperty.call(owned,id)));
  const retired=[...retiredOwned,...retiredMarket].sort((a,b)=>a.id.localeCompare(b.id));
  if(!careerFinished)for(const [index,player] of retired.entries()){
    let id=`market-youth-${clubId}-s${season+1}-${index+1}`;
    while(Object.prototype.hasOwnProperty.call(nextMarket,id)||Object.prototype.hasOwnProperty.call(players,id))id+='-new';
    const rng=rngFor(id);
    nextMarket[id]=createGeneratedYouth(id,player.primaryRole,randomInt(rng,16,20),randomInt(rng,43,62));
  }
  return {players,market:nextMarket,summary:{season,retiredPlayers:retiredOwned.map(({id,name,age})=>({id,name,age})),marketReplacements:careerFinished?0:retired.length} satisfies RetirementSummary};
};
