import assert from 'node:assert/strict';
import { LEAGUES } from '../src/data/leagues';
import { createNewClubGameState } from '../src/context/GameContext';
import { getWeekForecast } from '../src/lib/economyPreview';
import { calculateWeeklyOperationsCost } from '../src/lib/economy';
const mode=process.argv[2];assert.ok(['reference','A120'].includes(mode));
const fee=mode==='A120'?120:0;
let checked=0;
for(const league of LEAGUES){
  const initial=createNewClubGameState(league.teams[0]);
  for(const fraction of [0,.5,1]){
    const cap=initial.stadiumCapacity+1000, fans=initial.stadiumCapacity+1000*fraction;
    const common={stadiumCapacity:cap,fanCount:fans};
    const home=getWeekForecast(initial,{...common,isHome:true});
    const away=getWeekForecast(initial,{...common,isHome:false});
    const extra=fraction*1000*fee, base=calculateWeeklyOperationsCost(initial.selectedClub,fans,cap);
    assert.equal(home.operationsCost,base+extra);
    assert.equal(away.operationsCost,base);
    assert.equal(home.averageWeekNet,away.averageWeekNet);
    assert.equal(home.net-away.net,home.ticketRevenue-extra);
    assert.equal(home.cashAfterSettlement-away.cashAfterSettlement,home.ticketRevenue-extra);
    assert.equal(home.ticketRevenue,fans*150);
    assert.equal(away.ticketRevenue,0);
    checked++;
  }
}
assert.equal(checked,12);
console.log(JSON.stringify({kind:'AP3-R4-dynamic-source-probe',mode,checked,passed:checked,fee}));
