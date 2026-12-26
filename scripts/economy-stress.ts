/**
 * Deterministic economy stress scenarios using the real GameProvider actions,
 * match probabilities, settlement, retirement, promotion and save/reload.
 * Run: npx --yes tsx scripts/economy-stress.ts [division-index 0..3] [strategy]
 * Optional third argument is a career-test seed (enables formation/tactics and real match playback/penalties).
 * Optional fourth argument limits the number of seasons for a quick smoke test.
 * Optional fifth argument "legacy442" reproduces the pre-6C lineup recommendation.
 * Outcomes are illustrative scenarios, not a population-wide statistical forecast.
 */
import assert from 'node:assert/strict';
import { referenceNeedsPosition, experimentNeedsPosition, referenceSustainablePurchase, experimentReserveOnly, referenceBelowEleven, referenceNaturalGateApplies, referenceMissingNaturalPositions } from './ap3-r2-policy';
import { isDeepStrictEqual } from 'node:util';
import { getHeapSpaceStatistics, getHeapStatistics } from 'node:v8';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createNewClubGameState, GameProvider, getCurrentFixture, getCurrentWeekMatch, getCurrentCupRecord, getUnsettledCupRecord, getMatchTacticalSetup, getUpcomingCupFixture, hasPlayableStartingLineup, loadGameState, MATCH_DURATION_MS, useGame, type GameState } from '../src/context/GameContext';
import { LEAGUES, simulateDetailedMatch, type ScheduledMatch } from '../src/data/leagues';
import { getRecommendedLineup } from '../src/components/MatchView';
import { recommendLegacy442 } from './legacy-lineup';
import { FORMATIONS, getFormationSlots, getPositionFit, type Formation } from '../src/lib/formations';
import { PLAY_STYLES, type Tactics } from '../src/lib/tactics';
import type { PenaltyZone } from '../src/lib/penalties';
import { getCupChampion } from '../src/data/cup';
import { calculateWeeklyOperationsCost, calculateLoanOffer, calculateSquadValue, calculatePeriodSummary, calculateSeasonSummary, estimateWeeklySalary, STADIUM_UPGRADE_COST } from '../src/lib/economy';
import { getAccountingEntries, getArchivedTransactionCount } from '../src/lib/economyHistory';
import { getStadiumUpgradePreview, getWeekForecast } from '../src/lib/economyPreview';
import { getFacilityUpgradeCost, MEDICAL_FACILITY_COSTS, TRAINING_FACILITY_COSTS } from '../src/lib/facilities';
import { isCareerComplete, isGameOver } from '../src/lib/career';
import { seededRandom } from '../src/lib/seededRandom';
import { decodeGameSave } from '../src/platform/saveCodec';
import { saveStoredGameState, loadStoredGameResult, loadStoredBackupResult, restoreStoredBackup, createInternalSnapshot, listVersionedSaves, deleteStoredGameState } from '../src/platform/storage';
import type { Player, PlayerPosition } from '../src/types/player';
import { MAX_SQUAD_SIZE, MIN_MATCH_SQUAD_SIZE } from '../src/types/squads';
import { ensureTacticalCoverage, tacticalEvidence } from './ap3-r2-tactical-coverage';

const profiles = {
  cautious: { target:11, reserve:3000000, coach:0, academy:0, facility:1, loan:false },
  balanced: { target:13, reserve:2000000, coach:2, academy:2, facility:2, loan:false },
  balancedYouth: { target:14, reserve:500000, coach:0, academy:0, facility:1, loan:false },
  aggressive: { target:18, reserve:500000, coach:5, academy:5, facility:5, loan:true },
} as const;
type Strategy=keyof typeof profiles;
const positions: readonly PlayerPosition[]=['GK','DF','MF','FW'];
const lineupTargets={GK:1,DF:4,MF:4,FW:2};
const storage = new Map<string, string>();
const SAVE_KEY = 'dkmanager25_gamestate';
let quotaRejectedWrites=0;
let primaryQuotaFailures=0;
let primaryWriteCompletions=0;
let stalePrimaryInjected=false;
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  getItem:(key:string)=>storage.get(key)??null,
  setItem:(key:string,value:string)=>{
    // Check total simulated storage usage across distinct keys.
    const totalBytes=[...storage.entries()].reduce((sum,[k,v])=>sum+(k===key?0:v.length*2),0)+value.length*2;
    if(totalBytes>5*1024*1024){
      quotaRejectedWrites++;
      if(key===SAVE_KEY)primaryQuotaFailures++;
      const error=new Error(`QuotaExceededError: ${key} exceeds simulated 5 MiB storage budget`);
      error.name='QuotaExceededError';
      throw error;
    }
    // Test-only fault: keep the previous valid primary bytes while pretending
    // the first changed primary write succeeded. Backup/history are untouched.
    if(key===SAVE_KEY && process.env.H1_INJECT_STALE_SAVE==='1' &&
        !stalePrimaryInjected && storage.has(key) && storage.get(key)!==value){
      stalePrimaryInjected=true;
      console.log('H1_INJECTED_STALE_PRIMARY');
      return;
    }
    storage.set(key,value);
    if(key===SAVE_KEY)primaryWriteCompletions++;
  },
  removeItem:(key:string)=>{storage.delete(key);},
}});
const getSaved=()=>storage.get(SAVE_KEY)??'';
const archiveFootprint=(state:GameState)=>{
  const sections:Record<string,unknown>={
    leagueMatches:state.leagueMatches,seasonHistory:state.seasonHistory,
    cupSeasons:state.cupSeasons,economyTransactions:state.economy.transactions,
    economyArchivedWeeks:state.economy.archivedWeeks,
    squad:state.squad,academy:state.academy,
  };
  const utf16MiB=Object.fromEntries(Object.entries(sections).map(([name,value])=>
    [name,Math.round(JSON.stringify(value).length*2/1048576*100)/100]));
  const total=JSON.stringify(state).length*2/1048576;
  return {totalStateUtf16MiB:Math.round(total*100)/100,sectionsUtf16MiB:utf16MiB};
};

let providerCaptures=0;
const capture=(state:GameState,observeStateCommit:(state:Readonly<GameState>)=>void)=>{
  providerCaptures++;
  let actions!: ReturnType<typeof useGame>;
  const Capture=()=>{actions=useGame();return null;};
  renderToStaticMarkup(createElement(GameProvider,{initialState:state,observeStateCommit,children:createElement(Capture)}));
  return actions;
};
const price=(p:Player)=>p.askingPrice??p.value;
const rank=(p:Player,strategy:Strategy)=>strategy==='cautious'
  ? (price(p)+22*estimateWeeklySalary(p))/Math.max(p.asi,1)
  : strategy==='balancedYouth' ? (price(p)+11*estimateWeeklySalary(p))/Math.max(p.asi,1)**2 * (p.age>=35?12:p.age>=30?3:p.age<23?0.85:1)
  : strategy==='balanced' ? (price(p)+11*estimateWeeklySalary(p))/Math.max(p.asi,1)**2 : -p.asi;

