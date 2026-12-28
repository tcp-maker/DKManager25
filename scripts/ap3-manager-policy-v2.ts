/** AP3 isolated comparison policy, not the frozen reference or an accept classifier. */
import { getSeasonFixtures } from '../src/data/leagues';
import { hasPlayableStartingLineup, type GameState } from '../src/context/GameContext';
import { calculateLoanOffer, calculateSquadValue, estimateWeeklySalary, STADIUM_CAPACITY_STEPS, WEEKLY_INTEREST_RATE, type StadiumChangeDirection } from '../src/lib/economy';
import { getWeekForecast, getStadiumChangePreview } from '../src/lib/economyPreview';
import { applyLoanRepayment } from '../src/lib/loans';
import { RETIREMENT_AGE, type AcademyLevel } from '../src/lib/academyRules';
import { MAX_CAREER_SEASONS, isGameOver } from '../src/lib/career';
import { getFacilityUpgradeCost, TRAINING_FACILITY_COSTS, MEDICAL_FACILITY_COSTS } from '../src/lib/facilities';
import { recommendLineup } from '../src/lib/formations';
import type { Player, PlayerPosition } from '../src/types/player';
import { MAX_SQUAD_SIZE } from '../src/types/squads';
import { ensureTacticalCoverage } from './ap3-r2-tactical-coverage';

export const POLICY_ID = 'ap3-manager-policy-v2.4-XI-budget-envelope-draft';
export const profiles = {
  cautious: { target:11, reserve:3000000, coach:0, academy:0, facility:1, loan:false },
  balanced: { target:13, reserve:2000000, coach:2, academy:2, facility:2, loan:false },
  // Historical RV13 profile (6e598396, economy-stress.ts), restored in V2.
  balancedYouth: { target:14, reserve:500000, coach:0, academy:0, facility:1, loan:false },
  aggressive: { target:18, reserve:500000, coach:5, academy:5, facility:5, loan:true },
} as const;
export type Strategy = keyof typeof profiles;
export type StadiumPolicy = 'legacy'|'hold'|'expand'|'adapt';
export const positions = ['GK','DF','MF','FW'] as const;
export const lineupTargets: Record<PlayerPosition,number> = {GK:1,DF:4,MF:4,FW:2};
const price = (p: Player) => p.askingPrice ?? p.value;
// Preserve the previously defined youth age weights, inside V2's existing
// positional, retirement-cohort and prudent cash-projection priorities.
// Academy candidates have zero acquisition cost, as in the other V2 profiles.
export const recruitmentRank = (p:Player, strategy:Strategy, acquisitionCost=price(p)) => {
  if(strategy==='aggressive')return -p.asi;
  if(strategy==='cautious')return (acquisitionCost+22*estimateWeeklySalary(p))/Math.max(p.asi,1);
  const base=(acquisitionCost+11*estimateWeeklySalary(p))/Math.max(p.asi,1)**2;
  return strategy==='balancedYouth'?base*(p.age>=35?12:p.age>=30?3:p.age<23?0.85:1):base;
};

export type ManagerAction =
  | {kind:'buy'|'academy-sign'; id:string}
  | {kind:'loan'; amount:number}
  | {kind:'coach'; level:number}
  | {kind:'academy'; level:AcademyLevel}
  | {kind:'facility'; facility:'training'|'medical'}
  | {kind:'stadium'; direction:StadiumChangeDirection; seats:number};
type PoolEntry={player:Player;source:'market'|'academy';cost:number};
type ForecastChange={cost?:number; wageDelta?:number; candidate?:Player; candidates?:Player[]; loan?:number;
  operating?:NonNullable<Parameters<typeof getWeekForecast>[1]>; excludeId?:string; excludeIds?:ReadonlySet<string>; requiredImmediateReserve?:number};
