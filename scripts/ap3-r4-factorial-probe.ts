import assert from 'node:assert/strict';
import {LEAGUES} from '../src/data/leagues';
import {calculateWeeklyMediaIncome} from '../src/lib/economy';
const v=process.argv[2];assert.ok(['5A','5B','5C','5D'].includes(v));
const expected=[90000,75000,['5C','5D'].includes(v)?80000:60000,80000];
for(const [i,l] of LEAGUES.entries())for(const t of l.teams)assert.equal(calculateWeeklyMediaIncome(t),expected[i]);
console.log(JSON.stringify({kind:'AP3-R4-factorial-media-probe',variant:v,checked:LEAGUES.flatMap(l=>l.teams).length,expected}));
