import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LEAGUES } from '../src/data/leagues';
import { createNewClubGameState } from '../src/context/GameContext';
import { getWeekForecast } from '../src/lib/economyPreview';
import { calculateWeeklyOperationsCost,calculateWeeklySponsorIncome,calculateTicketRevenue,calculateStadiumChange,getStartingStadiumCapacity } from '../src/lib/economy';
import { payback } from './ap3-material-metrics.mjs';
import { surcharge,incrementalCharge,chargeReferenceCapacity,fee } from './ap3-r4-common-reference.mjs';
let checked=0;
const b5:Array<ReturnType<typeof payback>&{division:number,seats:number,fraction:number}>=[];
for(const [division,league] of LEAGUES.entries()){
 const club={...league.teams[0],baseRating:60};
 const initial=createNewClubGameState(club);
 assert.equal(initial.stadiumCapacity,[3000,1800,1000,500][division]);
 assert.equal(getStartingStadiumCapacity(club.league),initial.stadiumCapacity);
 for(const fans of [0,500,1000,3000,4000]){
  const cap=4000;
  const home=getWeekForecast(initial,{stadiumCapacity:cap,fanCount:fans,isHome:true});
  const away=getWeekForecast(initial,{stadiumCapacity:cap,fanCount:fans,isHome:false});
  const base=calculateWeeklyOperationsCost(initial.selectedClub,fans,cap),extra=surcharge(Math.min(fans,cap));
  assert.equal(home.operationsCost,base+extra);assert.equal(away.operationsCost,base);
  assert.equal(home.averageWeekNet,away.averageWeekNet);
  assert.equal(home.net-away.net,home.ticketRevenue-extra);
  assert.equal(home.cashAfterSettlement-away.cashAfterSettlement,home.ticketRevenue-extra);
  checked++;
 }
 // Same 60 required B5 cells and 20 25%-utilization observations as frozen static design.
 const annual=(fans:number,cap:number)=>{
  const home=getWeekForecast(initial,{stadiumCapacity:cap,fanCount:fans,isHome:true});
  const away=getWeekForecast(initial,{stadiumCapacity:cap,fanCount:fans,isHome:false});
  const sponsor=22*calculateWeeklySponsorIncome(club,fans,50,cap,'none');
  const tickets=11*calculateTicketRevenue(fans,cap);
  return {net:sponsor+tickets-11*(home.operationsCost+away.operationsCost),homeCost:home.operationsCost};
 };
 for(const seats of [500,1000,1500,2000,2500])for(const fraction of [0,.25,.5,1]){
  const cap=2000,fans=cap+fraction*seats,next=cap+seats;
  const p=calculateStadiumChange(cap,'expand',seats);
  assert.equal(p?.nextCapacity,next);assert.equal(p?.cost,seats*1000);
  assert.equal(incrementalCharge(Math.min(fans,cap),Math.min(fans,next)),fraction*seats*fee);
  const a=annual(fans,cap),b=annual(fans,next);
  b5.push({...payback(p!.cost,b.net-a.net,fraction),division,seats,fraction});
 }
}
assert.equal(checked,20);assert.equal(b5.length,80);
const required=b5.filter(x=>x.fraction!==.25);
assert.equal(required.length,60);assert.ok(required.every(x=>['PASS','FAIL'].includes(x.status)));
const counts={passed:required.filter(x=>x.status==='PASS').length,failed:required.filter(x=>x.status==='FAIL').length,observations:20};
const report={kind:'AP3-R4-common-reference-probe-v1',expectedReference:chargeReferenceCapacity,fee,checked,b5:counts,details:b5};
fs.writeFileSync('common-reference-probe.json',JSON.stringify(report,null,2));
console.log(JSON.stringify({...report,details:undefined}));
