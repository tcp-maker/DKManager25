import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {chargeReferenceCapacity,fee,seed} from './ap3-r4-common-reference.mjs';
assert.ok(!fs.readFileSync('scripts/ap3-material-manifest-v1.json','utf8').includes(seed));
// Reproduce Z4, then change the single A120 reference input only.
execFileSync(process.execPath,['scripts/ap3-r3-reinvestment-prepare.mjs','Z4'],{stdio:'inherit'});
const replace=(s,a,b)=>{assert.equal(s.split(a).length,2,'unexpected anchor '+a);return s.replace(a,()=>b)};
const economy='src/lib/economy.ts',stress='scripts/economy-stress.ts';
let e=fs.readFileSync(economy,'utf8');
e=replace(e,'const referenceCapacity = selectedClub ? getStartingStadiumCapacity(getTeamById(selectedClub.id)?.league ?? selectedClub.league) : stadiumCapacity;',
 'const referenceCapacity = selectedClub ? '+chargeReferenceCapacity+' : stadiumCapacity;');
fs.writeFileSync(economy,e);
let t=fs.readFileSync(stress,'utf8');
t=replace(t,'Math.max(0,diagnosticFanGate-initial.stadiumCapacity)*120','Math.max(0,diagnosticFanGate-'+chargeReferenceCapacity+')*120');
t=replace(t,'referenceCapacity:initial.stadiumCapacity,attendance:','referenceCapacity:'+chargeReferenceCapacity+',foundingCapacity:initial.stadiumCapacity,attendance:');
fs.writeFileSync(stress,t);
const path='scripts/ap3-r3-prudent-verdict-runtime.mjs';
let v=fs.readFileSync(path,'utf8');
v=replace(v,'const baseCapacity=[3000,1800,1000,500][division];','const baseCapacity=[3000,1800,1000,500][division];\nconst chargeReferenceCapacity='+chargeReferenceCapacity+';');
v=replace(v,'assert.equal(c.referenceCapacity,baseCapacity);','assert.equal(c.referenceCapacity,chargeReferenceCapacity);assert.equal(c.foundingCapacity,baseCapacity);');
v=replace(v,'Math.max(0,c.attendance-baseCapacity)*fee','Math.max(0,c.attendance-chargeReferenceCapacity)*fee');
v=replace(v,'stadium:r.stadium,baseCapacity,expansionOccurred,','stadium:r.stadium,baseCapacity,chargeReferenceCapacity,expansionOccurred,');
fs.writeFileSync('scripts/ap3-r4-common-reference-verdict-runtime.mjs',v);
console.log(JSON.stringify({kind:'AP3-R4-common-reference-prepare-v1',base:'Z4',chargeReferenceCapacity,fee,seed,scope:'single temporary A120 reference input; actual starting capacity, rates, manager, frozen criteria and product source commit unchanged'}));