type ReplacementPlan={cost:number|null; roles:Record<PlayerPosition,number>; candidates:{id:string;cost:number;position:PlayerPosition}[]};
export type CashProjection={
  openingCash:number; immediateCost:number; addedLoan:number; replacement:ReplacementPlan;
  rows:{weekIndex:number;venue:'home'|'away'|'unknown'; net:number;interest:number;principal:number;replacementCost:number|null;cash:number;projectedDebt:number}[];
  minimumCash:number; firstCash:number; endingCash:number; complete:boolean;
};
const owned = (s:GameState) => Object.values(s.squad.players).filter(p=>s.squad.players[p.id]===p);
const count = (players:readonly Player[], pos:PlayerPosition) => players.filter(p=>p.position===pos).length;
const deficits = (players:readonly Player[]) => Object.fromEntries(positions.map(pos=>[pos,Math.max(0,lineupTargets[pos]-count(players,pos))])) as Record<PlayerPosition,number>;
const totalDeficit = (x:Record<PlayerPosition,number>)=>positions.reduce((n,pos)=>n+x[pos],0);
const survives = (p:Player)=>p.age+1<RETIREMENT_AGE;
// Count simultaneous retirements over the remaining career, not just five years.
export const retirementPeak = (players:readonly Player[], remainingSeasons=MAX_CAREER_SEASONS) => {
  const cohorts = new Map<number,number>();
  for(const p of players){
    const year=RETIREMENT_AGE-p.age;
    if(year>=1&&year<=remainingSeasons)cohorts.set(year,(cohorts.get(year)??0)+1);
  }
  return Math.max(...cohorts.values(),0);
};
const remainingCareer = (s:GameState)=>Math.max(0,(MAX_CAREER_SEASONS-s.season)*22+23-s.week);

const poolFor = (s:GameState):PoolEntry[] => {
  const seen=new Set(Object.keys(s.squad.players));
  const result:PoolEntry[]=[];
  for(const entry of s.academy.candidates){
    const p=entry.player;
    if(seen.has(p.id)||s.transferMarket[p.id]) continue;
    seen.add(p.id);result.push({player:p,source:'academy',cost:0});
  }
  for(const p of Object.values(s.transferMarket)){
    if(seen.has(p.id)||s.transferMarket[p.id]?.id!==p.id||!Number.isFinite(price(p))||price(p)<0)continue;
    seen.add(p.id);result.push({player:p,source:'market',cost:price(p)});
  }
  return result;
};
interface Context {
  state:GameState; roster:Player[]; pool:PoolEntry[];
  venue:('home'|'away'|'unknown')[]; home:number; away:number;
  byRole:Record<PlayerPosition,PoolEntry[]>;
  sortedCost:PoolEntry[]; service:Map<number,{interest:number;principal:number;remaining:number}[]>; 
}
const contexts = new WeakMap<GameState,Context>();
const contextFor = (state:GameState):Context => {
  const existing=contexts.get(state);if(existing)return existing;
  const pool=poolFor(state), roster=owned(state), fixtures=getSeasonFixtures(state.selectedClub,state.leagueMembership);
  const known=new Map(fixtures.map(f=>[f.week,f.isHome]));
  const venue=Array.from({length:Math.min(22,remainingCareer(state))},(_,i)=>{
    const w=state.week+i;const k=w<=22?known.get(w):undefined;
    return k===undefined?'unknown':k?'home':'away';
  }) as Context['venue'];
  // No future actual match outcome, future promotion or cup prize is assumed.
  const ordinary={matchResult:'none' as const,cupRecord:undefined,principalRepayment:0,debt:0};
  const home=getWeekForecast(state,{...ordinary,isHome:true}).net;
  const away=getWeekForecast(state,{...ordinary,isHome:false}).net;
  const byRole=Object.fromEntries(positions.map(pos=>[pos,pool.filter(x=>x.player.position===pos&&survives(x.player))
    .sort((a,b)=>a.cost-b.cost||estimateWeeklySalary(a.player)-estimateWeeklySalary(b.player)||a.player.id.localeCompare(b.player.id))])) as Context['byRole'];
  const sortedCost=[...pool].sort((a,b)=>a.cost-b.cost||a.player.id.localeCompare(b.player.id));
  const ctx:Context={state,roster,pool,venue,home,away,byRole,sortedCost,service:new Map()};
  contexts.set(state,ctx);return ctx;
};
/** Identify only new natural-XI holes caused by the next mandatory retirement.
 * Current holes are handled by recruitment, not counted a second time as a future bill.
 * A known current market price is an estimate, never a guaranteed future offer. */