export function run(division:number,strategy:Strategy,careerSeed?:string,maxSeasons=20,legacy442=false,stadiumPolicy:'legacy'|'hold'|'expand'|'adapt'='legacy'){
  const careerMode=careerSeed!==undefined;
  const seedLabel=careerMode?`career-stress-v1:${careerSeed}`:'economic-stress-v1';
  const club=LEAGUES[division].teams[0],profile=profiles[strategy];
  const recoveryMode=process.env.AP3_RECOVERY_MODE??'reference';
  assert.ok(['reference','cost-reduction'].includes(recoveryMode));
  // Reference recruitment is a controlled comparison only; the candidate defaults to natural-gap priority.
  const r2Recruitment=process.env.AP3_R2_RECRUITMENT??'position';
  assert.ok(['reference','position'].includes(r2Recruitment));
  let recoveryWeeks=0;
  const initial=createNewClubGameState(club);
  storage.clear();storage.set(SAVE_KEY,JSON.stringify(initial));quotaRejectedWrites=0;primaryQuotaFailures=0;
  primaryWriteCompletions=0;stalePrimaryInjected=false;
  // This expected value originates from GameProvider's stateRef, independently
  // of the codec and storage. JSON semantics match the product's save contract.
  let expectedSave=JSON.stringify(initial);
  let committedSavePoints=0, verifiedCommittedSavePoints=0;
  const observe=(committed:Readonly<GameState>)=>{
    expectedSave=JSON.stringify(committed);
    committedSavePoints++;
  };
  const mount=(current:GameState)=>capture(current,observe);
  let actions=mount(initial),state=initial;
  let weeks=0,minCash=initial.budget,maxDebt=0,negativeWeeks=0,peakBytes=Buffer.byteLength(getSaved()),peakUtf16=getSaved().length*2,blocked=false;
  let loanTotal=0,interest=0,pokal=0,gate=0,operating=0,win=0,draw=0,loss=0;
  let lastSeason=0;
  let previousSettlementCash=initial.budget;
  let finalMatchSquad: number | null = null;
  let finalMatchContract:ReturnType<typeof tacticalEvidence>|null=null;
  const r2Balance={leagueKickoffs:0,cupKickoffs:0,belowElevenWeeks:0,naturalGapWeeks:0,minimumStarters:11,missingNaturalWeeks:{GK:0,DF:0,MF:0,FW:0},tacticalRepairMatches:0};
  let cupPlayed=0,shootouts=0,penaltyKicks=0,academySignings=0,retired=0,reloads=0,formationEffect=0,styleEffect=0,expectedPoints=0,expected442=0;
  let rolePenaltySlots=0,totalSlots=0;
  const shapeCounts=Object.fromEntries(FORMATIONS.map(f=>[f,0])) as Record<Formation,number>;
  const shapeBest=Object.fromEntries(FORMATIONS.map(f=>[f,0])) as Record<Formation,number>;
  const styleCounts=Object.fromEntries(PLAY_STYLES.map(style=>[style,0])) as Record<Tactics['style'],number>;
  const seed=seededRandom(`${seedLabel}:${club.id}`);
  Math.random=seed;
  let verifiedSavePoints=0;
  const sync=()=>{
    // A rejected initial write is recoverable when storage.ts removes optional
    // snapshots and retries. Verify the final active save, not transient errors.
    const raw=getSaved();
    assert.ok(raw,'active career save is missing');
    const loaded=loadStoredGameResult();
    if(loaded.status!=='valid')throw new Error('H1-T6: active save must decode at each synchronization');
    assert.ok(isDeepStrictEqual(loaded.state,JSON.parse(expectedSave)),
      'H1-T6 INDEPENDENT_STATE_MISMATCH: committed in-memory state differs from persisted primary');
    // Each observed action boundary must account for every successful primary
    // write. Fail rather than silently accepting unverified intermediate commits.
    assert.ok(committedSavePoints-verifiedCommittedSavePoints<=1,
      'H1-T6: multiple unverified GameProvider commits between synchronizations');
    assert.equal(primaryWriteCompletions,committedSavePoints,
      'H1-T6: committed state and successful primary-write counts differ');
    verifiedCommittedSavePoints=committedSavePoints;
    state=loaded.state as GameState;
    assert.ok(state && state.selectedClub,'active career save is invalid');
    verifiedSavePoints++;
    return state;
  };
  const action=(fn:()=>unknown)=>{const result=fn();sync();return result;};
  const loan=()=>{
    const available=calculateLoanOffer({cash:state.budget,debt:state.economy.debt,
      stadiumBookValue:state.economy.stadiumBookValue,squadValue:calculateSquadValue(state.squad.players)}).amount;
    if(available>0)action(()=>actions.takeLoan(available));
  };
  const economicDiagnosis=(reason:string)=>{
    const forecast=getWeekForecast(state);
    const players=Object.values(state.squad.players);
    const market=Object.values(state.transferMarket);
    const loanOffer=calculateLoanOffer({cash:state.budget,debt:state.economy.debt,
      stadiumBookValue:state.economy.stadiumBookValue,squadValue:calculateSquadValue(state.squad.players)}).amount;
    return {economicDiagnosis:true,reason,club:club.name,division,stadiumPolicy,strategy,
      season:state.season,week:state.week,cash:state.budget,debt:state.economy.debt,
      equity:forecast.equity,loanOffer,loansEnabledByTestProfile:profile.loan,
      reserveTarget:profile.reserve,weeklyNet:forecast.net,
      projectedCashAfterSettlement:forecast.cashAfterSettlement,
      weeklySquadWages:players.reduce((sum,p)=>sum+estimateWeeklySalary(p),0),
      squadSize:players.length,playersByPosition:Object.fromEntries(positions.map(pos=>
        [pos,players.filter(p=>p.position===pos).length])),
      playerAges:players.map(p=>({id:p.id,age:p.age,position:p.position})),
      marketSize:market.length,affordableMarket:market.filter(p=>price(p)<=state.budget).length,
      affordableUnder35:market.filter(p=>p.age<35&&price(p)<=state.budget).length,
      affordableAge35Plus:market.filter(p=>p.age>=35&&price(p)<=state.budget).length,
      minimumMarketPrice:market.length?Math.min(...market.map(price)):null,
      affordableByPosition:Object.fromEntries(positions.map(pos=>
        [pos,market.filter(p=>p.position===pos&&price(p)<=state.budget).length])),
      activeSaveUtf16MiB:Math.round(getSaved().length*2/1048576*100)/100,
      storageUtf16MiB:Math.round([...storage.values()].reduce((n,v)=>n+v.length*2,0)/1048576*100)/100,
      quotaRejectedWrites,primaryQuotaFailures,archiveFootprint:archiveFootprint(state)};
  };
  // Comparison-only affordability policy: recurring wages must fit actual
  // forecast income. This does not grant money or change gameplay rules.
  const sustainablePurchase=(candidate:Player)=>{
    if(strategy!=='balancedYouth'&&strategy!=='balanced')return true;
    const forecast=getWeekForecast(state);
    const wages=Object.values(state.squad.players).reduce((sum,p)=>sum+estimateWeeklySalary(p),0);
    return referenceSustainablePurchase({cash:state.budget,price:price(candidate),wages,
      candidateWage:estimateWeeklySalary(candidate),averageWeekIncome:forecast.averageWeekIncome,
      weeklyNet:forecast.net,headcount:Object.keys(state.squad.players).length,
      candidateAge:candidate.age,reserve:profile.reserve});
  };
  const buy=(candidate:Player)=>{
    if(!sustainablePurchase(candidate))return false;
    const result=action(()=>actions.addPlayer(candidate));return result===true;
  };
  // Read-only candidate-level evidence using the actual market and exact reference filters.
  const traceRecruitment=(phase:string,target:number)=>{
    if(process.env.AP3_R2_TRACE!=='1')return;
    const squad=Object.values(state.squad.players);
    const missing=referenceMissingNaturalPositions(positions,squad);
    if(!missing.length&&squad.length>=11)return;
    const forecast=getWeekForecast(state);
    const wages=squad.reduce((sum,p)=>sum+estimateWeeklySalary(p),0);
    const emergency=squad.length<11;
    const market=Object.values(state.transferMarket);
    const rows=market.filter(p=>missing.includes(p.position)||emergency).map(p=>{
      const evidence={cash:state.budget,price:price(p),wages,candidateWage:estimateWeeklySalary(p),
        averageWeekIncome:forecast.averageWeekIncome,weeklyNet:forecast.net,headcount:squad.length,
        candidateAge:p.age,reserve:profile.reserve};
      const ageAllowed=emergency||p.age<35;
      const priceAllowed=price(p)<=state.budget;
      const outerReserveAllowed=emergency||state.budget-price(p)>=profile.reserve;
      const standardWageAllowed=forecast.averageWeekIncome>0&&wages+evidence.candidateWage<=forecast.averageWeekIncome*.70;
      const reserveAllowed=state.budget-price(p)>=profile.reserve;
      const runwayRequired=26*Math.max(0,evidence.candidateWage-forecast.net);
      const runwayAllowed=state.budget-price(p)>=runwayRequired;
      const referenceAllowed=strategy!=='balanced'&&strategy!=='balancedYouth'||referenceSustainablePurchase(evidence);
      const eligible=ageAllowed&&priceAllowed&&outerReserveAllowed&&referenceAllowed;
      const reserveOnlyEligible=ageAllowed&&priceAllowed&&outerReserveAllowed&&experimentReserveOnly(evidence);
      return {id:p.id,position:p.position,age:p.age,price:price(p),wage:evidence.candidateWage,
        ageAllowed,priceAllowed,outerReserveAllowed,standardWageAllowed,reserveAllowed,runwayRequired,runwayAllowed,referenceAllowed,eligible,reserveOnlyEligible};
    });
    const loanOffer=calculateLoanOffer({cash:state.budget,debt:state.economy.debt,
      stadiumBookValue:state.economy.stadiumBookValue,squadValue:calculateSquadValue(state.squad.players)}).amount;
    const recommended=getRecommendedLineup(squad,state.formation);
    const summary={kind:'R2-candidate-summary-v1',phase,club:club.name,division,stadiumPolicy,strategy,seed:careerSeed??'no-career',
      season:state.season,week:state.week,headcount:squad.length,target,cash:state.budget,reserve:profile.reserve,
      wages,weeklyNet:forecast.net,averageWeekIncome:forecast.averageWeekIncome,
      naturalMissing:missing,loanOffer,loanTriggeredByProfile:profile.loan||state.budget<Math.min(...market.map(price)),
      recommendedPlayable:hasPlayableStartingLineup({...state,startingLineup:recommended}),
      byPosition:Object.fromEntries(positions.map(pos=>{
        const ps=rows.filter(p=>p.position===pos);
        const count=squad.filter(p=>p.position===pos).length;
        return [pos,{count,referencePositionGuard:referenceNeedsPosition(count,lineupTargets[pos],squad.length,target),
          considered:ps.length,priceAllowed:ps.filter(p=>p.priceAllowed).length,
          eligible:ps.filter(p=>p.eligible).length,eligibleWithoutReserve:ps.filter(p=>p.reserveOnlyEligible).length,
          reserveOnlyBlocked:ps.filter(p=>!p.eligible&&p.reserveOnlyEligible).length,
          runwayBlocked:ps.filter(p=>p.ageAllowed&&p.priceAllowed&&!p.standardWageAllowed&&!p.runwayAllowed).length,
          firstEligible:ps.find(p=>p.eligible)?.id??null,
          firstReserveOnly:ps.find(p=>!p.eligible&&p.reserveOnlyEligible)?.id??null}];
      }))};
    console.log(JSON.stringify(summary));
    console.log(JSON.stringify({kind:'R2-candidate-rows-v1',phase,club:club.name,season:state.season,week:state.week,rows}));
  };
  const fill=(target:number)=>{
    traceRecruitment('before-fill',target);
    // Fill real position gaps before extra reserves. Young players limit
    // short-term retirement costs. Never credit money or modify player data.
    const squad=()=>Object.values(state.squad.players);
    const count=(position:PlayerPosition)=>squad().filter(p=>p.position===position).length;
    const missingRole=()=>positions.some(position=>count(position)<lineupTargets[position]);
    const available=(emergency:boolean)=>Object.values(state.transferMarket)
      .filter(p=>(emergency||p.age<35)&&price(p)<=state.budget&&sustainablePurchase(p))
      // Youth comparison: establish an affordable playable XI before ranking
      // players by quality. Avoid spending the initial budget on ten costly
      // recruits and then being unable to afford the final required position.
      .sort((a,b)=>(strategy==='balancedYouth'||strategy==='balanced')&&squad().length<11
        ?price(a)-price(b)||estimateWeeklySalary(a)-estimateWeeklySalary(b)||a.id.localeCompare(b.id)
        :rank(a,strategy)-rank(b,strategy)||a.id.localeCompare(b.id));
    // Full natural-XI coverage is a recruitment quality target, not a kickoff requirement.
    // Prioritize an absent natural chain even at the headcount target, below the real cap.
    for(const position of positions){
      while((r2Recruitment==='reference'?referenceNeedsPosition(count(position),lineupTargets[position],squad().length,target):
        experimentNeedsPosition(count(position),lineupTargets[position],squad().length,target,MAX_SQUAD_SIZE))){
        const emergency=squad().length<11;
        const p=available(emergency).find(p=>p.position===position&&
          (emergency||state.budget-price(p)>=profile.reserve));
        if(!p||!buy(p))break;
      }
    }
    while(squad().length<target){
      const emergency=squad().length<11;
      const p=available(emergency).find(p=>emergency||state.budget-price(p)>=profile.reserve);
      if(!p||!buy(p))break;
    }
    // AP3 R1/R2 candidate fix: balanced uses sustainable youth recruitment.
    // The youth comparison strategy screens each affordable candidate for
    // recurring wages before ranking; a rejected expensive candidate must
    // never prevent trying a cheaper sustainable player.
    if(strategy==='balancedYouth'||strategy==='balanced'){
      const veterans=squad().filter(p=>p.age>=35).length;
      const desired=Math.min(20,Math.max(profile.target,profile.target+Math.min(veterans,6)));
      while(squad().length<desired){
        const p=available(false).find(p=>p.age<30&&state.budget-price(p)>=profile.reserve);
        if(!p||!buy(p))break;
      }
      if(division===3)console.log(JSON.stringify({lifecycleRecruitment:true,season:state.season,
        squadSize:squad().length,veterans,desired,cash:state.budget,reserve:profile.reserve}));
    }
    traceRecruitment('after-fill',target);
    // Preserve an explicit diagnostic for affordable but unfilled positions.
    if(squad().length>=11&&missingRole()&&state.budget>0&&target>=11){
      const gaps=Object.fromEntries(positions.map(position=>[position,
        Math.max(0,lineupTargets[position]-count(position))]));
      if(Object.values(gaps).some(Boolean))
        console.log(JSON.stringify({lineupPositionGaps:true,club:club.name,season:state.season,
          week:state.week,stadiumPolicy,gaps,squadSize:squad().length}));
    }
  };
  const prepareMatch=(fixture:ScheduledMatch)=>{
    const allowed:readonly Formation[]=strategy==='cautious'?['4-4-2','5-3-2','3-5-2','4-2-3-1']:
      strategy==='aggressive'?['4-3-3','4-2-3-1','4-1-2-1-2','3-5-2']:FORMATIONS;
    // Compare every shape and style using the same actual squad/opponent.
    // The strategy determines risk mentality and permissible shapes, not results.
    const mentality:Tactics['mentality']=strategy==='cautious'?'defensive':strategy==='aggressive'?'offensive':'normal';
    const alternatives=FORMATIONS.map(formation=>{
      const recommended=legacy442&&formation==='4-4-2'?recommendLegacy442(Object.values(state.squad.players)):getRecommendedLineup(Object.values(state.squad.players),formation);
      const startingLineup=ensureTacticalCoverage(state,formation,recommended);
      const repaired=JSON.stringify(startingLineup)!==JSON.stringify(recommended);
      const candidates=PLAY_STYLES.map(style=>{
        const tactics:Tactics={mentality,style};
        const setup=getMatchTacticalSetup({...state,formation,startingLineup,tactics},fixture)!;
        const points=setup.probabilities.win*3+setup.probabilities.draw;
        return {formation,startingLineup,tactics,points,setup,repaired};
      }).sort((a,b)=>b.points-a.points);
      return candidates[0];
    });
    const best=[...alternatives].sort((a,b)=>b.points-a.points)[0];
    const chosen=alternatives.filter(c=>allowed.includes(c.formation)).sort((a,b)=>b.points-a.points)[0];
    // Ties in the counterfactual best-shape count are shared, not assigned to 4-4-2 by ordering.
    const ties=alternatives.filter(c=>Math.abs(c.points-best.points)<1e-10);
    for(const tie of ties)shapeBest[tie.formation]+=1/ties.length;
    if(chosen.repaired)r2Balance.tacticalRepairMatches++;
    shapeCounts[chosen.formation]++;
    styleCounts[chosen.tactics.style]++;
    formationEffect+=chosen.setup.snapshot.formationRatingBonus??0;
    styleEffect+=chosen.setup.snapshot.styleRatingBonus;
    if(fixture.id===getCurrentFixture(state)?.id){
      expectedPoints+=chosen.points;
      expected442+=alternatives.find(c=>c.formation==='4-4-2')!.points;
    }
    getFormationSlots(chosen.formation).forEach((slot,index)=>{
      const player=state.squad.players[chosen.startingLineup[index]];
      totalSlots++;
      if(!player||getPositionFit(player,slot)==='out-of-position')rolePenaltySlots++;
    });
    if(chosen.formation!==state.formation)assert.equal(action(()=>actions.setFormation(chosen.formation)),null);
    if(JSON.stringify(chosen.startingLineup)!==JSON.stringify(state.startingLineup))
      action(()=>actions.setStartingLineup(chosen.startingLineup));
    if(chosen.tactics.mentality!==state.tactics.mentality||chosen.tactics.style!==state.tactics.style)
      assert.equal(action(()=>actions.setTactics(chosen.tactics)),null);
    assert.deepEqual(getMatchTacticalSetup(state,fixture)!.snapshot,chosen.setup.snapshot);
  };
  const play=(fixture:ScheduledMatch,isCup=false)=>{
    if(careerMode)prepareMatch(fixture);
    else{
      const recommended=legacy442?recommendLegacy442(Object.values(state.squad.players)):getRecommendedLineup(Object.values(state.squad.players),state.formation);
      const repaired=ensureTacticalCoverage(state,state.formation,recommended);
      if(JSON.stringify(repaired)!==JSON.stringify(recommended))r2Balance.tacticalRepairMatches++;
      // Keep the original league-action boundary in the non-career storage test.
      if(!isCup||JSON.stringify(repaired)!==JSON.stringify(state.startingLineup))action(()=>actions.setStartingLineup(repaired));
    }
    const contract=tacticalEvidence(state);
    assert.ok(contract.playable,`R2: actual formation is not playable: ${club.name} S${state.season} W${state.week}, ${JSON.stringify(contract)}`);
    assert.ok(contract.starters>=MIN_MATCH_SQUAD_SIZE && contract.starters<=11 && positions.every(p=>contract.chains[p]>0));
    r2Balance.minimumStarters=Math.min(r2Balance.minimumStarters,contract.starters);
    if(isCup)r2Balance.cupKickoffs++;else{
      r2Balance.leagueKickoffs++;
      const headcount=Object.keys(state.squad.players).length;
      const missing=referenceMissingNaturalPositions(positions,Object.values(state.squad.players));
      if(headcount<11)r2Balance.belowElevenWeeks++;
      if(missing.length){r2Balance.naturalGapWeeks++;for(const pos of missing)r2Balance.missingNaturalWeeks[pos]++;}
      if(state.week===1||headcount<11||missing.length)console.log(JSON.stringify({kind:'R2-match-contract-v1',season:state.season,week:state.week,club:club.name,headcount,naturalMissing:missing,contract,r2Recruitment}));
      if(state.season===maxSeasons&&state.week===22)finalMatchContract=contract;
    }
    if(!careerMode){
      const setup=getMatchTacticalSetup(state,fixture)!;
      const score=simulateDetailedMatch(setup.homeRating,setup.awayRating,
        fixture.isHome?club.name:fixture.opponent,fixture.isHome?fixture.opponent:club.name,
        seededRandom(`${seedLabel}:${club.id}:${state.season}:${fixture.id}`),setup.modifiers);
      const u=fixture.isHome?score.homeGoals:score.awayGoals,o=fixture.isHome?score.awayGoals:score.homeGoals;
      action(()=>actions.recordMatchResult(fixture,u,o,score.details));
      return u-o;
    }
    const setup=getMatchTacticalSetup(state,fixture)!;
    const originalNow=Date.now,originalRng=Math.random;
    let now=1000000+state.season*100000000+state.week*1000000+(isCup?500000:0);
    Date.now=()=>now;
    Math.random=seededRandom(`${seedLabel}:${club.id}:${state.season}:${fixture.id}`);
    try{
      // Diagnose the rejected kickoff without relaxing gameplay rules.
      const playable=hasPlayableStartingLineup(state);
      const starters=state.startingLineup.filter(id=>id&&state.squad.players[id]);
      assert.ok(playable,`unplayable lineup before kickoff: club=${club.name} division=${division} season=${state.season} week=${state.week} cup=${isCup} squad=${Object.keys(state.squad.players).length} starters=${starters.length} formation=${state.formation} cash=${state.budget} fixture=${fixture.id}`);
      assert.equal(action(()=>actions.startMatch(fixture.id)),true,`kickoff rejected despite playable lineup: club=${club.name} division=${division} season=${state.season} week=${state.week} cup=${isCup} fixture=${fixture.id}`);
      const pending=state.pendingMatch!;
      const record=pending.records.find(r=>r.isUserMatch)!;
      assert.deepEqual(record.tactics,setup.snapshot);
      assert.equal(action(()=>actions.startMatch(fixture.id)),false);
      // Exercise reload mid-match at every season's first fixture.
      if(!isCup&&state.week===1){
        const restored=loadGameState(decodeGameSave(getSaved()))!;
        assert.deepEqual(JSON.parse(JSON.stringify(restored.pendingMatch)),JSON.parse(JSON.stringify(pending)));
        actions=mount(restored);state=restored;
        reloads++;
      }
      // A speed change after the simulated end calls real finishRoundMatch.
      now+=MATCH_DURATION_MS*2+1;
      assert.equal(action(()=>actions.setMatchSpeed(1)),null);
      if(isCup){
        cupPlayed++;
        if(state.pendingMatch?.shootout){
          shootouts++;
          const rng=seededRandom(`${seedLabel}:penalties:${club.id}:${state.season}:${fixture.id}`);
          for(let n=0;state.pendingMatch?.shootout;n++){
            assert.ok(n<300,'shootout failed to conclude');
            const zone=(1+Math.floor(rng()*7)) as PenaltyZone;
            const turn=state.pendingMatch.shootout.length;
            action(()=>actions.choosePenaltyZone(zone,turn,fixture.id));
            penaltyKicks++;
          }
        }
        const committed=getCurrentCupRecord(state)!;
        assert.ok(committed&&committed.winnerId);
        assert.deepEqual(committed.tactics,record.tactics);
        assert.equal(committed.homeGoals,record.homeGoals);
        assert.equal(committed.awayGoals,record.awayGoals);
      }else{
        const committed=getCurrentWeekMatch(state)!;
        assert.ok(committed);
        assert.deepEqual(committed.tactics,record.tactics);
        assert.equal(committed.homeGoals,record.homeGoals);
        assert.equal(committed.awayGoals,record.awayGoals);
      }
      assert.equal(state.pendingMatch,null);
      return (record.homeGoals-record.awayGoals)*(fixture.isHome?1:-1);
    }finally{Date.now=originalNow;Math.random=originalRng;}
  };
  const economicCheckpoints: Array<Record<string,number|string|null>> = [];
  const liquidityDiagnostic = {negativeWithoutLoan:0,negativeWithLoan:0,negativeEquityWeeks:0,negativeCashPositiveEquityWeeks:0,maxConsecutiveNegative:0,negativeStreak:0,bankruptcyWeeks:0,negativeWithPositiveOperatingNet:0};
  const captureEconomicCheckpoint = (completedSeason:number) => {
    const forecast=getWeekForecast(state);
    const squad=Object.values(state.squad.players);
    const squadValue=calculateSquadValue(squad);
    const averagePlayerValue=squad.length?squadValue/squad.length:0;
    const weeklyRecurringIncome=forecast.averageWeekIncome;
    // Do not count loan principal as operating expenditure. Include interest and all recurring costs.
    const weeklyRecurringExpenses=forecast.expenses-forecast.principalRepayment-forecast.cupOperationsCost;
    const weeklySalary=forecast.wageBill+forecast.coachSalary;
    const averageWeekNet=weeklyRecurringIncome-weeklyRecurringExpenses;
    const market=Object.values(state.transferMarket);
    const affordableMarket=market.filter(player=>price(player)<=state.budget);
    const reserveAffordableMarket=market.filter(player=>price(player)<=Math.max(0,state.budget-profile.reserve));
    const marketPrices=market.map(price).sort((a,b)=>a-b);
    const missingLineupPositions=Object.fromEntries(positions.map(position=>[
      position,Math.max(0,lineupTargets[position]-squad.filter(player=>player.position===position).length),
    ]));
    const marketByPosition=Object.fromEntries(positions.map(position=>[
      position,market.filter(player=>player.position===position).length,
    ]));
    const affordableByPosition=Object.fromEntries(positions.map(position=>[
      position,reserveAffordableMarket.filter(player=>player.position===position).length,
    ]));
    const accounting=getAccountingEntries(state.economy);
    const total=(category:string)=>accounting.filter(entry=>entry.category===category).reduce((sum,entry)=>sum+entry.amount,0);
    const checkpoint={
      season:completedSeason,division:state.selectedClub?.league??'unknown',
      cash:state.budget,debt:state.economy.debt,equity:forecast.equity,
      squadValue,stadiumBookValue:state.economy.stadiumBookValue,
      squadSize:squad.length,averagePlayerValue:Math.round(averagePlayerValue),
      marketSize:market.length,marketAffordable:affordableMarket.length,
      marketReserveAffordable:reserveAffordableMarket.length,
      marketMedianPrice:marketPrices.length?marketPrices[Math.floor(marketPrices.length/2)]:null,
      marketMinPrice:marketPrices[0]??null,marketMaxPrice:marketPrices.at(-1)??null,
      marketByPosition:JSON.stringify(marketByPosition),
      marketAffordableByPosition:JSON.stringify(affordableByPosition),
      missingLineupPositions:JSON.stringify(missingLineupPositions),
      weeklyRecurringIncome,weeklyRecurringExpenses,weeklySalary,
      wageToIncomeRatio:weeklyRecurringIncome>0?Math.round(weeklySalary/weeklyRecurringIncome*1000)/1000:null,
      operatingMargin:weeklyRecurringIncome>0?Math.round(averageWeekNet/weeklyRecurringIncome*1000)/1000:null,
      cashRunwayWeeks:weeklyRecurringExpenses>0?Math.round(state.budget/weeklyRecurringExpenses*10)/10:null,
      affordableAveragePlayers:averagePlayerValue>0?Math.floor(Math.max(0,state.budget)/averagePlayerValue):null,
      affordableStadiumUpgrades:Math.floor(Math.max(0,state.budget)/STADIUM_UPGRADE_COST),
      cumulativeSponsorIncome:total('sponsor'),cumulativeMediaIncome:total('media_income'),
      cumulativeTicketIncome:total('ticket_sales'),cumulativeWages:total('wages'),
      cumulativeOperations:total('operations'),
    };
    economicCheckpoints.push(checkpoint);
    console.log(JSON.stringify({economicCheckpoint:true,club:club.name,strategy,...checkpoint}));
  };
  while(!isGameOver(state)&&state.season<=maxSeasons){
    const {season,week}=state,key=`${season}-${week}`;
    if(season!==lastSeason){
      // Release temporary decoded saves and React render allocations between seasons.
      // This is test-runner memory hygiene, not a change to the game's save format.
      if(typeof globalThis.gc==='function')globalThis.gc();
      lastSeason=season;
      // Real saved-state reload at each season boundary.
      const restored=loadGameState(decodeGameSave(getSaved()))!;
      assert.equal(restored.budget,state.budget);assert.deepEqual(restored.economy.archivedWeeks,state.economy.archivedWeeks);
      actions=mount(restored);state=restored;
      if(profile.loan&&state.economy.debt===0)loan();
      const academyBefore=Object.keys(state.squad.players).length;
      for(const candidate of [...state.academy.candidates].sort((a,b)=>b.player.asi-a.player.asi)){
        if(Object.keys(state.squad.players).length>=profile.target)break;
        if(action(()=>actions.signAcademyPlayer(candidate.player.id))===null)academySignings++;
      }
      console.log(JSON.stringify({academyTransitionAudit:true,club:club.name,division,season:state.season,strategy,
        before:academyBefore,after:Object.keys(state.squad.players).length,
        signed:Object.keys(state.squad.players).length-academyBefore}));
      // AP3-U2 diagnostics: distinguish manager purchasing decisions from
      // underlying retirement, market affordability and cash constraints.
      console.log(JSON.stringify({rosterAudit:true,phase:'before-fill',
        club:club.name,season:state.season,strategy,stadiumPolicy,
        cash:state.budget,squadSize:Object.keys(state.squad.players).length,
        squadByPosition:Object.fromEntries(positions.map(pos=>[pos,Object.values(state.squad.players).filter(p=>p.position===pos).length])),
        marketMinPrice:Math.min(...Object.values(state.transferMarket).map(price)),
        affordablePlayers:Object.values(state.transferMarket).filter(p=>price(p)<=state.budget).length}));
      {
        const market=Object.values(state.transferMarket);
        const snapshot=Object.values(state.squad.players);
        const affordable=market.filter(p=>price(p)<=state.budget);
        console.log(JSON.stringify({rootCauseAudit:true,phase:'pre-recruitment',
          season:state.season,stadiumPolicy,strategy,cash:state.budget,
          squadAges:snapshot.map(p=>({age:p.age,position:p.position,asi:p.asi,
            value:p.value,weeklySalary:estimateWeeklySalary(p)})),
          marketByAge:{under30:market.filter(p=>p.age<30).length,
            age30to34:market.filter(p=>p.age>=30&&p.age<35).length,
            age35plus:market.filter(p=>p.age>=35).length},
          affordableByAge:{under30:affordable.filter(p=>p.age<30).length,
            age30to34:affordable.filter(p=>p.age>=30&&p.age<35).length,
            age35plus:affordable.filter(p=>p.age>=35).length},
          cheapestByAge:Object.fromEntries(['under30','age30to34','age35plus'].map((bucket,i)=>{
            const eligible=market.filter(p=>i===0?p.age<30:i===1?p.age>=30&&p.age<35:p.age>=35);
            return [bucket,eligible.length?Math.min(...eligible.map(price)):null];
          }))}));
      }
      const recruitmentOpening={squad:Object.keys(state.squad.players).length,cash:state.budget};
      fill(profile.target);
      console.log(JSON.stringify({recruitmentOutcome:true,club:club.name,division,season:state.season,strategy,
        before:recruitmentOpening.squad,after:Object.keys(state.squad.players).length,
        cashBefore:recruitmentOpening.cash,cashAfter:state.budget,
        affordableAfter:Object.values(state.transferMarket).filter(p=>price(p)<=state.budget).length}));
      console.log(JSON.stringify({rosterAudit:true,phase:'after-fill',
        club:club.name,season:state.season,strategy,stadiumPolicy,
        cash:state.budget,squadSize:Object.keys(state.squad.players).length,
        squadByPosition:Object.fromEntries(positions.map(pos=>[pos,Object.values(state.squad.players).filter(p=>p.position===pos).length]))}));
      action(()=>actions.setCoachLevel(profile.coach));
      action(()=>actions.setAcademyLevel(profile.academy));
      for(const [which,costs] of [['training',TRAINING_FACILITY_COSTS],['medical',MEDICAL_FACILITY_COSTS]] as const){
        const level=which==='training'?state.trainingFacilityLevel:state.medicalFacilityLevel;
        const cost=getFacilityUpgradeCost(level,costs);
        if(level<profile.facility&&cost!==null&&state.budget-cost>=profile.reserve){
          actions=mount(state);
          action(()=>which==='training'?actions.upgradeTrainingFacility():actions.upgradeMedicalFacility());
        }
      }
      // AP3-U2: compare stadium decisions under identical career seeds.
      // 'legacy' preserves the existing AP2/AP3 career regression behavior.
      if(stadiumPolicy==='legacy'){
        const preview=getStadiumUpgradePreview(state);
        if(state.budget-STADIUM_UPGRADE_COST>=profile.reserve&&
          (strategy==='aggressive'&&state.stadiumCapacity<5500||state.fanCount>=state.stadiumCapacity&&preview.paybackWeeks!==null&&preview.paybackWeeks<=44)){
          actions=mount(state);action(()=>actions.upgradeStadium());
        }
      }else if(stadiumPolicy!=='hold'){
        const demand=state.fanCount;
        const capacity=state.stadiumCapacity;
        // Adapt: reduce surplus capacity when demand falls below half the seats.
        // Never sell seats for cash; the real action posts demolition and write-down.
        if(stadiumPolicy==='adapt'&&capacity-demand>=1000&&demand<capacity/2&&capacity>1000){
          const seats=([2500,2000,1500,1000,500] as const).find(step=>
            capacity-step>=Math.max(500,demand+500)&&state.budget-step*100>=profile.reserve);
          if(seats){actions=mount(state);assert.equal(action(()=>actions.changeStadium('reduce',seats)),null);}
        }else if(demand>capacity&&state.budget-500000>=profile.reserve){
          actions=mount(state);assert.equal(action(()=>actions.changeStadium('expand',500)),null);
        }
      }
    }
    if(isGameOver(state))break;
    if(recoveryMode==='cost-reduction'&&state.budget<0){
      const before=getWeekForecast(state);
      actions=mount(state);
      const coachResult=action(()=>actions.setCoachLevel(0));
      actions=mount(state);
      const academyResult=action(()=>actions.setAcademyLevel(0));
      actions=mount(state);
      const after=getWeekForecast(state);
      recoveryWeeks++;
      console.log(JSON.stringify({kind:'A2.1-recovery-action',season,week,coachResult,academyResult,beforeExpenses:before.expenses,afterExpenses:after.expenses,cash:state.budget}));
    }
    // Aim for an XI, but a failed recruitment target is not a kickoff rejection.
    // Actual match eligibility follows the four distinct players/four occupied chains rule.
    if(referenceBelowEleven(Object.keys(state.squad.players).length)){
      // Emergency liquidity is a legal in-game loan, not a simulator cash injection.
      // All profiles may use it only to avoid an unplayable squad.
      if(state.economy.lastLoanWeekKey!==key && (profile.loan||state.budget<Math.min(...Object.values(state.transferMarket).map(price))))loan();
      fill(11);
      if(Object.keys(state.squad.players).length<MIN_MATCH_SQUAD_SIZE){
        traceRecruitment('roster-block',11);
        console.log(JSON.stringify(economicDiagnosis('roster-shortage')));
        const market=Object.values(state.transferMarket);
        console.log(JSON.stringify({
          rosterBlock:true,club:club.name,division,stadiumPolicy,strategy,season,week,
          squadSize:Object.keys(state.squad.players).length,cash:state.budget,
          reserve:profile.reserve,marketSize:market.length,
          affordableMarket:market.filter(p=>price(p)<=state.budget).length,
          affordableByPosition:Object.fromEntries(positions.map(position=>[
            position,market.filter(p=>p.position===position&&price(p)<=state.budget).length,
          ])),
          missingByPosition:Object.fromEntries(positions.map(position=>[
            position,Math.max(0,lineupTargets[position]-Object.values(state.squad.players).filter(p=>p.position===position).length),
          ])),
        }));
        blocked=true;
        break;
      }
    }
    // Natural positions and full-XI numbers remain measurable quality targets, not
    // substitutes for the game's eligibility check. Record every deficit.
    const squadPlayers=Object.values(state.squad.players);
    const missing=referenceMissingNaturalPositions(positions,squadPlayers);
    if(missing.length||squadPlayers.length<11){
      const availablePlayers=Object.values(state.transferMarket).filter(p=>p.age<35&&price(p)<=state.budget);
      const oldGateWouldFail=referenceBelowEleven(squadPlayers.length)||
        (state.budget>0&&!state.economy.isBankrupt&&referenceNaturalGateApplies(availablePlayers.length)&&missing.length>0);
      if(week===1)console.log(JSON.stringify({kind:'R2-balance-observation-v1',club:club.name,season,week,headcount:squadPlayers.length,naturalMissing:missing,oldGateWouldFail,r2Recruitment}));
      if(week===1)traceRecruitment('balance-observation',profile.target);
    }
    const fixture=getCurrentFixture(state)!;
    assert.ok(fixture, key);
    const preMatchCash=state.budget;
    const difference=play(fixture);
    assert.ok(getCurrentWeekMatch(state),'R2: playable league kickoff must actually produce a recorded match');
    if(week===1||squadPlayers.length<11||missing.length)console.log(JSON.stringify({kind:'R2-match-played-v1',season,week,club:club.name,headcount:squadPlayers.length,cash:preMatchCash,naturalMissing:missing,contract:tacticalEvidence(state),r2Recruitment}));
    if(difference>0)win++;else if(difference===0)draw++;else loss++;
    const cup=getUpcomingCupFixture(state);
    if(cup)play(cup,true);
    if(season===maxSeasons && week===22) finalMatchSquad=Object.keys(state.squad.players).length;
    const forecast=getWeekForecast(state);
    // independent check, based on the observed league gate and the common reference capacity.
    const diagnosticCapacity=state.stadiumCapacity, diagnosticFans=state.fanCount;
    const diagnosticActualLeague=state.selectedClub?.league, diagnosticMedia=forecast.mediaIncome;
    const diagnosticFanGate=Math.min(diagnosticCapacity,diagnosticFans);
    const diagnosticBaseOp=calculateWeeklyOperationsCost(state.selectedClub,diagnosticFans,diagnosticCapacity);
    const diagnosticExtra=fixture.isHome?Math.max(0,diagnosticFanGate-500)*120:0;
    const diagnosticCupRecord=getCurrentCupRecord(state);
    assert.equal(getUnsettledCupRecord(state),diagnosticCupRecord,'cup already settled '+key);
    const diagnosticCupHome=Boolean(diagnosticCupRecord&&diagnosticCupRecord.isUserMatch&&diagnosticCupRecord.homeTeamId===club.id&&[diagnosticCupRecord.homeTeamId,diagnosticCupRecord.awayTeamId].includes(diagnosticCupRecord.winnerId)&&Number.isInteger(diagnosticCupRecord.round)&&diagnosticCupRecord.round>=0&&diagnosticCupRecord.round<6);
    const diagnosticCupGate=diagnosticCupHome?diagnosticFanGate:0;
    const diagnosticCupCharge=Math.max(0,diagnosticCupGate-500)*120;
    const diagnosticOpeningCash=state.budget;
    assert.equal(forecast.cupOperationsCost,diagnosticCupCharge,'cup marginal forecast '+key);
    assert.equal(forecast.cupTicketRevenue,diagnosticCupGate*150,'cup ticket forecast '+key);
    assert.equal(forecast.operationsCost,diagnosticBaseOp+diagnosticExtra,'R4 diagnostic charge / forecast mismatch '+key);
    const oldIds=Object.keys(state.squad.players);
    const sequence=state.economy.transactionSequence, openingDebt=state.economy.debt;
    assert.notEqual(actions.handleNextWeek(key),null,`settlement ${club.name} ${strategy} ${key}`);
    sync();
    assert.equal(action(()=>actions.handleNextWeek(key)),null);
    assert.equal(state.budget,forecast.cashAfterSettlement,`cash ${key}`);
    const entries=getAccountingEntries(state.economy,season,week);
    const weekSummary=calculatePeriodSummary(entries,season,week);
    assert.deepEqual(state.economy.lastWeekSummary,weekSummary);
    assert.equal(state.economy.transactionSequence,state.economy.transactions.length+getArchivedTransactionCount(state.economy.archivedWeeks));
    assert.equal(state.economy.debt,openingDebt-forecast.principalRepayment);
    const posted=state.economy.transactions.filter(t=>t.season===season&&t.week===week);
    assert.equal(posted.filter(t=>t.category==='wages').length,1);
    assert.equal(posted.filter(t=>t.category==='media_income').length,1);
    assert.equal(posted.filter(t=>t.category==='operations').length,1);
    assert.equal(posted.find(t=>t.category==='operations')?.amount,diagnosticBaseOp+diagnosticExtra,'R4 diagnostic actual charge mismatch '+key);
    assert.equal(posted.find(t=>t.category==='media_income')?.amount,diagnosticMedia,'media actual weekly posting mismatch '+key);
    const diagnosticCupExpenses=posted.filter(t=>t.category==='cup_operations'),diagnosticCupTickets=posted.filter(t=>t.category==='cup_ticket_sales');
    assert.equal(diagnosticCupExpenses.length,Number(diagnosticCupHome));
    assert.equal(diagnosticCupTickets.length,Number(diagnosticCupHome));
    assert.ok(diagnosticCupExpenses.every(t=>t.type==='expense'&&t.amount===diagnosticCupCharge));
    assert.ok(diagnosticCupTickets.every(t=>t.type==='income'&&t.amount===diagnosticCupGate*150));
    console.log(JSON.stringify({kind:'AP3-R4-cup-scope-charge-v1',season,week,club:club.name,clubId:club.id,leagueHome:fixture.isHome,
       fans:diagnosticFans,capacity:diagnosticCapacity,referenceCapacity:500,fee:120,record:diagnosticCupRecord?{fixtureId:diagnosticCupRecord.fixtureId,season:diagnosticCupRecord.season,week:diagnosticCupRecord.week,round:diagnosticCupRecord.round,homeTeamId:diagnosticCupRecord.homeTeamId,awayTeamId:diagnosticCupRecord.awayTeamId,winnerId:diagnosticCupRecord.winnerId,isUserMatch:diagnosticCupRecord.isUserMatch}:null,cupHome:diagnosticCupHome,
       attendance:diagnosticCupGate,charge:diagnosticCupCharge,ticketRevenue:diagnosticCupGate*150,postedCount:diagnosticCupExpenses.length,
       postedCharge:diagnosticCupExpenses.reduce((n,t)=>n+t.amount,0),ticketCount:diagnosticCupTickets.length,postedTickets:diagnosticCupTickets.reduce((n,t)=>n+t.amount,0),
       beforeCash:diagnosticOpeningCash,afterCash:state.budget,forecastNet:forecast.net}));
    console.log(JSON.stringify({kind:'AP3-R4-dynamic-charge-v1',mode:'A120',season,week,club:club.name,home:fixture.isHome,
       fans:diagnosticFans,capacity:diagnosticCapacity,referenceCapacity:500,foundingCapacity:initial.stadiumCapacity,attendance:fixture.isHome?diagnosticFanGate:0,
       fee:120,variant:"5A",actualLeague:diagnosticActualLeague,media:diagnosticMedia,baselineOperations:diagnosticBaseOp,extra:diagnosticExtra,posted:posted.find(t=>t.category==='operations')?.amount}));
    assert.ok(state.economy.transactionSequence>sequence);
    // Forecast operating income/expenses including interest, excluding principal and transfer cash.
    operating+=forecast.net+forecast.principalRepayment;
    weeks++;minCash=Math.min(minCash,state.budget);maxDebt=Math.max(maxDebt,state.economy.debt);
    if(state.budget<0){
      negativeWeeks++;
      liquidityDiagnostic.negativeStreak++;
      liquidityDiagnostic.maxConsecutiveNegative=Math.max(liquidityDiagnostic.maxConsecutiveNegative,liquidityDiagnostic.negativeStreak);
      if(state.economy.debt===0)liquidityDiagnostic.negativeWithoutLoan++;else liquidityDiagnostic.negativeWithLoan++;
      if(forecast.net+forecast.principalRepayment>0)liquidityDiagnostic.negativeWithPositiveOperatingNet++;
    }else liquidityDiagnostic.negativeStreak=0;
    const diagnosticEquity=state.budget+calculateSquadValue(state.squad.players)+state.economy.stadiumBookValue-state.economy.debt;
    if(diagnosticEquity<0)liquidityDiagnostic.negativeEquityWeeks++;
    if(state.budget<0 && diagnosticEquity>0)liquidityDiagnostic.negativeCashPositiveEquityWeeks++;
    if(state.economy.isBankrupt)liquidityDiagnostic.bankruptcyWeeks++;
    assert.equal(liquidityDiagnostic.negativeWithoutLoan+liquidityDiagnostic.negativeWithLoan,negativeWeeks,'A2-D1: negative cash classification');
    if(state.budget<0 || state.economy.isBankrupt) console.log(JSON.stringify({diagnostic:'A2-D1',club:club.name,strategy,season,week,cash:state.budget,debt:state.economy.debt,equity:diagnosticEquity,bankrupt:state.economy.isBankrupt,crisisWeeks:state.economy.consecutiveCrisisWeeks,boardStatus:state.economy.boardStatus,openingDebt,principal:forecast.principalRepayment,operatingNet:forecast.net+forecast.principalRepayment}));
    peakBytes=Math.max(peakBytes,Buffer.byteLength(getSaved()));peakUtf16=Math.max(peakUtf16,getSaved().length*2);
    if(week===22 && [1,5,10,15,20].includes(season)) console.log(JSON.stringify(economicDiagnosis('season-checkpoint')));
    if(week===22||isGameOver(state)){
      const retiredThisSettlement=oldIds.filter(id=>!state.squad.players[id]).length;
      retired+=retiredThisSettlement;
      if(week===22||retiredThisSettlement>0||Object.keys(state.squad.players).length<11)
        console.log(JSON.stringify({retirementAudit:true,club:club.name,division,strategy,
          season,week,before:oldIds.length,after:Object.keys(state.squad.players).length,
          retired:retiredThisSettlement,cash:state.budget}));
      assert.equal(new Set(Object.values(state.leagueMembership).flat()).size,48);
      assert.ok(Object.values(state.leagueMembership).every(ids=>ids.length===12));
      const archive=state.seasonHistory.find(entry=>entry.season===season);
      if(week===22){
        assert.ok(archive&&archive.matchesPlayed===22);
        assert.equal(archive.standings.length,12);
        assert.equal(state.leagueMatches.filter(r=>r.season===season&&r.isUserMatch).length,22);
        assert.equal(state.cupSeasons.find(cup=>cup.season===season)?.matches.length,47);
      }
      // Retirement can reduce the squad after the last match. Once the career
      // is complete, the game correctly forbids further transfers.
      const account=getAccountingEntries(state.economy);
      assert.equal(initial.budget+account.reduce((sum,t)=>sum+(t.type==='income'?t.amount:-t.amount),0),state.budget,
        `lifetime reconciles ${club.name} ${strategy} ${key}`);
      assert.equal(state.economy.historyIncompleteThroughSeason,0);
      // FP1/FP2/FP3/FP5: annual source-separated financial evidence. Keep
      // earlier checkpoint semantics, and report categorized ledger separately.
      const periodEntries=account.filter(entry=>entry.season===season);
      const totals: Record<string,number>={};
      for(const entry of periodEntries){
        const id=entry.type+':'+entry.category;
        totals[id]=(totals[id]??0)+entry.amount;
      }
      const net=periodEntries.reduce((sum,entry)=>sum+(entry.type==='income'?entry.amount:-entry.amount),0);
      const cashDelta=state.budget-previousSettlementCash;
      console.log(JSON.stringify({kind:'AP3-season-ledger-v1',club:club.name,division,strategy,stadiumPolicy,recoveryMode,
        season,week,openingCash:previousSettlementCash,closingCash:state.budget,cashDelta,ledgerNet:net,
        deltaVsSeasonLabel:cashDelta-net,byCategory:totals,debt:state.economy.debt,
        stadiumCapacity:state.stadiumCapacity,fanCount:state.fanCount,squadSize:Object.keys(state.squad.players).length}));
      previousSettlementCash=state.budget;
      if([1,5,10,15,20].includes(season)||isGameOver(state)) captureEconomicCheckpoint(season);
      if(season%5===0||isGameOver(state)) { const heapBeforeGcMiB=Math.round(process.memoryUsage().heapUsed/1048576); if(typeof globalThis.gc==='function')globalThis.gc(); const memory=process.memoryUsage(); console.log(JSON.stringify({heapBeforeGcMiB,archiveFootprint:archiveFootprint(state),progress:true,club:club.name,strategy,season,weeks,cash:state.budget,bytes:peakBytes,heapUsedMiB:Math.round(memory.heapUsed/1048576),heapTotalMiB:Math.round(memory.heapTotal/1048576),providerCaptures,heapSpacesMiB:Object.fromEntries(getHeapSpaceStatistics().filter(space=>space.space_used_size>0).map(space=>[space.space_name,Math.round(space.space_used_size/1048576)])),v8HeapLimitMiB:Math.round(getHeapStatistics().heap_size_limit/1048576),rssMiB:Math.round(memory.rss/1048576),storedKeys:[...storage.keys()],storedUtf16MiB:Math.round([...storage.values()].reduce((n,v)=>n+v.length*2,0)/1048576*100)/100})); }
    }
  }
  assert.equal(r2Balance.leagueKickoffs,weeks,'R2: every settled league week must have verified tactical coverage');
  const account=getAccountingEntries(state.economy);
  const sum=(c:string)=>account.filter(t=>t.category===c).reduce((n,t)=>n+t.amount,0);
  loanTotal=sum('loan');interest=sum('interest');pokal=sum('cup_prize');gate=sum('cup_ticket_sales');
  const summary=getWeekForecast(state);
  assert.equal(initial.budget+account.reduce((n,t)=>n+(t.type==='income'?t.amount:-t.amount),0),state.budget);
  assert.equal(loanTotal-sum('loan_repayment'),state.economy.debt);
  const lastSeasonSummary=calculateSeasonSummary(account,state.season);
  // R1/R2 remediation gate: successful process exit must not conceal a lost
  // primary save or a solvent club blocked by an unplayable squad.
  const finalSaved=loadStoredGameResult();
  assert.equal(finalSaved.status,'valid','R1: final primary career save must remain readable');
  // QuotaExceededError on an initial write can be recoverable: storage.ts
  // removes optional snapshots and retries the active save. Check the actual
  // persisted state rather than treating a successful retry as data loss.
  assert.ok(finalSaved.status==='valid'&&isDeepStrictEqual(finalSaved.state,JSON.parse(expectedSave)),
    'H1-T6 INDEPENDENT_STATE_MISMATCH: final primary differs from committed in-memory state');
  assert.ok(verifiedCommittedSavePoints>0,'H1-T6: no independent state commits were verified');
  assert.equal(verifiedCommittedSavePoints,committedSavePoints);
  assert.equal(primaryWriteCompletions,committedSavePoints);
  console.log(JSON.stringify({storageRecovery:true,primaryQuotaRetries:primaryQuotaFailures,
    quotaRejectedWrites,activeSaveReadable:finalSaved.status==='valid',verifiedSavePoints,
    committedSavePoints,verifiedCommittedSavePoints,primaryWriteCompletions,independentMemoryReference:true}));
  assert.ok(!(blocked && state.budget>0),
    'R2: solvent club must not become blocked by an unplayable squad');
  return {club:club.name,division:LEAGUES[division].name,strategy,status:state.economy.isBankrupt?'bankrupt':isCareerComplete(state)?'complete':blocked?'blocked':state.season>maxSeasons?'partial':'other',
    economicCheckpoints,stadiumPolicy,liquidityDiagnostic,recoveryMode,recoveryWeeks,
    weeks,season:state.season,finalMatchSquad,finalMatchContract,r2Recruitment,r2Balance,finalDivision:state.selectedClub?.league,cash:state.budget,minCash,maxDebt,negativeWeeks,
    finalDebt:state.economy.debt,equity:summary.equity,loanTotal,interest,pokal,gate,operating,win,draw,loss,
    fans:state.fanCount,stadium:state.stadiumCapacity,players:Object.keys(state.squad.players).length,
    lastSeasonNet:lastSeasonSummary.net,transactions:state.economy.transactionSequence,archivedWeeks:state.economy.archivedWeeks.length,
    peakBytes,peakUtf16,quotaRejectedWrites,primaryQuotaFailures,storageUtf16Bytes:[...storage.values()].reduce((n,v)=>n+v.length*2,0),...(careerMode?{seed:careerSeed,lineupMode:legacy442?'legacy442':'uniform',actualPlayedWeeks:weeks,cupPlayed,shootouts,penaltyKicks,
      academySignings,retired,reloads,shapeCounts,shapeBest,styleCounts,
      formationEffect,styleEffect,expectedPoints,expected442,rolePenaltySlots,totalSlots,
      cupTitles:state.cupSeasons.filter(cup=>getCupChampion(cup)===club.id).length,
      championships:state.seasonHistory.filter(entry=>entry.leagueName==='Superliga'&&entry.finalPosition===1).length,
      promotions:state.seasonHistory.filter(entry=>entry.nextLeagueName&&LEAGUES.findIndex(l=>l.name===entry.nextLeagueName)<LEAGUES.findIndex(l=>l.name===entry.leagueName)).length,
      relegations:state.seasonHistory.filter(entry=>entry.nextLeagueName&&LEAGUES.findIndex(l=>l.name===entry.nextLeagueName)>LEAGUES.findIndex(l=>l.name===entry.leagueName)).length,
      leaguePath:state.seasonHistory.map(entry=>({season:entry.season,division:entry.leagueName,position:entry.finalPosition,points:entry.standings.find(r=>r.teamId===club.id)?.points})),
    }:{})};
}
const divisionArg=process.argv[2],strategyArg=process.argv[3],careerSeed=process.argv[4]==='no-career'?undefined:process.argv[4],maxSeasons=process.argv[5]===undefined?20:Number(process.argv[5]);
assert.ok(Number.isInteger(maxSeasons)&&maxSeasons>=1&&maxSeasons<=20);
const legacy442=process.argv[6]==='legacy442';
const stadiumPolicy=process.argv[7]??'legacy';
assert.ok(['legacy','hold','expand','adapt'].includes(stadiumPolicy));
assert.ok(process.argv[6]===undefined||legacy442||process.argv[6]==='nolegacy');
const divisions=divisionArg===undefined?[0,1,2,3]:[Number(divisionArg)];
const strategies=strategyArg===undefined?Object.keys(profiles) as Strategy[]:[strategyArg as Strategy];
for(const division of divisions)for(const strategy of strategies){
  assert.ok(LEAGUES[division]&&profiles[strategy]);
  const result=run(division,strategy,careerSeed,maxSeasons,legacy442,stadiumPolicy as 'legacy'|'hold'|'expand'|'adapt');
  console.log(JSON.stringify({result}));
  // An incomplete career is a failed dynamic balance scenario, not a green test.
  if(stadiumPolicy!=='legacy'&&maxSeasons===20){
    assert.equal(result.status,'complete',`career must complete: ${result.club}, division ${division}, stadium ${stadiumPolicy}, status ${result.status}, season ${result.season}`);
    assert.ok(result.finalMatchContract?.playable && result.finalMatchContract.starters>=MIN_MATCH_SQUAD_SIZE && result.finalMatchContract.starters<=11 && positions.every(p=>result.finalMatchContract!.chains[p]>0),`unplayable formation before final match: ${result.club}, division ${division}, stadium ${stadiumPolicy}, contract ${JSON.stringify(result.finalMatchContract)}`);
    assert.equal(result.primaryQuotaFailures,0,`primary save exceeded storage quota: ${result.club}, division ${division}, stadium ${stadiumPolicy}, failures ${result.primaryQuotaFailures}`);
    assert.equal(result.quotaRejectedWrites,0,`storage quota rejected backup/history writes: ${result.club}, division ${division}, stadium ${stadiumPolicy}, failures ${result.quotaRejectedWrites}`);
  }
}

