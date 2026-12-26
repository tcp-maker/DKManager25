import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {completed,expectedCup,validateCupRows,adaptMetrics,replaceOnce,arms} from './ap3-r4-cup-scope.mjs';
import {profilesForArm} from './ap3-r3-staff-headroom.mjs';
import {annualAmounts as frozen, economicWindow as oldWindow} from './ap3-material-metrics.mjs';
import {annualAmounts as diagnostic,economicWindow as newWindow} from './ap3-r4-cup-scope-metrics-runtime.mjs';
const rec={fixtureId:'cup-1',season:1,week:3,round:0,homeTeamId:'a',awayTeamId:'b',winnerId:'a',isUserMatch:true};
test('cup scope: home win/loss, away, bye, invalid and zero/base/capped gate',()=>{
  assert.equal(completed(rec,'a'),true);assert.equal(completed({...rec,winnerId:''},'a'),false);
  for(const [record,home] of [[rec,true],[{...rec,winnerId:'b'},true],[{...rec,homeTeamId:'b',awayTeamId:'a'},false],[null,false],[{...rec,isUserMatch:false},false],[{...rec,round:6},false],[{...rec,winnerId:''},false]]){
    for(const fans of [0,500,1000,4000]){
      const e=expectedCup(record,'a',fans,3000),gate=home?Math.min(fans,3000):0;
      assert.deepEqual(e,{home,attendance:gate,charge:Math.max(0,gate-500)*120,ticketRevenue:gate*150});
    }
  }
});
function evidence(){
  const rows=[];
  for(let week=1;week<=7;week++){
    const record=week===3?{...rec}:week===6?{...rec,fixtureId:'cup-2',week:6,round:1,homeTeamId:'b',awayTeamId:'a'}:null;
    const leagueHome=week%2===1,expected=expectedCup(record,'a',1000,2000);
    const common={season:1,week,club:'A',fans:1000,capacity:2000,referenceCapacity:500,fee:120};
    rows.push({kind:'AP3-R4-dynamic-charge-v1',...common,home:leagueHome});
    rows.push({kind:'AP3-R4-cup-scope-charge-v1',...common,clubId:'a',leagueHome,record,cupHome:expected.home,attendance:expected.attendance,charge:expected.charge,ticketRevenue:expected.ticketRevenue,postedCount:Number(expected.home),ticketCount:Number(expected.home),postedCharge:expected.charge,postedTickets:expected.ticketRevenue,beforeCash:100,afterCash:120,forecastNet:20});
  }
  rows.push({kind:'AP3-season-ledger-v1',season:1,byCategory:{'expense:cup_operations':60000,'income:cup_ticket_sales':150000}});
  return {rows,r:{weeks:7,cupPlayed:2,r2Balance:{cupKickoffs:2}}};
}
test('cup scope: weekly, actual postings, cash and annual reconciliation',()=>{
  const {rows,r}=evidence();assert.deepEqual(validateCupRows(rows,r),{played:2,homeGames:1,chargedGames:1,totalCharge:60000,totalTickets:150000,exposed:true});
});
for(const [name,mutate] of [
  ['missing week',x=>x.rows.splice(1,1)],
  ['charge on away',x=>x.rows[11].charge=60000],
  ['wrong posted amount',x=>x.rows[5].postedCharge=1],
  ['duplicate cup posting',x=>x.rows[5].postedCount=2],
  ['duplicate fixture',x=>x.rows[11].record.fixtureId='cup-1'],
  ['wrong cash',x=>x.rows[5].afterCash++],
  ['annual cup expense mismatch',x=>x.rows.at(-1).byCategory['expense:cup_operations']++],
  ['wrong cup kickoff count',x=>x.r.r2Balance.cupKickoffs++],
  ['wrong gate',x=>x.rows[5].attendance=0],
  ['wrong reference',x=>x.rows[5].referenceCapacity=3000],
  ['wrong season',x=>x.rows[5].record.season=2],
]){
  test('cup scope rejects '+name,()=>{const x=evidence();mutate(x);assert.throws(()=>validateCupRows(x.rows,x.r));});
}
test('frozen accounting adapter changes one category only, B1 and B2 thresholds unchanged',()=>{
  const source=fs.readFileSync(new URL('./ap3-r3-prudent-metrics-runtime.mjs',import.meta.url),'utf8');
  assert.equal(adaptMetrics(source),source.replace("const otherKeys=['income:cup_ticket_sales',","const otherKeys=['expense:cup_operations','income:cup_ticket_sales',"));
  assert.throws(()=>replaceOnce('ab ab','ab','x'));
  const annual=Array.from({length:5},(_,i)=>({season:i+1,week:22,openingCash:1000,closingCash:1100,cashDelta:100,ledgerNet:100,deltaVsSeasonLabel:0,debt:0,byCategory:{'income:sponsor':1000,'expense:wages':900}}));
  const amended=annual.map(y=>({...y,closingCash:1050,cashDelta:50,ledgerNet:50,byCategory:{...y.byCategory,'expense:cup_operations':50}}));
  assert.throws(()=>frozen(amended[0]));assert.deepEqual(diagnostic(amended[0]),{...frozen(annual[0]),ledgerNet:50});
  const old=oldWindow(annual,'cautious',5),next=newWindow(amended,'cautious',5);
  assert.deepEqual(next.B1,old.B1);assert.equal(next.E,old.E);assert.equal(next.B2.min,old.B2.min);assert.equal(next.B2.max,old.B2.max);assert.equal(next.reserve,1050/900);
});
test('four matched baseline identities and profiles',()=>{
  const b=JSON.parse(fs.readFileSync(new URL('./ap3-r4-cup-scope-baseline.json',import.meta.url),'utf8'));
  assert.equal(b.cases.length,4);assert.equal(b.fee,120);assert.equal(b.chargeReferenceCapacity,500);
  for(const strategy of ['cautious','balanced'])for(const division of [0,3]){
    const matches=b.cases.filter(c=>c.strategy===strategy&&c.division===division);assert.equal(matches.length,1);
    const c=matches[0];assert.equal(c.arm,arms[strategy]);assert.deepEqual(c.profile,profilesForArm(c.arm)[strategy]);assert.equal(c.weeks,440);
    for(const key of ['logSha256','verdictSha256','diagnosticVerdictSha256'])assert.match(c[key],/^[a-f0-9]{64}$/);
  }
});