const replacementPlan = (ctx:Context,change:ForecastChange):ReplacementPlan=>{
  const players=change.candidates?[...ctx.roster,...change.candidates]:change.candidate?[...ctx.roster,change.candidate]:ctx.roster;
  const existing=deficits(players), after=deficits(players.filter(survives));
  const roles=Object.fromEntries(positions.map(pos=>[pos,Math.max(0,after[pos]-existing[pos])])) as Record<PlayerPosition,number>;
  if(ctx.state.season>=MAX_CAREER_SEASONS)return {cost:0,roles:{GK:0,DF:0,MF:0,FW:0},candidates:[]};
  const candidates:ReplacementPlan['candidates']=[];
  let unknown=false;
  for(const pos of positions){
    if(!roles[pos])continue;
    const known:PoolEntry[]=[];
    for(const entry of ctx.byRole[pos]){
      if(entry.player.id!==change.excludeId&&!change.excludeIds?.has(entry.player.id))known.push(entry);
      if(known.length===roles[pos])break;
    }
    if(known.length!==roles[pos])unknown=true;
    candidates.push(...known.map(x=>({id:x.player.id,cost:x.cost,position:pos})));
  }
  return {cost:unknown?null:candidates.reduce((n,x)=>n+x.cost,0),roles,candidates};
};
/** Forward-looking net flows at known current fixtures, then 11/22 average.
 * Loans use the product's actual amortization; interest/principal charged once.
 * Rollover is a budget estimate on known availability, not a fictional transfer.
 */
export function projectCash(state:GameState,change:ForecastChange={}):CashProjection{
  const c=contextFor(state),replacement=replacementPlan(c,change);
  const immediateCost=change.cost??0, addedLoan=change.loan??0;
  let cash=state.budget-immediateCost+addedLoan;
  let service=c.service.get(addedLoan);
  if(!service){
    let economy={...state.economy,debt:state.economy.debt+addedLoan,
      loanBalances:addedLoan>0?[...state.economy.loanBalances,{id:'ap3-preview-new-loan',principal:addedLoan,remaining:addedLoan}]:state.economy.loanBalances};
    service=c.venue.map(()=>{
      const repayment=applyLoanRepayment(economy);
      const item={interest:Math.round(economy.debt*WEEKLY_INTEREST_RATE),principal:repayment.amount,remaining:repayment.debt};
      economy={...economy,debt:repayment.debt,loanBalances:repayment.loanBalances,preferredWeeklyRepayment:repayment.preferredWeeklyRepayment};
      return item;
    });
    // The usual no-new-loan calculation is common to all candidates. Bounded
    // cache avoids retaining thousands of distinct hypothetical funding plans.
    if(c.service.size<64)c.service.set(addedLoan,service);
  }
  let home=c.home,away=c.away;
  if(change.operating){
    const ordinary={...change.operating,cupRecord:undefined,matchResult:'none' as const,debt:0,principalRepayment:0};
    home=getWeekForecast(state,{...ordinary,isHome:true}).net;
    away=getWeekForecast(state,{...ordinary,isHome:false}).net;
  }
  let minimumCash=cash;
  const rows:CashProjection['rows']=[];
  for(const [i,venue] of c.venue.entries()){
    const {principal,interest,remaining}=service[i];
    const net=(venue==='home'?home:venue==='away'?away:(home+away)/2)-(change.wageDelta??0)-principal-interest;
    const reserveAtRollover=state.season<MAX_CAREER_SEASONS&&state.week+i===22?replacement.cost:0;
    // Incomplete estimate is explicitly flagged, never presented as fully funded.
    cash+=net-(reserveAtRollover??0);minimumCash=Math.min(minimumCash,cash);
    rows.push({weekIndex:i+1,venue,net,interest,principal,replacementCost:reserveAtRollover,cash,projectedDebt:remaining});
  }
  return {openingCash:state.budget,immediateCost,addedLoan,replacement,rows,minimumCash,
    firstCash:rows[0]?.cash??cash,endingCash:cash,complete:replacement.cost!==null};
}
const projectionSummary=(p:CashProjection)=>({minimumCash:p.minimumCash,firstCash:p.firstCash,endingCash:p.endingCash,complete:p.complete,
  replacement:p.replacement,financeService:p.rows.reduce((n,r)=>n+r.principal+r.interest,0),weeks:p.rows.length});
