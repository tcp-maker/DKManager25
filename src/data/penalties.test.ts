import { it } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PenaltyShootout } from '../components/PenaltyShootout';
import { getShootoutScore, isPenaltyZone, PENALTY_ZONES, replayShootout, type LegacyPenaltyZone, type PenaltyKick, type PenaltyZone } from '../lib/penalties';

import { seededRandom } from '../lib/seededRandom';

const kick=(userShoots:boolean,goal:boolean):PenaltyKick=>({userShoots,goal,shot:1,dive:2});
it('supports exactly five zones and renders all five accessible target buttons',()=>{
  assert.equal(PENALTY_ZONES.length,5);
  for(let i=1;i<=5;i++)assert.equal(isPenaltyZone(i),true);
  for(const invalid of [0,6,1.5,'1',null])assert.equal(isPenaltyZone(invalid),false);
  const html=renderToStaticMarkup(createElement(PenaltyShootout,{clubName:'A',opponentName:'B',kicks:[],onChoose:()=>{}}));
  for(const zone of PENALTY_ZONES)assert.ok(html.includes(zone));
  assert.match(html,/DIN TUR: Skyd på mål/);
  const defend=renderToStaticMarkup(createElement(PenaltyShootout,{clubName:'A',opponentName:'B',kicks:[kick(true,true)],onChoose:()=>{}}));
  assert.match(defend,/DIN TUR: Red skuddet/);
});
it('ends early when a lead cannot be caught, and sudden death only after equal attempts',()=>{
  const early=[kick(true,true),kick(false,false),kick(true,true),kick(false,false),kick(true,true),kick(false,false)];
  assert.equal(getShootoutScore(early.slice(0,5)).done,false);
  assert.equal(getShootoutScore(early).done,true);
  const tied=Array.from({length:10},(_,i)=>kick(i%2===0,true));
  assert.equal(getShootoutScore(tied).done,false);
  assert.equal(getShootoutScore([...tied,kick(true,true)]).done,false);
  assert.equal(getShootoutScore([...tied,kick(true,true),kick(false,false)]).done,true);
});
it('replays the same kicks exactly after reload and alternates roles',()=>{
  const choices:PenaltyZone[]=[1,4,5,3,2,5];
  const kicks=replayShootout('fixture',choices);
  assert.deepEqual(kicks,replayShootout('fixture',JSON.parse(JSON.stringify(choices))));
  for(const [i,k] of kicks.entries()){
    assert.equal(k.userShoots,i%2===0);
    assert.equal(k.userShoots?k.shot:k.dive,choices[i]);
  }
});
it('simulated probability is symmetric for all five zones and near 77% conversion',()=>{
  for(let zone=1;zone<=5;zone++){
    let goals=0,matched=0,matchedGoals=0;
    for(let i=0;i<10000;i++){
      const k=replayShootout('p-'+i,[zone as PenaltyZone])[0];
      goals+=Number(k.goal);matched+=Number(k.shot===k.dive);
      matchedGoals+=Number(k.goal&&k.shot===k.dive);
    }
    assert.ok(goals>7400&&goals<8000,`zone ${zone}: ${goals}`);
    assert.ok(matchedGoals/matched>.20&&matchedGoals/matched<.30);
  }
});
it('never accepts a kick after the result is decided',()=>{
  const choices=Array.from({length:100},()=>5 as PenaltyZone);
  const kicks=replayShootout('fixture',choices);
  assert.ok(getShootoutScore(kicks).done);
  assert.ok(kicks.length<100);
  assert.equal(replayShootout('fixture',choices.slice(0,kicks.length+1)).length,kicks.length);
});

// Regression: seven-zone saves must reproduce the pre-migration engine exactly.
it('preserves historical seven-zone shootout replay after migration',()=>{
  const choices:LegacyPenaltyZone[]=[7,6,5,4,3,2,1,7,6,5,4,3,2,1];
  for(const key of ['old-fixture:123','cup-final:987','season-2:1']){
    const expected:PenaltyKick[]=[];
    for(const [index,choice] of choices.entries()){
      if(getShootoutScore(expected).done)break;
      const rng=seededRandom(key+':kick:'+index);
      const other=(1+Math.floor(rng()*7)) as LegacyPenaltyZone;
      const userShoots=index%2===0;
      const shot=userShoots?choice:other;
      const dive=userShoots?other:choice;
      expected.push({userShoots,shot,dive,goal:rng()<(shot===dive?.25:.87)});
    }
    assert.deepEqual(replayShootout(key,choices,7),expected);
  }
});
