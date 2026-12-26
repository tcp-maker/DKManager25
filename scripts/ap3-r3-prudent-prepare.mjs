import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const arm=process.argv[2];assert.ok(['Z0','Z1'].includes(arm));
const seed='ap3-r3r4-y3-validation-02';
const manifest=fs.readFileSync('scripts/ap3-material-manifest-v1.json','utf8');
assert.ok(!manifest.includes(seed),'diagnostic seed must not be a frozen acceptance seed');
const replace=(s,a,b)=>{assert.equal(s.split(a).length,2,'unexpected anchor '+a);return s.replace(a,()=>b)};
if(arm==='Z0'){
  execFileSync(process.execPath,['scripts/ap3-r4-factorial-prepare.mjs','5A'],{stdio:'inherit'});
}else{
  execFileSync(process.execPath,['scripts/ap3-r3-d3-retest-prepare.mjs','Y3'],{stdio:'inherit'});
}
const path='scripts/economy-stress.ts';
let stress=fs.readFileSync(path,'utf8');
const recovery=arm==='Z0'?'reference':'cost-reduction';
if(arm==='Z1'){
  stress=replace(stress,"  assert.equal(strategy,'aggressive');","  assert.ok(['cautious','balanced'].includes(strategy));");
  stress=replace(stress,"if(true&&strategy==='aggressive'&&optional){","if(true&&optional){");
  stress=replace(stress,"strategy==='balancedYouth'||strategy==='balanced'||strategy==='aggressive'","strategy==='balancedYouth'||strategy==='balanced'||strategy==='aggressive'||strategy==='cautious'");
}
stress=replace(stress,"  assert.ok(['reference','cost-reduction'].includes(recoveryMode));",
"  assert.ok(['cautious','balanced'].includes(strategy));\n  assert.equal(recoveryMode,'"+recovery+"');\n  assert.equal(stadiumPolicy,'expand');\n  console.log(JSON.stringify({kind:'AP3-R3-prudent-profile-v1',arm:'"+arm+"',strategy,profile,recoveryMode,stadiumPolicy}));");
fs.writeFileSync(path,stress);
// Runtime evaluator only: allow the explicitly selected diagnostic recovery mode
// in historical evaluation. No acceptance criterion or seed changes.
let metrics=fs.readFileSync('scripts/ap3-material-metrics.mjs','utf8');
metrics=replace(metrics,"if(r.r2Recruitment!=='position'||r.recoveryMode!=='reference')throw Error('incorrect test-manager variant');",
"if(r.r2Recruitment!=='position'||r.recoveryMode!=='"+recovery+"'||!historical)throw Error('incorrect diagnostic test-manager variant');");
fs.writeFileSync('scripts/ap3-r3-prudent-metrics-runtime.mjs',metrics);
let verdict=fs.readFileSync('scripts/ap3-r4-wide-verdict.mjs','utf8');
verdict=replace(verdict,"from './ap3-material-metrics.mjs'","from './ap3-r3-prudent-metrics-runtime.mjs'");
verdict=replace(verdict,"assert.equal(seed,'ap3-r3r4-wide-diagnostic-01');","assert.equal(seed,'"+seed+"');");
verdict=replace(verdict,"assert.ok(['cautious','balanced','aggressive'].includes(strategy));","assert.ok(['cautious','balanced'].includes(strategy));");
fs.writeFileSync('scripts/ap3-r3-prudent-verdict-runtime.mjs',verdict);
console.log(JSON.stringify({kind:'AP3-R3-prudent-prepare-v1',arm,seed,recovery,scope:'5A/A120, same original cautious/balanced profile limits; Z1 transfers combined Y3 manager method only, no product changes or acceptance'}));
