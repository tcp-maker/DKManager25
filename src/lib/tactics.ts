import type { Player, SkillKey } from '../types/player';
import { isFormation, MIN_FORMATION_RATING_BONUS, MAX_FORMATION_RATING_BONUS, type Formation } from './formationRules';

export const MENTALITIES = ['defensive', 'normal', 'offensive'] as const;
export type Mentality = typeof MENTALITIES[number];
export const PLAY_STYLES = ['varied', 'wings', 'central', 'press', 'counter'] as const;
export type PlayStyle = typeof PLAY_STYLES[number];
type SpecialistStyle = Exclude<PlayStyle, 'varied'>;
export const PRESS_LEVELS = ['low','normal','high'] as const;
export const COUNTER_LEVELS = ['off','balanced','active'] as const;
export const CREATIVITY_LEVELS = ['disciplined','normal','creative'] as const;
export type PressLevel = typeof PRESS_LEVELS[number];
export type CounterLevel = typeof COUNTER_LEVELS[number];
export type CreativityLevel = typeof CREATIVITY_LEVELS[number];
export interface Tactics {
  mentality: Mentality;
  style: PlayStyle;
  press?: PressLevel;
  counter?: CounterLevel;
  creativity?: CreativityLevel;
}
export const normalizeTacticalInstructions = (tactics:Tactics) => ({
  press: PRESS_LEVELS.includes(tactics.press as PressLevel) ? tactics.press! : tactics.style==='press'?'high' as const:'normal' as const,
  counter: COUNTER_LEVELS.includes(tactics.counter as CounterLevel) ? tactics.counter! : tactics.style==='counter'?'active' as const:'balanced' as const,
  creativity: CREATIVITY_LEVELS.includes(tactics.creativity as CreativityLevel) ? tactics.creativity! : 'normal' as const,
});
/** Neutral instructions contribute zero; specializations trade rewards for risks.
 * The bounded bonus uses lineup suitability and does not award free strength. */
