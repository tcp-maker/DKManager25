import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LEAGUES } from '../src/data/leagues';
import type { CupRecord } from '../src/data/cup';
import { createNewClubGameState, getUnsettledCupRecord } from '../src/context/GameContext';
import { getWeekForecast } from '../src/lib/economyPreview';
const scope=process.argv[2];assert.ok(['league-only','league-cup'].includes(scope));
let checked=0,settled=0;
for(const league of LEAGUES){
  const club=league.teams[0],opponent=league.teams[1];
  const initial=createNewClubGameState(club);
  const rec={fixtureId:'cup-probe',season:1,week:3,round:0,homeTeamId:club.id,awayTeamId:opponent.id,homeTeamName:club.name,awayTeamName:opponent.name,homeGoals:2,awayGoals:0,winnerId:club.id,isUserMatch:true} as CupRecord;
  const variants:[string,CupRecord|undefined,boolean][]=[
    ['none',undefined,false],['home-win',rec,true],['home-loss',{...rec,winnerId:opponent.id,homeGoals:0,awayGoals:2},true],
    ['away',{...rec,homeTeamId:opponent.id,awayTeamId:club.id},false],
    ['unresolved',{...rec,winnerId:''},false],['non-user',{...rec,isUserMatch:false},false],
    ['invalid-round',{...rec,round:6},false],
  ];
  for(const isHome of [true,false])for(const fanCount of [0,500,1000,4000]){
    const stadiumCapacity=3000;
    const base=getWeekForecast(initial,{isHome,fanCount,stadiumCapacity,cupRecord:undefined});
    for(const [name,cupRecord,home] of variants){
      const f=getWeekForecast(initial,{isHome,fanCount,stadiumCapacity,cupRecord});
      const attendance=home?Math.min(fanCount,stadiumCapacity):0;
      const charge=scope==='league-cup'?120*Math.max(0,attendance-500):0;
      assert.equal(f.cupOperationsCost,charge,name);
      assert.equal(f.cupTicketRevenue,150*attendance,name);
      assert.equal(f.operationsCost,base.operationsCost,name);
      assert.equal(f.averageWeekIncome,base.averageWeekIncome,name);
      assert.equal(f.averageWeekNet,base.averageWeekNet,name);
      assert.equal(f.expenses-base.expenses,charge,name);
      assert.equal(f.net-base.net,f.cupTicketRevenue+f.cupPrizeIncome-charge,name);
      assert.equal(f.cashAfterSettlement-base.cashAfterSettlement,f.cupTicketRevenue+f.cupPrizeIncome-charge,name);
      checked++;
    }
  }
  const game={...initial,week:3,cupSeasons:initial.cupSeasons.map(s=>s.season===1?{...s,matches:[rec]}:s)};
  assert.equal(getUnsettledCupRecord(game),rec);
  const after={...game,economy:{...game.economy,lastProcessedWeekKey:'1-3'}};
  assert.equal(getUnsettledCupRecord(after),undefined);
  assert.equal(getWeekForecast(after,{fanCount:2000,stadiumCapacity:3000}).cupOperationsCost,0);
  settled++;
}
assert.equal(checked,224);assert.equal(settled,4);
const result={kind:'AP3-R4-breadth-probe-v1',scope,checked,alreadySettledChecks:settled,status:'PASS'};
fs.writeFileSync('breadth-probe.json',JSON.stringify(result,null,2));
console.log(JSON.stringify(result));
