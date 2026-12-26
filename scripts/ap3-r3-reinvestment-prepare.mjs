import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {factors,profilesForArm,seed} from './ap3-r3-reinvestment.mjs';
const arm=process.argv[2];assert.ok(['Z2','Z3','Z4'].includes(arm));
assert.ok(!fs.readFileSync('scripts/ap3-material-manifest-v1.json','utf8').includes(seed));
// Reproduce Z1 exactly before applying the two explicitly enumerated profile factors.
execFileSync(process.execPath,['scripts/ap3-r3-prudent-prepare.mjs','Z1'],{stdio:'inherit'});
const path='scripts/economy-stress.ts';let stress=fs.readFileSync(path,'utf8');
const replace=(s,a,b)=>{assert.equal(s.split(a).length,2,'unexpected anchor '+a);return s.replace(a,()=>b)};
const line=(strategy,p)=>`  ${strategy}: { target:${p.target}, reserve:${p.reserve}, coach:${p.coach}, academy:${p.academy}, facility:${p.facility}, loan:${p.loan} },`;
const base=profilesForArm('Z1'),profiles=profilesForArm(arm);
for(const strategy of ['cautious','balanced'])stress=replace(stress,line(strategy,base[strategy]),line(strategy,profiles[strategy]));
stress=replace(stress,"kind:'AP3-R3-prudent-profile-v1',arm:'Z1',","kind:'AP3-R3-prudent-profile-v1',arm:'"+arm+"',");
fs.writeFileSync(path,stress);
console.log(JSON.stringify({kind:'AP3-R3-reinvestment-prepare-v1',arm,base:'Z1',factors:factors[arm],profiles,seed,scope:'temporary diagnostic profile caps only; no changes to rates, guard, spending actions, acceptance criteria, or main'}));