export const getInstructionRatingBonus = (tactics:Tactics,slots:readonly (Player|undefined)[],difference:number,positions:readonly TacticalPosition[]=TACTICAL_POSITIONS):number => {
  const {press,counter,creativity}=normalizeTacticalInstructions(tactics);
  const pressing=press==='normal'?0:getStyleRatingBonus('press',slots,difference,positions)*(press==='high'?1:-0.5);
  const countering=counter==='balanced'?0:getStyleRatingBonus('counter',slots,difference,positions)*(counter==='active'?1:-0.5);
  const creative=creativity==='normal'?0:getStyleRatingBonus('central',slots,difference,positions)*(creativity==='creative'?0.5:-0.25);
  return Math.round(clamp(pressing*0.5+countering*0.5+creative,-MAX_STYLE_RATING_BONUS,MAX_STYLE_RATING_BONUS)*100)/100;
};
export interface MatchTactics extends Tactics {
  styleRatingBonus: number;
  formation?: Formation;
  formationRatingBonus?: number;
  lineup?: string[];
}
export const DEFAULT_TACTICS: Tactics = { mentality: 'normal', style: 'varied' };
export const MAX_STYLE_RATING_BONUS = 4;
export const MAX_DRAW_SHIFT = 0.06;
export const MENTALITY_LABELS: Record<Mentality,string> = { defensive: 'Defensiv', normal: 'Normal', offensive: 'Offensiv' };
export const STYLE_LABELS: Record<PlayStyle,string> = { varied:'Varieret', wings:'Angreb fra fløjene', central:'Angreb fra midten', press:'Presspil', counter:'Kontraangreb' };
export const STYLE_DESCRIPTIONS: Record<PlayStyle,string> = {
  varied:'Ingen ekstra taktisk ratingeffekt.',
  wings:'Især backs og fløje: fløjspil, tempo og dribling; angriberne afslutter indlæggene.',
  central:'Især central midtbane og angreb: overblik, afleveringer og afslutninger.',
  press:'Forsvar, midtbane og angreb: udholdenhed, intelligens og erobring.',
  counter:'Hurtige fløje og angribere samt forsvar og midtbane, der kan erobre og spille hurtigt frem.',
};
export const MENTALITY_DESCRIPTIONS: Record<Mentality,string> = {
  defensive:'Søger at omsætte sejre og nederlag til uafgjorte.',
  normal:'Bevarer kampens normale risikoprofil.',
  offensive:'Mindre sandsynlighed for uafgjort; større chance for både sejr og nederlag.',
};
export const clamp = (value:number,min:number,max:number) => Math.min(max,Math.max(min,value));
export const isTactics = (value:unknown): value is Tactics => {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<Tactics>;
  return MENTALITIES.some(item=>item===candidate.mentality) && PLAY_STYLES.some(item=>item===candidate.style);
};
export const normalizeTactics = (value:unknown): Tactics => {
  if (!isTactics(value)) return {...DEFAULT_TACTICS};
  const instructions=normalizeTacticalInstructions(value);
  // Preserve the serialized shape of old saves and historic match snapshots.
  if (value.press===undefined && value.counter===undefined && value.creativity===undefined) {
    return {mentality:value.mentality,style:value.style};
  }
  return {mentality:value.mentality,style:value.style,...instructions};
};
export const normalizeMatchTactics = (value:unknown): MatchTactics|undefined => {
  if (!isTactics(value)) return undefined;
  const bonus = (value as Partial<MatchTactics>).styleRatingBonus;
  if (typeof bonus !== 'number' || !Number.isFinite(bonus) || Math.abs(bonus)>MAX_STYLE_RATING_BONUS || (value.style==='varied' && bonus!==0)) return undefined;
  const snapshot:MatchTactics={...normalizeTactics(value),styleRatingBonus:bonus};
  const candidate=value as Partial<MatchTactics>;
  if(isFormation(candidate.formation)){
    snapshot.formation=candidate.formation;
    const formationBonus=candidate.formationRatingBonus;
    if(typeof formationBonus==='number'&&Number.isFinite(formationBonus)&&formationBonus>=MIN_FORMATION_RATING_BONUS&&formationBonus<=MAX_FORMATION_RATING_BONUS)
      snapshot.formationRatingBonus=formationBonus;
    const lineup=candidate.lineup;
    if(Array.isArray(lineup)&&lineup.length===11&&lineup.every(id=>typeof id==='string'&&id.length<=128)&&
      new Set(lineup.filter(Boolean)).size===lineup.filter(Boolean).length) snapshot.lineup=[...lineup];
  }
  return snapshot;
};

export type TacticalPosition = 'goalkeeper'|'wide-defense'|'central-defense'|'wide-midfield'|'central-midfield'|'forward';
/** Legacy 4-4-2 default; active formation slots may override this order. */
export const TACTICAL_POSITIONS: readonly TacticalPosition[] = [
  'goalkeeper','wide-defense','central-defense','central-defense','wide-defense',
  'wide-midfield','central-midfield','central-midfield','wide-midfield','forward','forward',
];
export const TACTICAL_POSITION_LABELS = [
  'Målmand','Venstre back','Centralt forsvar 1','Centralt forsvar 2','Højre back',
  'Venstre fløj','Central midtbane 1','Central midtbane 2','Højre fløj','Angreb 1','Angreb 2',
] as const;
type Outfield = Exclude<TacticalPosition,'goalkeeper'>;
type FitRule = {weight:number;skills:readonly SkillKey[]};
const rule = (weight:number,...skills:SkillKey[]):FitRule => ({weight,skills});
const RULES: Record<SpecialistStyle,Record<Outfield,FitRule>> = {
  wings:{
    'wide-defense':rule(2,'wingPlay','pace','dribbling','passing'),
    'central-defense':rule(.4,'passing','vision','defending'),
    'wide-midfield':rule(3,'wingPlay','pace','dribbling'),
    'central-midfield':rule(.7,'passing','vision','midfieldPlay'),
    forward:rule(1.2,'finishing','heading','attackingPlay'),
  },
  central:{
    'wide-defense':rule(.5,'passing','vision','defending'),
    'central-defense':rule(1.1,'passing','vision','defending'),
    'wide-midfield':rule(.5,'passing','vision','dribbling'),
    'central-midfield':rule(3,'passing','vision','midfieldPlay','intelligence'),
    forward:rule(2,'finishing','attackingPlay','vision'),
  },
  press:{
    'wide-defense':rule(1.4,'stamina','intelligence','defending'),
    'central-defense':rule(1.5,'stamina','intelligence','defending'),
    'wide-midfield':rule(2,'stamina','intelligence','defending','pace'),
    'central-midfield':rule(2,'stamina','intelligence','defending'),
    forward:rule(1.7,'stamina','intelligence','pace','attackingPlay'),
  },
  counter:{
    'wide-defense':rule(1.4,'pace','defending','passing'),
    'central-defense':rule(1,'defending','vision','passing'),
    'wide-midfield':rule(2.1,'pace','dribbling','vision'),
    'central-midfield':rule(1.5,'vision','passing','pace'),
    forward:rule(3,'pace','finishing','attackingPlay'),
  },
};
const SPECIALIST_STYLES = ['wings','central','press','counter'] as const;
const average = (values:readonly number[]) => values.reduce((sum,value)=>sum+value,0)/values.length;
const getSkillFit = (player:Player, style:SpecialistStyle, position:Outfield) =>
  average(RULES[style][position].skills.map(skill=>player.skills[skill]));
