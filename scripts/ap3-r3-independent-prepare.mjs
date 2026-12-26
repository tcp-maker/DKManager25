import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const arm=process.argv[2];assert.ok(['X1','Y3'].includes(arm));
const seed='ap3-r3r4-y3-validation-02';
assert.notEqual(seed,'ap3-r3r4-wide-diagnostic-01');
const frozen=JSON.parse(fs.readFileSync('scripts/ap3-material-manifest-v1.json','utf8'));
assert.ok(!JSON.stringify(frozen).includes(seed),'new seed must not be a frozen acceptance seed');
if(arm==='X1')execFileSync(process.execPath,['scripts/ap3-r3-lifecycle-prepare.mjs','X1'],{stdio:'inherit'});
else execFileSync(process.execPath,['scripts/ap3-r3-d3-retest-prepare.mjs','Y3'],{stdio:'inherit'});
const path=arm==='X1'?'scripts/ap3-r3-lifecycle-verdict-runtime.mjs':'scripts/ap3-r3-d3-retest-verdict-runtime.mjs';
let verdict=fs.readFileSync(path,'utf8');
const replace=(s,a,b)=>{assert.equal(s.split(a).length,2,'unexpected anchor '+a);return s.replace(a,()=>b)};
verdict=replace(verdict,"assert.equal(seed,'ap3-r3r4-wide-diagnostic-01');","assert.equal(seed,'"+seed+"');");
const kind=arm==='X1'?'AP3-R2R3-lifecycle-diagnostic-v1':'AP3-R3R4-D3-retest-diagnostic-v1';
verdict=replace(verdict,"const report={kind:'"+kind+"',",
"const report={kind:'AP3-R3R4-independent-diagnostic-v1',comparisonArm:'"+arm+"',independentDiagnosticSeed:'"+seed+"',");
fs.writeFileSync('scripts/ap3-r3-independent-verdict-runtime.mjs',verdict);
console.log(JSON.stringify({kind:'AP3-R3R4-independent-prepare-v1',arm,seed,scope:'same X1 or Y3 diagnostic manager and product rates, new matched non-acceptance seed only'}));
