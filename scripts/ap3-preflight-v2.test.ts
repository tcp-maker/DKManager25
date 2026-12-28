/** Focused AP3 development fixtures. Not the 120-scenario acceptance matrix. */
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createNewClubGameState,getCurrentFixture,hasPlayableStartingLineup,startRoundMatch,type GameState} from '../src/context/GameContext';
import {LEAGUES, type LeagueMatchRecord} from '../src/data/leagues';
import {getTeamSquad,selectMatchSquad} from '../src/data/players';
import {getFormationSlots} from '../src/lib/formations';
import {AI_MIN_SQUAD_SIZE,hasAiNaturalXI,projectAiSquad} from '../src/lib/aiSquadDevelopment';
import {getStadiumChangePreview,getWeekForecast} from '../src/lib/economyPreview';
import {calculateStadiumChange,createEconomyTransaction,estimateWeeklySalary} from '../src/lib/economy';
import {withAp2Harness} from '../src/data/ap2Harness';
import type {CupRecord} from '../src/data/cup';
import {assessAction,projectCash,retirementPeak,profiles,recruitmentRank,POLICY_ID} from './ap3-manager-policy-v2';
import {bridge,ledgerSnapshot} from './ap3-raw-evidence-v2';

const club=LEAGUES[0].teams[0],opponent=LEAGUES[0].teams[1];
const fresh=()=>createNewClubGameState(club);
const withRoster=(players=getTeamSquad(club).slice(0,4)):GameState=>{
  const s=fresh();
  const owned=Object.fromEntries(players.map(p=>[p.id,p]));
  const market=Object.fromEntries(Object.entries(s.transferMarket).filter(([id])=>!owned[id]));
  return {...s,squad:{clubId:club.id,players:owned},transferMarket:market};
};
test('KP1: exactly four distinct owned players in all four tactical chains; fewer/duplicate/missing/unowned reject',()=>{
  let state=withRoster();const players=Object.values(state.squad.players);
  const slots=getFormationSlots(state.formation);
  const lineup=slots.map(()=>''),positions=['GK','DF','MF','FW'] as const;
  positions.forEach((p,i)=>{lineup[slots.findIndex(s=>s.position===p)]=players[i].id});
  state={...state,startingLineup:lineup};
  assert.ok(hasPlayableStartingLineup(state));
  const fixture=getCurrentFixture(state)!;
  assert.ok(startRoundMatch(state,fixture.id,1000000).pendingMatch);
  for(const replace of ['',players[0].id,'missing-owned-id']){
    const bad=[...lineup];bad[slots.findIndex(s=>s.position==='FW')]=replace;
    const candidate={...state,startingLineup:bad};
    assert.equal(hasPlayableStartingLineup(candidate),false);
    assert.equal(startRoundMatch(candidate,fixture.id,1000000),candidate);
  }
  const missing=[...lineup];const fw=slots.findIndex(s=>s.position==='FW');const extraDf=slots.findIndex((s,i)=>s.position==='DF'&&!missing[i]);
  missing[extraDf]=missing[fw];missing[fw]='';
  assert.equal(hasPlayableStartingLineup({...state,startingLineup:missing}),false);
});
test('KP1: AI projection replenishes sparse canonical roster, excludes relocated ID, retires at 40 and is deterministic',()=>{
  const roster=getTeamSquad(opponent).slice(0,5).map((p,i)=>i===0?{...p,age:39}:p);
  const forbidden=new Set([roster[1].id]);
  const s1=projectAiSquad(roster,1,1,opponent.id,opponent.baseRating,forbidden);
  const s2=projectAiSquad(roster,2,1,opponent.id,opponent.baseRating,forbidden);
  for(const s of [s1,s2]){
    assert.ok(s.length>=AI_MIN_SQUAD_SIZE);
    assert.equal(new Set(s.map(p=>p.id)).size,s.length);
    assert.ok(!s.some(p=>forbidden.has(p.id)));
    assert.ok(hasAiNaturalXI(selectMatchSquad(s)));
  }
  assert.equal(s1.find(p=>p.id===roster[0].id)?.age,39);
  assert.ok(!s2.some(p=>p.id===roster[0].id));
  assert.deepEqual(s2,projectAiSquad(roster,2,1,opponent.id,opponent.baseRating,forbidden));
});
test('KP4/KP5: variable stadium quote = real transaction, write-down survives primary reload',()=>withAp2Harness(8,h=>{
  const s=fresh();h.mount(s);
  assert.equal(calculateStadiumChange(500,'reduce',500),null);
  assert.equal(calculateStadiumChange(3000,'expand',350),null);
  const before=getStadiumChangePreview(s,'reduce',500)!;
  assert.equal(h.actions().changeStadium('reduce',500),null);
  const reduced=h.read();
  assert.equal(reduced.budget,before.cash);
  assert.equal(reduced.stadiumCapacity,before.capacity);
  assert.equal(reduced.economy.stadiumBookValue,before.stadiumBookValue);
  assert.equal(h.reload().economy.stadiumBookValue,before.stadiumBookValue);
  const after=getStadiumChangePreview(reduced,'expand',500)!;
  assert.equal(h.actions().changeStadium('expand',500),null);
  assert.equal(h.read().budget,after.cash);
  assert.equal(h.read().economy.stadiumBookValue,after.stadiumBookValue);
}));
test('KP4: same marginal attendance rate for actual league and completed home cup; away/unfinished/no demand zero',()=>{
  const s={...fresh(),fanCount:1200,stadiumCapacity:3000};
  const base:LeagueMatchRecord={fixtureId:'fixture-cup',season:1,week:3,homeTeamId:club.id,homeTeamName:club.name,awayTeamId:opponent.id,awayTeamName:opponent.name,homeGoals:1,awayGoals:0,isUserMatch:true};
  const cup:CupRecord={...base,round:0,winnerId:club.id};
  const marginal=(1200-500)*120;
  const away=getWeekForecast(s,{matchResult:'none',isHome:false,cupRecord:undefined});
  const home=getWeekForecast(s,{matchResult:'none',isHome:true,cupRecord:undefined});
  assert.equal(home.operationsCost-away.operationsCost,marginal);
  assert.equal(getWeekForecast(s,{isHome:false,cupRecord:cup}).cupOperationsCost,marginal);
  assert.equal(getWeekForecast(s,{isHome:false,cupRecord:{...cup,winnerId:''}}).cupOperationsCost,0);
  assert.equal(getWeekForecast(s,{isHome:false,cupRecord:{...cup,homeTeamId:opponent.id,awayTeamId:club.id}}).cupOperationsCost,0);
  assert.equal(getWeekForecast({...s,fanCount:500},{isHome:true,cupRecord:cup}).cupOperationsCost,0);
  assert.equal(home.averageWeekNet,away.averageWeekNet);
});
test('KP2: pension cohort outside five-year horizon is detected when it falls within remaining career',()=>{
  const squad=getTeamSquad(club).slice(0,11).map(p=>({...p,age:34}));
  assert.equal(squad.length,11);
  assert.equal(retirementPeak(squad,5),0);
  assert.equal(retirementPeak(squad,6),11);
  assert.equal(retirementPeak(squad),11);
  assert.equal(retirementPeak(squad.map((p,i)=>({...p,age:34-i}))),1);
});
test('KP2/KP3: known retirement cohort, debt schedule and prudent vs emergency funding',()=>{
  const s=withRoster();
  const aged=Object.values(s.squad.players).map(p=>({...p,age:39}));
  assert.equal(retirementPeak(aged),4);
  const financed={...s,economy:{...s.economy,debt:200000,loanBalances:[{id:'fixture-loan',principal:200000,remaining:200000}]}};
  const projection=projectCash(financed);
  assert.equal(projection.rows.length,22);
  assert.equal(projection.rows.reduce((n,r)=>n+r.principal,0),200000);
  assert.equal(projection.rows.at(-1)?.projectedDebt,0);
  const poor={...s,budget:500};
  const candidate=Object.values(poor.transferMarket)[0];
  const change={cost:1000,candidate,excludeId:candidate.id,wageDelta:estimateWeeklySalary(candidate)};
  assert.equal(assessAction(poor,'cautious',change,false).allowed,false);
  const emergency=assessAction(poor,'cautious',change,true);
  assert.ok(emergency.allowed);
  assert.equal(emergency.loan,500);
});
test('KP6: separately verify lifetime and partial terminal ledger; a missing cash posting cannot reconcile',()=>{
  const before=fresh();
  const loan=createEconomyTransaction(1,1,1,'income','loan',5000,'fixture loan');
  const purchase=createEconomyTransaction(2,1,1,'expense','player_purchase',2000,'fixture purchase');
  const after={...before,budget:before.budget+3000,economy:{...before.economy,debt:5000,transactionSequence:2,transactions:[loan,purchase]}};
  const good=bridge(ledgerSnapshot(before),ledgerSnapshot(after));
  assert.ok(good.complete&&good.nonnegativeCategoryDeltas);
  assert.equal(good.cashMismatch,0);assert.equal(good.debtMismatch,0);
  const bad=bridge(ledgerSnapshot(before),ledgerSnapshot({...after,budget:after.budget+100}));
  assert.equal(bad.cashMismatch,100);
});

