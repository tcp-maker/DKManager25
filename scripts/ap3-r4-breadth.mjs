import assert from 'node:assert/strict';
import {profilesForArm} from './ap3-r3-staff-headroom.mjs';
import {fee,referenceCapacity,seed,cupWeeks,completed,expectedCup,replaceOnce as R} from './ap3-r4-cup-scope.mjs';
export const scopes=['league-only','league-cup'];
export const profiles={
  cautious:profilesForArm('Z4S3').cautious,
  balanced:profilesForArm('Z4').balanced,
  aggressive:{target:18,reserve:500000,coach:5,academy:5,facility:5,loan:true}
};
export const managerArms={cautious:'Z4S3',balanced:'Z4',aggressive:'Y3'};
export const policies={cautious:'expand',balanced:'expand',aggressive:'legacy'};
export const missing=[
 {strategy:'cautious',division:1},{strategy:'cautious',division:2},
 {strategy:'balanced',division:1},{strategy:'balanced',division:2},
 ...[0,1,2,3].map(division=>({strategy:'aggressive',division}))
];
export const jobs=missing.flatMap(c=>scopes.map(scope=>({...c,scope})));
export function validatePlan(){
  assert.equal(jobs.length,16);
  assert.equal(new Set(jobs.map(x=>x.strategy+':'+x.division+':'+x.scope)).size,16);
  for(const s of Object.keys(profiles))for(const d of [0,1,2,3]){
    const n=jobs.filter(j=>j.strategy===s&&j.division===d).length;
    assert.equal(n,s!=='aggressive'&&[0,3].includes(d)?0:2);
  }
  return jobs;
}
export function patchScope(candidate,scope){
  assert.ok(scopes.includes(scope));if(scope==='league-cup')return {...candidate};
  let economy=R(candidate.economy,'const cupOperationsCost = isCompletedCupHomeMatch(cupRecord, selectedClub?.id) ? marginalLeagueAttendanceCost : 0;','const cupOperationsCost = 0;');
  let context=R(candidate.context,"        addOperatingTransaction('expense','cup_operations',cupOperationsCost,`Marginal pokaldrift (diagnostisk) · ${CUP_ROUND_NAMES[cupRecord.round]}`);\n",'');
  // Control no longer uses the cost destructuring variable: keep noUnusedLocals satisfied.
  context=R(context,'totalWageBill, operationsCost, cupOperationsCost, trainingMaintenance,','totalWageBill, operationsCost, trainingMaintenance,');
  let stress=R(candidate.stress,'const diagnosticCupCharge=Math.max(0,diagnosticCupGate-500)*120;','const diagnosticCupCharge=0;');
  stress=R(stress,'assert.equal(diagnosticCupExpenses.length,Number(diagnosticCupHome));','assert.equal(diagnosticCupExpenses.length,0);');
  return {economy,context,stress};
}
export function validateCupRows(rows,r,scope){
  assert.ok(scopes.includes(scope));const enabled=scope==='league-cup';
  const cup=rows.filter(x=>x.kind==='AP3-R4-cup-scope-charge-v1'),league=rows.filter(x=>x.kind==='AP3-R4-dynamic-charge-v1');
  assert.equal(cup.length,r.weeks);assert.equal(league.length,r.weeks);
  const fixtures=new Set(),years=new Map();
  let played=0,homeGames=0,chargedGames=0,totalCharge=0,totalTickets=0,totalPrizes=0,minCash=Infinity,negativeWeeks=0,negativeStreak=0,maxNegativeStreak=0;
  for(let i=0;i<cup.length;i++){
    const c=cup[i],l=league[i];
    assert.equal(c.season,Math.floor(i/22)+1);assert.equal(c.week,i%22+1);
    for(const k of ['season','week','club','fans','capacity','referenceCapacity','fee'])assert.equal(c[k],l[k]);
    assert.equal(c.leagueHome,l.home);assert.equal(c.referenceCapacity,referenceCapacity);assert.equal(c.fee,fee);
    assert.ok(typeof c.clubId==='string'&&c.clubId.length>0&&Number.isSafeInteger(c.fans)&&c.fans>=0&&Number.isSafeInteger(c.capacity)&&c.capacity>0);
    // Reconstruct eligible cup games from observed actual record, independently of forecast/posting count.
    let prize=0;
    if(c.record){
      assert.ok(completed(c.record,c.clubId)&&c.record.homeTeamId!==c.record.awayTeamId);
      assert.equal(c.record.season,c.season);assert.equal(c.record.week,c.week);assert.equal(cupWeeks[c.record.round],c.week);
      assert.ok(typeof c.record.fixtureId==='string'&&c.record.fixtureId.length>0&&!fixtures.has(c.record.fixtureId));fixtures.add(c.record.fixtureId);played++;
      prize=c.record.winnerId===c.clubId?[50000,100000,150000,250000,400000,750000][c.record.round]:c.record.round===5?250000:0;
    }
    const e=expectedCup(c.record,c.clubId,c.fans,c.capacity),charge=enabled?e.charge:0;
    assert.equal(c.cupHome,e.home);assert.equal(c.attendance,e.attendance);assert.equal(c.charge,charge);assert.equal(c.ticketRevenue,e.ticketRevenue);
    assert.equal(c.postedCount,Number(enabled&&e.home));assert.equal(c.ticketCount,Number(e.home));assert.equal(c.postedCharge,charge);assert.equal(c.postedTickets,e.ticketRevenue);
    assert.ok([c.beforeCash,c.afterCash,c.forecastNet].every(Number.isSafeInteger));assert.equal(c.afterCash-c.beforeCash,c.forecastNet);
    minCash=Math.min(minCash,c.afterCash);
    if(c.afterCash<0){negativeWeeks++;negativeStreak++;maxNegativeStreak=Math.max(maxNegativeStreak,negativeStreak);}else negativeStreak=0;
    homeGames+=Number(e.home);chargedGames+=Number(charge>0);totalCharge+=charge;totalTickets+=e.ticketRevenue;totalPrizes+=prize;
    const y=years.get(c.season)??{charge:0,tickets:0,prizes:0,leagueTickets:0,lastCash:0};y.charge+=charge;y.tickets+=e.ticketRevenue;y.prizes+=prize;y.leagueTickets+=150*l.attendance;y.lastCash=c.afterCash;years.set(c.season,y);
  }
  assert.equal(played,r.cupPlayed);assert.equal(played,r.r2Balance.cupKickoffs);assert.equal(totalTickets,r.gate);assert.equal(totalPrizes,r.pokal);
  assert.equal(negativeWeeks,r.negativeWeeks);assert.equal(maxNegativeStreak,r.liquidityDiagnostic.maxConsecutiveNegative);
  const annual=rows.filter(x=>x.kind==='AP3-season-ledger-v1');assert.equal(annual.length,years.size);
  assert.ok(annual.length>0,'no annual evidence');
  assert.equal(Math.min(minCash,annual[0].openingCash),r.minCash);
  const seen=new Set();
  for(const a of annual){
    assert.ok(years.has(a.season)&&!seen.has(a.season));seen.add(a.season);
    const y=years.get(a.season);assert.equal(a.byCategory['expense:cup_operations']??0,y.charge);
    assert.equal(a.byCategory['income:cup_ticket_sales']??0,y.tickets);assert.equal(a.byCategory['income:cup_prize']??0,y.prizes);
    assert.equal(a.byCategory['income:ticket_sales']??0,y.leagueTickets);assert.equal(a.closingCash,y.lastCash);
  }
  return {played,homeGames,chargedGames,totalCharge,totalTickets,totalPrizes,negativeWeeks,maxNegativeStreak,exposed:chargedGames>0};
}
export function requireIdentity(rows,strategy,division,scope){
  assert.ok(jobs.some(j=>j.strategy===strategy&&j.division===division&&j.scope===scope));
  const i=rows.filter(x=>x.kind==='AP3-R4-breadth-identity-v1');assert.equal(i.length,1);
  assert.deepEqual(i[0],{kind:'AP3-R4-breadth-identity-v1',manager:managerArms[strategy],strategy,scope,fee,referenceCapacity,seed,policy:policies[strategy],profile:profiles[strategy]});
  const b=rows.filter(x=>x.kind==='AP3-R3-behaviour-profile-v1');assert.equal(b.length,1);
  assert.deepEqual(b[0].profile,profiles[strategy]);assert.equal(b[0].strategy,strategy);
  assert.equal(b[0].recoveryMode,'cost-reduction');assert.equal(b[0].noAutomaticSeasonLoan,true);
  return i[0];
}
const categoryTotals=ys=>{
  const result={};for(const y of ys)for(const [k,v] of Object.entries(y.byCategory))result[k]=(result[k]??0)+v;
  return result;
};
export function pairedReports(reports){
  assert.equal(reports.length,16);
  const map=new Map();
  for(const r of reports){
    const id=r.identity;assert.ok(jobs.some(j=>j.strategy===id.strategy&&j.division===r.division&&j.scope===id.scope));
    const key=id.strategy+':'+r.division+':'+id.scope;assert.ok(!map.has(key));map.set(key,r);
    assert.equal(r.technicalEvidence,'verified');assert.equal(id.seed,seed);assert.equal(id.manager,managerArms[id.strategy]);assert.equal(id.policy,policies[id.strategy]);assert.deepEqual(id.profile,profiles[id.strategy]);assert.equal(id.fee,fee);assert.equal(id.referenceCapacity,referenceCapacity);
    assert.ok(['PASS','FAIL','INCOMPLETE'].includes(r.materialDiagnostic));
    if(id.scope==='league-only'){assert.equal(r.cup.totalCharge,0);assert.equal(r.cup.chargedGames,0);}
  }
  return missing.map(({strategy,division})=>{
    const a=map.get(strategy+':'+division+':league-only'),b=map.get(strategy+':'+division+':league-cup');assert.ok(a&&b);
    const old=categoryTotals(a.annual),now=categoryTotals(b.annual);
    const delta=Object.fromEntries([...new Set([...Object.keys(old),...Object.keys(now)])].sort().map(k=>[k,(now[k]??0)-(old[k]??0)]));
    const signed=(k,v)=>k.startsWith('income:')?v:-v;
    const net=Object.entries(delta).reduce((n,[k,v])=>n+signed(k,v),0);
    assert.equal(a.annual[0].openingCash,b.annual[0].openingCash);assert.equal(net,b.cash-a.cash);
    assert.equal(delta['expense:cup_operations']??0,b.cup.totalCharge);
    return {strategy,division,control:{material:a.materialDiagnostic,status:a.status,weeks:a.weeks,cash:a.cash,B3:a.B3,windows:a.windows,sporting:a.sporting},
       candidate:{material:b.materialDiagnostic,status:b.status,weeks:b.weeks,cash:b.cash,B3:b.B3,windows:b.windows,sporting:b.sporting,cup:b.cup},
       cashDelta:b.cash-a.cash,directCupCost:b.cup.totalCharge,otherNetDelta:net+b.cup.totalCharge,categoryDelta:delta,
       comparisonScope:a.weeks===b.weeks?'equal-horizon':'different-horizon; no isolated long-run effect inferred',exposed:b.cup.exposed};
  });
}