export const isKickoffPossible=(state:GameState)=>{
  const lineup=ensureTacticalCoverage(state,state.formation,recommendLineup(owned(state),state.formation));
  return hasPlayableStartingLineup({...state,startingLineup:lineup});
};
type Stage='kickoff'|'renewal'|'natural-XI'|'profile-target';
const stages=(s:GameState,strategy:Strategy):Stage[]=>{
  const roster=owned(s);
  if(!isKickoffPossible(s))return ['kickoff'];
  const result:Stage[]=[];
  if(s.season<MAX_CAREER_SEASONS&&totalDeficit(deficits(roster.filter(survives)))>0)result.push('renewal');
  if(totalDeficit(deficits(roster))>0)result.push('natural-XI');
  if(roster.length<profiles[strategy].target)result.push('profile-target');
  return result;
};
const eligibleStage=(entry:PoolEntry,stage:Stage,ctx:Context)=>{
  const p=entry.player;
  if(stage==='renewal')return survives(p)&&deficits(ctx.roster.filter(survives))[p.position]>0;
  if(stage==='natural-XI')return deficits(ctx.roster)[p.position]>0;
  return true;
};
/** Ordinary prudent profiles require a budgeted natural XI before
 * discretionary quality purchases; youth and aggressive profiles unchanged. */
export const useCostFirst=(strategy:Strategy,roster:readonly Player[]) =>
  (strategy==='balanced'||strategy==='cautious')&&totalDeficit(deficits(roster))>0;
export const recruitCost=(p:Player,cost=price(p))=>cost+22*estimateWeeklySalary(p);
export const compareRecruit=(a:PoolEntry,b:PoolEntry,strategy:Strategy,stage:Stage,roster:Player[],remainingSeasons:number,costFirst=useCostFirst(strategy,roster))=>{
  const shortage=(p:Player)=>stage==='kickoff'?(count(roster,p.position)===0?0:1):0;
  const policyRank=(x:PoolEntry)=>recruitmentRank(x.player,strategy,x.cost);
  return shortage(a.player)-shortage(b.player)||
    (strategy==='aggressive'?0:retirementPeak([...roster,a.player],remainingSeasons)-retirementPeak([...roster,b.player],remainingSeasons))||
    (costFirst?recruitCost(a.player,a.cost)-recruitCost(b.player,b.cost):0)||
    policyRank(a)-policyRank(b)||a.player.id.localeCompare(b.player.id);
};
/** Quote a concrete, disjoint, position-complete XI using only current offers.
 * Treat all identified acquisitions/wages as immediate for a conservative
 * projection, including the retirement obligations of the entire quote.
 * This is a feasibility estimate, not a transfer execution or price guarantee. */
