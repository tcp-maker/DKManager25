import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createNewClubGameState, loadGameState, purchasePlayer, sellOwnedPlayer } from '../context/GameContext';
import { LEAGUES } from './leagues';
import { calculateRoleScore, estimatePlayerValue, getRemainingCareerValueFactor, PLAYER_REGISTRY, SKILL_KEYS } from './players';
import { estimateWeeklySalary, calculateSquadWageBill } from '../lib/economy';
import { developPlayerPool, agePlayerAtSeasonEnd } from '../lib/playerDevelopment';
import PlayerDetailsPanel from '../components/PlayerDetailsPanel';
import type { Player, PlayerSkills } from '../types/player';

const club=LEAGUES[0].teams[0];
const source=Object.values(PLAYER_REGISTRY.playersById)[0].player;
const makePlayer=(age:number,id='economy-player'):Player=>{
  const player={...source,id,age,asi:65,skills:Object.fromEntries(SKILL_KEYS.map(key=>[key,65])) as unknown as PlayerSkills,
    isForSale:false,askingPrice:undefined};
  const value=estimatePlayerValue(player);
  return {...player,value,salary:estimateWeeklySalary({...player,value,salary:undefined})};
};
// The pre-6A.3 formula, independent of the new remaining-career helper.
const historicalValue=(player:Player)=>{
  const {age,asi,skills}=player;
  const developmentBonus=(skills.intelligence+skills.stamina+skills.vision+skills.passing)/4*1200;
  const ageFactor=Math.max(.82,1.14-Math.abs(age-27)*.018);
  return Math.round((asi*7000+calculateRoleScore(player)*5000+developmentBonus)*ageFactor/10000)*10000;
};

it('preserves the former price through age 32 and applies the exact agreed percentages to age 40',()=>{
  for(let age=16;age<=41;age++){
    const player=makePlayer(age);
    const expected=age<=32?1:age>=40?0:(40-age)/8;
    assert.equal(getRemainingCareerValueFactor(age),expected);
    assert.equal(player.value,Math.round(historicalValue(player)*expected),String(age));
    assert.equal(player.asi,65);
    assert.ok(player.salary>0);
  }
  assert.equal(Object.keys(PLAYER_REGISTRY.playersById).length,1200);
  assert.ok(Object.values(PLAYER_REGISTRY.playersById).every(({player})=>player.age<40&&player.value>0&&player.salary>0));
});

it('reduces both owned and market values at each season boundary without changing their agreed wages or skills',()=>{
  let original=makePlayer(32,'owned');
  let listed:Player={...makePlayer(32,'listed'),isForSale:true,askingPrice:original.value};
  const originalSalary=original.salary,listedSalary=listed.salary;
  for(let age=33;age<=40;age++){
    const pool=developPlayerPool({owned:original},{listed},undefined,true);
    const next=pool.players.owned,market=pool.market.listed;
    assert.equal(next.age,age);
    assert.equal(next.value,Math.round(estimatePlayerValue(next)*original.value/estimatePlayerValue(original)));
    assert.ok(next.value<original.value);
    assert.deepEqual(next.skills,original.skills);
    assert.equal(next.salary,originalSalary);
    assert.equal(market.salary,listedSalary);
    assert.equal(market.askingPrice,market.value);
    assert.equal(market.value,next.value);
    original=next;listed=market;
  }
  assert.equal(original.value,0);
  assert.equal(listed.value,0);
});

it('preserves legacy owned and market prices, cash and wages during reload and applies later relative changes only',()=>{
  const initial=createNewClubGameState(club);
  const oldOwned={...makePlayer(35,'legacy-owned'),value:876543,salary:25600};
  const oldMarket={...makePlayer(38,'legacy-market'),value:654321,salary:18900,askingPrice:600000};
  const legacy=loadGameState({...initial,budget:2345678,squad:{clubId:club.id,players:{[oldOwned.id]:oldOwned}},
    transferMarket:{[oldMarket.id]:oldMarket}})!;
  assert.equal(legacy.budget,2345678);
  assert.equal(legacy.squad.players[oldOwned.id].value,876543);
  assert.equal(legacy.transferMarket[oldMarket.id].value,654321);
  assert.equal(legacy.transferMarket[oldMarket.id].askingPrice,600000);
  assert.equal(calculateSquadWageBill(legacy.squad.players),25600);
  assert.equal(legacy.transferMarket[oldMarket.id].salary,18900);
  assert.deepEqual(legacy.economy.transactions,initial.economy.transactions);
  const after=agePlayerAtSeasonEnd(legacy.squad.players[oldOwned.id]);
  assert.equal(after.value,Math.round(oldOwned.value*estimatePlayerValue(after)/estimatePlayerValue(oldOwned)));
  assert.equal(after.salary,25600);
  const reloaded=loadGameState(JSON.parse(JSON.stringify(legacy)))!;
  assert.equal(reloaded.squad.players[oldOwned.id].value,876543);
  assert.equal(reloaded.transferMarket[oldMarket.id].value,654321);
});

it('charges the new older-player value when purchasing, preserves wages, and prevents instant resale profit',()=>{
  const initial=createNewClubGameState(club);
  const player=Object.values(initial.transferMarket).find(p=>p.age>=33&&(p.askingPrice===undefined||p.askingPrice===p.value))!;
  assert.ok(player);
  const bought=purchasePlayer(initial,player.id);
  assert.equal(bought.budget,initial.budget-player.value);
  assert.equal(bought.squad.players[player.id].salary,player.salary);
  assert.equal(bought.economy.transactions.at(-1)?.amount,player.value);
  const sold=sellOwnedPlayer(bought,player.id);
  assert.equal(sold.budget,initial.budget);
  assert.equal(sold.economy.transactions.at(-1)?.amount,player.value);
  assert.equal(sold.transferMarket[player.id].value,player.value);
  assert.equal(sold.transferMarket[player.id].salary,player.salary);
});

it('explains the age-related price decline and fixed salary in older-player details',()=>{
  const html=renderToStaticMarkup(createElement(PlayerDetailsPanel,{player:makePlayer(35)}));
  assert.match(html,/Efter 32 år falder markedsværdien ekstra/);
  assert.match(html,/Aftalt løn ændres ikke automatisk/);
  const young=renderToStaticMarkup(createElement(PlayerDetailsPanel,{player:makePlayer(22)}));
  assert.doesNotMatch(young,/Efter 32 år falder markedsværdien ekstra/);
});