test('P10: historical balancedYouth target, reserve, staffing and age-ranked transfer and academy costs; existing ranks unchanged',()=>{
  assert.equal(POLICY_ID,'ap3-manager-policy-v2.4-XI-budget-envelope-draft');
  assert.deepEqual(profiles.balancedYouth,{target:14,reserve:500000,coach:0,academy:0,facility:1,loan:false});
  const base=getTeamSquad(club)[0];
  for(const [age,weight] of [[22,.85],[23,1],[29,1],[30,3],[34,3],[35,12]]){
    const player={...base,age};
    const wage=estimateWeeklySalary(player),price=player.askingPrice??player.value,asi=Math.max(1,player.asi);
    for(const cost of [price,0]){
      assert.equal(recruitmentRank(player,'cautious',cost),(cost+22*wage)/asi);
      assert.equal(recruitmentRank(player,'balanced',cost),(cost+11*wage)/asi**2);
      assert.equal(recruitmentRank(player,'aggressive',cost),-player.asi);
      assert.equal(recruitmentRank(player,'balancedYouth',cost),(cost+11*wage)/asi**2*weight);
    }
  }
  const poor={...withRoster(),budget:500};
  const candidate=Object.values(poor.transferMarket)[0];
  const d=assessAction(poor,'balancedYouth',{cost:1000,candidate,excludeId:candidate.id,wageDelta:estimateWeeklySalary(candidate)});
  assert.equal(d.allowed,false);assert.equal(d.loan,0);assert.equal(d.reason,'prudent-budget');
});
test('P10: all 120 frozen job specifications have an implemented strategy and supported runner parameters',()=>{
  const read=(name:string)=>readFileSync(new URL('./ap3-reference/'+name,import.meta.url));
  const manifest=read('ap3-material-manifest-v1.json'), planBytes=read('ap3-candidate-test-plan.json');
  const hash=(b:Buffer)=>createHash('sha256').update(b).digest('hex');
  assert.equal(hash(manifest),'11c54cfcb4159a26043e4d50b20a3da6d66df0258ec2ac3a5922473d9b463b1d');
  assert.equal(hash(planBytes),'eb25d091dd2325e2bcb05fee9bf0e6e1901aff21f1cbab42ab69f44a0559c13e');
  const plan=JSON.parse(planBytes.toString('utf8'));
  assert.equal(plan.jobs.length,120);assert.equal(new Set(plan.jobs.map((j:{id:string})=>j.id)).size,120);
  for(const j of plan.jobs){
    assert.ok(Object.prototype.hasOwnProperty.call(profiles,j.strategy),j.id);
    assert.ok(Number.isInteger(j.division)&&LEAGUES[j.division]&&Number.isInteger(j.seasons)&&j.seasons>=1&&j.seasons<=20,j.id);
    assert.ok(j.seed&&j.seed!=='no-career'&&['legacy','hold','expand','adapt'].includes(j.policy),j.id);
  }
  const youth=plan.jobs.filter((j:{strategy:string})=>j.strategy==='balancedYouth');
  assert.equal(youth.length,4);assert.deepEqual(youth.map((j:{division:number})=>j.division).sort(),[0,1,2,3]);
  assert.ok(youth.every((j:{group:string;seasons:number})=>j.group==='P10'&&j.seasons===6));
});