export function quoteXICompletion(s:GameState,entry:PoolEntry){
  const c=contextFor(s);
  const needed=deficits([...c.roster,entry.player]);
  if(c.roster.length+1+totalDeficit(needed)>MAX_SQUAD_SIZE)return null;
  const selected:PoolEntry[]=[entry];
  for(const pos of positions){
    if(needed[pos]===0)continue;
    const pool=c.pool.filter(x=>x.player.id!==entry.player.id&&x.player.position===pos)
      .sort((a,b)=>recruitCost(a.player,a.cost)-recruitCost(b.player,b.cost)||a.player.id.localeCompare(b.player.id));
    if(pool.length<needed[pos])return null;
    selected.push(...pool.slice(0,needed[pos]));
  }
  const ids=new Set(selected.map(x=>x.player.id));
  const cost=selected.reduce((sum,x)=>sum+x.cost,0);
  const wageDelta=selected.reduce((sum,x)=>sum+estimateWeeklySalary(x.player),0);
  const projection=projectCash(s,{cost,wageDelta,candidates:selected.map(x=>x.player),excludeIds:ids});
  return {players:selected.map(x=>({id:x.player.id,position:x.player.position,cost:x.cost,wage:estimateWeeklySalary(x.player)})),cost,wageDelta,projection};
}
const legalOffer=(s:GameState)=>s.economy.lastLoanWeekKey===`${s.season}-${s.week}`?0:
  calculateLoanOffer({cash:s.budget,debt:s.economy.debt,stadiumBookValue:s.economy.stadiumBookValue,squadValue:calculateSquadValue(s.squad.players)}).amount;
const decisionAllowed=(s:GameState, strategy:Strategy, p:CashProjection, emergency:boolean, requiredImmediateReserve=0)=>{
  if(s.budget+p.addedLoan<p.immediateCost+requiredImmediateReserve)return false;
  if(emergency)return true; // actual kickoff legality may consume reserve, never fabricate funds.
  if(!p.complete)return false;
  if(strategy!=='aggressive')return p.minimumCash>=profiles[strategy].reserve;
  // This is a risk-taking strategy, not an acceptance limit. Keep the existing
  // cash reserve for discretionary spending; explicitly record longer-term risk.
  return s.budget+p.addedLoan-p.immediateCost>=profiles.aggressive.reserve && p.firstCash>=0;
};
interface FinanceDecision{allowed:boolean;reason:string;loan:number;projection:CashProjection}
/** Minimum concrete funding needed for the action/next known settlement. Bank
 * service is part of the preview; never request the offer merely because it exists. */