/** Compare the chosen tactical skill mix to the same player's mean tactical skill
 * mix in the assigned slot. This does not re-award raw ASI. Only real starters
 * contribute; vacant slots add no fit and the goalkeeper gets no outfield bonus. */
export const getStyleRatingBonus = (style:PlayStyle,slots:readonly (Player|undefined)[],neutralRatingDifference:number,positions:readonly TacticalPosition[]=TACTICAL_POSITIONS):number => {
  if (style==='varied') return 0;
  let weighted=0,totalWeight=0,filledWeight=0;
  for (const [index,position] of positions.entries()) {
    if (position==='goalkeeper') continue;
    const player=slots[index],weight=RULES[style][position].weight;
    totalWeight+=weight;
    if (!player) continue;
    const fit=getSkillFit(player,style,position);
    const baseline=average(SPECIALIST_STYLES.map(other=>getSkillFit(player,other,position)));
    weighted+=(fit-baseline)*weight;
    filledWeight+=weight;
  }
  // Stronger sides can sustain pressing; underdogs benefit from countering.
  // Matchup is deliberately a small part (at most one rating point).
  const matchup = style==='press' ? clamp(neutralRatingDifference/20,-1,1)
    : style==='counter' ? clamp(-neutralRatingDifference/20,-1,1) : 0;
  const effect = weighted/totalWeight/3+matchup*filledWeight/totalWeight;
  return Math.round(clamp(effect,-MAX_STYLE_RATING_BONUS,MAX_STYLE_RATING_BONUS)*100)/100 || 0;
};

export interface ResultProbabilities {win:number;draw:number;loss:number}
/** Change draw risk by up to 6 percentage points. Transfer the probability
 * mass between draws and wins/losses according to the lineup's relative rating
 * and attack/defense balance. Both outcomes move in the same direction. */
export const applyMentality = (
  base:ResultProbabilities,mentality:Mentality,ratingDifference:number,attackDefenseBalance=0,
):ResultProbabilities => {
  if (mentality==='normal') return base;
  const winShare=clamp(.5+ratingDifference/80+clamp(attackDefenseBalance/100,-.15,.15),.15,.85);
  const lossShare=1-winShare;
  if (mentality==='offensive') {
    const shift=Math.min(MAX_DRAW_SHIFT,base.draw);
    return {win:base.win+shift*winShare,draw:base.draw-shift,loss:base.loss+shift*lossShare};
  }
  const shift=Math.min(MAX_DRAW_SHIFT,base.win/winShare,base.loss/lossShare);
  return {win:Math.max(0,base.win-shift*winShare),draw:base.draw+shift,loss:Math.max(0,base.loss-shift*lossShare)};
};
