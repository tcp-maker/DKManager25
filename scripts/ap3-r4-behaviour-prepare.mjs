import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const arm=process.argv[2];
assert.ok(['C1','C2','C3','G1','G2','G3'].includes(arm),'unknown diagnostic arm');
execFileSync(process.execPath,['scripts/ap3-r4-factorial-prepare.mjs','5A'],{stdio:'inherit'});
const path='scripts/economy-stress.ts';
let stress=fs.readFileSync(path,'utf8');
const replace=(s,a,b)=>{assert.equal(s.split(a).length,2,'unexpected anchor '+a);return s.replace(a,()=>b)};
const largerSquad=['C1','C3'].includes(arm), staffing=['C2','C3'].includes(arm);
const noAutoLoan=['G1','G3'].includes(arm), recovery=['G2','G3'].includes(arm);
const expectedStrategy=arm.startsWith('C')?'cautious':'aggressive';
if(largerSquad || staffing)stress=replace(stress,
'  cautious: { target:11, reserve:3000000, coach:0, academy:0, facility:1, loan:false },',
'  cautious: { target:'+(largerSquad?14:11)+', reserve:3000000, coach:'+(staffing?2:0)+', academy:'+(staffing?2:0)+', facility:1, loan:false },');
if(noAutoLoan)stress=replace(stress,'      if(profile.loan&&state.economy.debt===0)loan();',
'      // Behaviour diagnostic: no automatic loan at season opening. Emergency loan action remains unchanged.');
const recoveryMode=recovery?'cost-reduction':'reference';
stress=replace(stress,"  const recoveryMode=process.env.AP3_RECOVERY_MODE??'reference';",
"  const recoveryMode=process.env.AP3_RECOVERY_MODE??'reference';\n  assert.equal(strategy,'"+expectedStrategy+"');\n  assert.equal(recoveryMode,'"+recoveryMode+"');\n  console.log(JSON.stringify({kind:'AP3-R3-behaviour-profile-v1',arm:'"+arm+"',strategy,profile,recoveryMode,noAutomaticSeasonLoan:"+noAutoLoan+"}));");
fs.writeFileSync(path,stress);
// Make a diagnostic-only copy of the evaluator. Frozen material acceptance code and thresholds unchanged.
let metrics=fs.readFileSync('scripts/ap3-material-metrics.mjs','utf8');
metrics=replace(metrics,"if(r.r2Recruitment!=='position'||r.recoveryMode!=='reference')throw Error('incorrect test-manager variant');",
"if(r.r2Recruitment!=='position'||(r.recoveryMode!=='reference'&&!(historical&&r.recoveryMode==='cost-reduction')))throw Error('incorrect test-manager variant');");
fs.writeFileSync('scripts/ap3-r4-behaviour-metrics-runtime.mjs',metrics);
let verdict=fs.readFileSync('scripts/ap3-r4-wide-verdict.mjs','utf8');
verdict=replace(verdict,"from './ap3-material-metrics.mjs'","from './ap3-r4-behaviour-metrics-runtime.mjs'");
verdict=replace(verdict,"assert.ok(r,'no terminal result; see raw log');",
"assert.ok(r,'no terminal result; see raw log');\nconst profiles=rows.filter(x=>x.kind==='AP3-R3-behaviour-profile-v1');\nassert.equal(profiles.length,1);const profile=profiles[0];\nassert.equal(profile.arm,'"+arm+"');assert.equal(profile.strategy,strategy);assert.equal(profile.recoveryMode,'"+recoveryMode+"');assert.equal(r.recoveryMode,profile.recoveryMode);assert.equal(profile.noAutomaticSeasonLoan,"+noAutoLoan+");\nif(strategy==='cautious'){assert.equal(profile.profile.target,"+(largerSquad?14:11)+");assert.equal(profile.profile.coach,"+(staffing?2:0)+");assert.equal(profile.profile.academy,"+(staffing?2:0)+");assert.equal(profile.profile.loan,false);assert.equal(profile.profile.reserve,3000000);}\nelse {assert.equal(profile.profile.target,18);assert.equal(profile.profile.coach,5);assert.equal(profile.profile.academy,5);assert.equal(profile.profile.loan,true);assert.equal(profile.profile.reserve,500000);}");
verdict=replace(verdict,"kind:'AP3-R4-wide-diagnostic-v1',variant,","kind:'AP3-R3-behaviour-diagnostic-v1',arm:'"+arm+"',profile,recoveryActions:rows.filter(x=>x.kind==='A2.1-recovery-action').length,variant,");
verdict=replace(verdict,"new wider diagnostic seed, not frozen acceptance seed; optional expansion/guard/media exposure reported, legitimate aggressive bankruptcy separately classified; green job indicates valid evidence only","matched historical diagnostic seed; 5A baseline; alternative manager behaviour only; green job indicates valid evidence, not acceptance");
fs.writeFileSync('scripts/ap3-r4-behaviour-verdict-runtime.mjs',verdict);
console.log(JSON.stringify({kind:'AP3-R3-behaviour-prepare-v1',arm,expectedStrategy,largerSquad,staffing,noAutoLoan,recoveryMode,scope:'disposable CI worktree only; 5A population and economic rates unchanged relative to historical control'}));