const minimumLoan=(s:GameState,change:ForecastChange,minimumImmediate:number,requireNonnegativeFirst:boolean):number|null=>{
  const offer=legalOffer(s);
  const lower=Math.max(1,Math.ceil(minimumImmediate-s.budget));
  if(lower>offer)return null;
  const meets=(amount:number)=>{
    const p=projectCash(s,{...change,loan:amount});
    return s.budget+amount>=minimumImmediate&&(!requireNonnegativeFirst||p.firstCash>=0);
  };
  if(!requireNonnegativeFirst)return lower;
  if(!meets(offer))return null;
  let lo=lower,hi=offer;
  while(lo<hi){const mid=Math.floor((lo+hi)/2);if(meets(mid))hi=mid;else lo=mid+1;}
  // Exact product rounding is still checked at the chosen amount.
  return meets(lo)?lo:null;
};
export const assessAction=(s:GameState,strategy:Strategy,change:ForecastChange,emergency=false):FinanceDecision=>{
  const baseline=projectCash(s,change);
  if(decisionAllowed(s,strategy,baseline,emergency,change.requiredImmediateReserve))return {allowed:true,reason:baseline.minimumCash<0?'accepted-risk':'within-policy',loan:0,projection:baseline};
  const floor=emergency?(change.requiredImmediateReserve??0):profiles[strategy].reserve;
  const immediate=(change.cost??0)+floor;
  if(!emergency&&!profiles[strategy].loan)
    return {allowed:false,reason:'prudent-budget',loan:0,projection:baseline};
  if(!emergency&&!baseline.complete)
    return {allowed:false,reason:'unknown-replacement-obligation',loan:0,projection:baseline};
  const requirement=immediate>s.budget||(!emergency&&baseline.firstCash<0);
  const need=requirement?minimumLoan(s,change,immediate,!emergency):null;
  if(need===null)return {allowed:false,reason:requirement?'bank-limit-or-next-settlement':'forecast-or-immediate-budget',loan:0,projection:baseline};
  const financed=projectCash(s,{...change,loan:need});
  const allowed=decisionAllowed(s,strategy,financed,emergency,change.requiredImmediateReserve);
  return {allowed,reason:allowed?(financed.minimumCash<0?'specific-loan-risk':'specific-loan'):'loan-service-or-budget',loan:allowed?need:0,projection:financed};
};
export interface ManagerAdapter{getState:()=>GameState;execute:(a:ManagerAction)=>boolean;emit:(row:Record<string,unknown>)=>void}
export function manageWeek(adapter:ManagerAdapter,strategy:Strategy,stadiumPolicy:StadiumPolicy){
  const profile=profiles[strategy];
  const state=adapter.getState;
  const emit=(event:string,data:Record<string,unknown>)=>adapter.emit({kind:'AP3-manager-decision-v2',policyId:POLICY_ID,event,strategy,stadiumPolicy,season:state().season,week:state().week,...data});
  const execute=(action:ManagerAction,decision:FinanceDecision,change:ForecastChange,emergency=false)=>{
    const s=state();
    if(!decision.allowed){emit('rejected',{action,reason:decision.reason,cashBefore:s.budget,projection:projectionSummary(decision.projection)});return false;}
    if(decision.loan>0){
      const amount=decision.loan,before=state();
      const ok=adapter.execute({kind:'loan',amount});
      emit('loan',{amount,reason:decision.reason,offer:legalOffer(before),cashBefore:before.budget,cashAfter:state().budget,actualDebt:state().economy.debt,success:ok,projection:decision.projection});
      if(!ok)return false;
      const refreshed=assessAction(state(),strategy,change,emergency);
      if(!refreshed.allowed||refreshed.loan!==0){
        emit('post-loan-rejected',{action,reason:refreshed.reason,cashBefore:state().budget,projection:projectionSummary(refreshed.projection)});
        return false;
      }
    }
    const before=state(), ok=adapter.execute(action);
    emit('executed',{action,reason:decision.reason,emergency,cashBefore:before.budget,cashAfter:state().budget,success:ok,projection:decision.projection});
    return ok;
  };
  // No unbounded retries. Every pass is a different successful recruitment,
  // or a finite scan of currently available, individually screened candidates.
  let excludedStages=new Set<Stage>();
  for(let n=0;n<MAX_SQUAD_SIZE*4&&!isGameOver(state());n++){
    const s=state(),ctx=contextFor(s),stage=stages(s,strategy).find(x=>!excludedStages.has(x));
    if(!stage||ctx.roster.length>=MAX_SQUAD_SIZE)break;
    const emergency=stage==='kickoff';
    let candidates=ctx.pool.filter(x=>eligibleStage(x,stage,ctx)).sort((a,b)=>compareRecruit(a,b,strategy,stage,ctx.roster,MAX_CAREER_SEASONS-s.season,false));
    let envelope:'not-needed'|'funded-XI'|'unfunded-cost-first'='not-needed';
    let envelopeQuotes=0;
    const quotes=new Map<string,NonNullable<ReturnType<typeof quoteXICompletion>>>();
    if(useCostFirst(strategy,ctx.roster)){
      const feasible:PoolEntry[]=[];
      for(const entry of candidates){
        envelopeQuotes++;
        const quote=quoteXICompletion(s,entry);
        if(quote&&quote.projection.complete&&quote.projection.minimumCash>=profile.reserve){
          feasible.push(entry);quotes.set(entry.player.id,quote);
        }
      }
      if(feasible.length){candidates=feasible;envelope='funded-XI';}
      else {
        envelope='unfunded-cost-first';
        candidates.sort((a,b)=>compareRecruit(a,b,strategy,stage,ctx.roster,MAX_CAREER_SEASONS-s.season,true));
      }
    }
    let success=false,attempted=0;
    const rejected:Record<string,unknown>[]=[];
    const reasonCounts:Record<string,number>={};
    for(const entry of candidates){
      const p=entry.player;
      attempted++;
      const restNeeded=emergency?Math.max(0,3-ctx.roster.length):0;
      const rest:PoolEntry[]=[];
      if(restNeeded)for(const candidate of ctx.sortedCost){
        if(candidate.player.id!==p.id)rest.push(candidate);
        if(rest.length===restNeeded)break;
      }
      const remainingCost=rest.reduce((n,x)=>n+x.cost,0);
      const change={candidate:p,excludeId:p.id,cost:entry.cost,wageDelta:estimateWeeklySalary(p),requiredImmediateReserve:remainingCost};
      const decision=assessAction(state(),strategy,change,emergency);
      if(!decision.allowed){
        reasonCounts[decision.reason]=(reasonCounts[decision.reason]??0)+1;
        rejected.push({id:p.id,position:p.position,age:p.age,source:entry.source,price:entry.cost,wage:estimateWeeklySalary(p),reason:decision.reason,minimumCash:decision.projection.minimumCash,firstCash:decision.projection.firstCash,replacementCost:decision.projection.replacement.cost});
        continue;
      }
      const result=execute({kind:entry.source==='market'?'buy':'academy-sign',id:p.id},decision,change,emergency);
      if(result||state()!==s){
        const quote=quotes.get(p.id);
        if(quote)emit('XI-completion-quote',{selected:p.id,stage,totalCost:quote.cost,weeklyWages:quote.wageDelta,minimumCash:quote.projection.minimumCash,reserve:profile.reserve,players:quote.players});
        success=true;break;
      }
    }
    emit('recruitment-pass',{stage,envelope,envelopeQuotes,considered:candidates.length,attempted,rejected,reasonCounts,success,roster:owned(state()).length,cashBefore:s.budget,cash:state().budget,peakRetirementCohort:retirementPeak(owned(state()),MAX_CAREER_SEASONS-s.season),nextSeasonDeficits:deficits(owned(state()).filter(survives))});
    if(success)excludedStages=new Set();else excludedStages.add(stage);
  }
  if(isGameOver(state())||!isKickoffPossible(state())){
    const s=state();
    const available=contextFor(s).pool;
    emit('recovery-block',{bankrupt:s.economy.isBankrupt,cash:s.budget,debt:s.economy.debt,
      equity:getWeekForecast(s).equity,loanOffer:legalOffer(s),roster:owned(s).map(p=>({id:p.id,age:p.age,position:p.position})),
      availableAcademy:available.filter(x=>x.source==='academy').map(x=>x.player.id),
      availableMarket:available.filter(x=>x.source==='market').length,affordableMarket:available.filter(x=>x.source==='market'&&x.cost<=s.budget).length,
      classification:s.economy.isBankrupt?'product-bankruptcy':available.length===0?'no-candidate-visible':'unresolved-recovery-not-pass'});
    return;
  }
  // Personnel: evaluate actual recurring costs; reduce if currently unaffordable,
  // rather than forcing target staffing irrespective of the next cash obligations.
  for(const kind of ['coach','academy'] as const){
    const s=state(), cap=kind==='coach'?profile.coach:profile.academy;
    const current=kind==='coach'?s.coachLevel:s.academy.level;
    let chosen=false;
    for(let level=cap;level>=0;level--){
      const operating=kind==='coach'?{coachLevel:level}:{academyLevel:level as AcademyLevel};
      const d=assessAction(s,strategy,{operating});
      if(d.allowed||level===0){
        if(level!==current){
          const action:ManagerAction=kind==='coach'?{kind,level}:{kind,level:level as AcademyLevel};
          // A level-zero cost-reduction does not require the forecast itself to be solvent.
          const allowReduction=level<current;
          execute(action,allowReduction?{...d,allowed:true,loan:0,reason:'reduce-recurring-cost'}:d,{operating});
        }
        chosen=true;break;
      }
    }
    if(!chosen)emit('no-staff-choice',{kind,current});
  }
  // A concrete, imminent operating obligation may justify an aggressive loan.
  // Never borrow merely for an unquantified future opportunity.
  if(profile.loan){
    const s=state(),forecast=projectCash(s);
    if(forecast.firstCash<0){
      const amount=minimumLoan(s,{},0,true);
      if(amount!==null){
        const proposed=projectCash(s,{loan:amount});
        const ok=adapter.execute({kind:'loan',amount});
        emit('operating-loan',{amount,success:ok,cashBefore:s.budget,cashAfter:state().budget,actualDebt:state().economy.debt,projection:proposed});
      }else emit('operating-loan-rejected',{offer:legalOffer(s),projection:projectionSummary(forecast)});
    }
  }
  // Discretionary capital choices only once per season, after recruitment and personnel.
  if(state().week!==1)return;
  for(const [facility,costs] of [['training',TRAINING_FACILITY_COSTS],['medical',MEDICAL_FACILITY_COSTS]] as const){
    const s=state(),level=facility==='training'?s.trainingFacilityLevel:s.medicalFacilityLevel;
    const cost=getFacilityUpgradeCost(level,costs);
    if(level>=profile.facility||cost===null)continue;
    const operating=facility==='training'?{trainingFacilityLevel:level+1}:{medicalFacilityLevel:level+1};
    const change={cost,operating};
    execute({kind:'facility',facility},assessAction(s,strategy,change),change);
  }
  if(stadiumPolicy==='hold')return;
  const s=state(),remaining=remainingCareer(s);
  // Economy/H5/P10 retain the frozen 'legacy' *scenario label*. This comparison
  // policy uses expansion-only, rather than the old legacy 44-week rule.
  const directions:StadiumChangeDirection[]=stadiumPolicy==='adapt'?['reduce','expand']:['expand'];
  const options=directions.flatMap(direction=>STADIUM_CAPACITY_STEPS.flatMap(seats=>{
    const preview=getStadiumChangePreview(s,direction,seats);
    if(!preview)return [];
    const demandEligible=direction==='expand'?s.fanCount>s.stadiumCapacity:
      s.fanCount<s.stadiumCapacity/2 && preview.capacity>=Math.max(500,s.fanCount+500);
    // Compare using the same ordinary no-result forecast on BOTH sides.
    const before=getWeekForecast(s,{matchResult:'none',cupRecord:undefined});
    const after=getWeekForecast(s,{matchResult:'none',cupRecord:undefined,stadiumCapacity:preview.capacity,cash:preview.cash,stadiumBookValue:preview.stadiumBookValue});
    const marginal=after.averageWeekNet-before.averageWeekNet;
    const payback=marginal>0?Math.ceil(preview.change.cost/marginal):null;
    const decision=demandEligible&&payback!==null&&payback<=remaining?assessAction(s,strategy,{cost:preview.change.cost,operating:{stadiumCapacity:preview.capacity,stadiumBookValue:preview.stadiumBookValue}}):null;
    emit('stadium-option',{direction,seats,capacity:preview.capacity,cost:preview.change.cost,demand:s.fanCount,demandEligible,marginal,payback,remaining,allowed:decision?.allowed??false,projection:decision?projectionSummary(decision.projection):null});
    return decision?.allowed?[{direction,seats,decision,marginal,payback:payback!,cost:preview.change.cost,change:{cost:preview.change.cost,operating:{stadiumCapacity:preview.capacity,stadiumBookValue:preview.stadiumBookValue}}}]:[];
  }));
  options.sort((a,b)=>a.payback-b.payback||b.marginal-a.marginal||a.cost-b.cost||a.seats-b.seats);
  if(options.length){const p=options[0];execute({kind:'stadium',direction:p.direction,seats:p.seats},p.decision,p.change);}
}