// AP3 regression: exercise real browser save, automatic history, explicit snapshot,
// backup restoration, and reset independently of the career simulations.
const verifyBrowserSaveRegression = async () => {
  await deleteStoredGameState();
  const first = { selectedClub: { id: 'ap3-regression' }, budget: 100 };
  const second = { selectedClub: { id: 'ap3-regression' }, budget: 200 };
  await saveStoredGameState(first);
  assert.equal(loadStoredGameResult().status, 'valid', 'initial browser save must decode');
  const automatic = await listVersionedSaves();
  assert.equal(automatic.length, 1, 'automatic history must retain first save');
  assert.deepEqual(automatic[0].state, first);
  await saveStoredGameState(second);
  assert.deepEqual((loadStoredGameResult() as { state: unknown }).state, second);
  assert.deepEqual((loadStoredBackupResult() as { state: unknown }).state, first);
  assert.equal((await listVersionedSaves()).length, 1, '24h automatic history interval must be enforced');
  await createInternalSnapshot();
  const snapshots = await listVersionedSaves();
  assert.equal(snapshots.length, 2, 'explicit snapshot must bypass automatic interval');
  assert.deepEqual(snapshots[0].state, second);
  assert.equal(await restoreStoredBackup(), true, 'backup restoration must succeed');
  assert.deepEqual((loadStoredGameResult() as { state: unknown }).state, first);
  await deleteStoredGameState();
  assert.equal(loadStoredGameResult().status, 'missing');
  assert.equal(loadStoredBackupResult().status, 'missing');
  assert.equal((await listVersionedSaves()).length, 0);
  console.log(JSON.stringify({ regression: 'browser-save-history-backup-restore-reset', status: 'passed' }));
};
await verifyBrowserSaveRegression();

