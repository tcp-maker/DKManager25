import assert from 'node:assert/strict';
export const fee=120, referenceCapacity=500, ticketPrice=150, seed='ap3-r3r4-y3-validation-02';
export const arms={cautious:'Z4S3',balanced:'Z4'};
export const cupWeeks=[3,6,9,12,16,20];
export function replaceOnce(s,a,b){
  assert.equal(s.split(a).length,2,'unexpected anchor '+a);
  return s.replace(a,()=>b);
}
export function completed(record,clubId){
  return Boolean(record&&record.isUserMatch&&[record.homeTeamId,record.awayTeamId].includes(clubId)&&
    [record.homeTeamId,record.awayTeamId].includes(record.winnerId)&&Number.isInteger(record.round)&&record.round>=0&&record.round<cupWeeks.length);
}
export function expectedCup(record,clubId,fans,capacity){
  const home=completed(record,clubId)&&record.homeTeamId===clubId;
  const attendance=home?Math.min(fans,capacity):0;
  return {home,attendance,charge:fee*Math.max(0,attendance-referenceCapacity),ticketRevenue:ticketPrice*attendance};
}
export function adaptMetrics(s){
  // Ledger reconciliation includes the realized cup cost; ordinary B1/B2 denominators do not.
  return replaceOnce(s,"const otherKeys=['income:cup_ticket_sales',","const otherKeys=['expense:cup_operations','income:cup_ticket_sales',");
}
export function validateCupRows(rows,r){
  const charges=rows.filter(x=>x.kind==='AP3-R4-cup-scope-charge-v1');
  const league=rows.filter(x=>x.kind==='AP3-R4-dynamic-charge-v1');
  assert.equal(charges.length,r.weeks);assert.equal(league.length,r.weeks);
  const keys=new Set(),fixtures=new Set(),years=new Map();
  let played=0,homeGames=0,chargedGames=0,totalCharge=0,totalTickets=0;
  for(let i=0;i<charges.length;i++){
    const c=charges[i],l=league[i];
    assert.equal(c.season,Math.floor(i/22)+1);assert.equal(c.week,i%22+1);
    const key=c.season+':'+c.week;assert.ok(!keys.has(key));keys.add(key);
    for(const k of ['season','week','club','fans','capacity','referenceCapacity','fee'])assert.equal(c[k],l[k],k+' mismatch '+key);
    assert.equal(c.leagueHome,l.home);assert.equal(c.fee,fee);assert.equal(c.referenceCapacity,referenceCapacity);
    assert.ok(typeof c.clubId==='string'&&c.clubId.length>0&&Number.isSafeInteger(c.fans)&&c.fans>=0&&Number.isSafeInteger(c.capacity)&&c.capacity>0);
    if(c.record){
      assert.ok(completed(c.record,c.clubId),'invalid recorded cup fixture '+key);
      assert.equal(c.record.season,c.season);assert.equal(c.record.week,c.week);assert.equal(cupWeeks[c.record.round],c.week);
      assert.ok(typeof c.record.fixtureId==='string'&&c.record.fixtureId.length>0&&!fixtures.has(c.record.fixtureId),'duplicate cup fixture');fixtures.add(c.record.fixtureId);played++;
    }
    const e=expectedCup(c.record,c.clubId,c.fans,c.capacity);
    assert.equal(c.cupHome,e.home);assert.equal(c.attendance,e.attendance);assert.equal(c.charge,e.charge);assert.equal(c.ticketRevenue,e.ticketRevenue);
    assert.equal(c.postedCount,Number(e.home));assert.equal(c.ticketCount,Number(e.home));assert.equal(c.postedCharge,e.charge);assert.equal(c.postedTickets,e.ticketRevenue);
    assert.ok([c.beforeCash,c.afterCash,c.forecastNet].every(Number.isSafeInteger));assert.equal(c.afterCash-c.beforeCash,c.forecastNet);
    homeGames+=Number(e.home);chargedGames+=Number(e.charge>0);totalCharge+=e.charge;totalTickets+=e.ticketRevenue;
    const y=years.get(c.season)??{charge:0,tickets:0};y.charge+=e.charge;y.tickets+=e.ticketRevenue;years.set(c.season,y);
  }
  assert.equal(played,r.cupPlayed);assert.equal(played,r.r2Balance.cupKickoffs);
  const annual=rows.filter(x=>x.kind==='AP3-season-ledger-v1');assert.equal(annual.length,years.size);
  const seen=new Set();
  for(const a of annual){
    assert.ok(years.has(a.season)&&!seen.has(a.season));seen.add(a.season);
    const y=years.get(a.season);assert.equal(a.byCategory['expense:cup_operations']??0,y.charge);
    assert.equal(a.byCategory['income:cup_ticket_sales']??0,y.tickets);
  }
  return {played,homeGames,chargedGames,totalCharge,totalTickets,exposed:chargedGames>0};
}
