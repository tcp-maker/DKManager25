import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {jobs,pairedReports} from './ap3-r4-breadth.mjs';
const root=process.argv[2];assert.ok(root);
const reports=[];
for(const j of jobs){
 const p=path.join(root,`ap3-breadth-${j.strategy}-d${j.division}-${j.scope}`,'breadth-verdict.json');
 const r=JSON.parse(fs.readFileSync(p,'utf8'));
 assert.equal(r.identity.strategy,j.strategy);assert.equal(r.identity.scope,j.scope);assert.equal(r.division,j.division);
 reports.push(r);
}
const pairs=pairedReports(reports);
for(const {strategy,division} of pairs){
 const a=reports.find(r=>r.identity.strategy===strategy&&r.division===division&&r.identity.scope==='league-only');
 const b=reports.find(r=>r.identity.strategy===strategy&&r.division===division&&r.identity.scope==='league-cup');
 assert.deepEqual(a.protectedHashes,b.protectedHashes);
 assert.ok(a.sharedSourceHashes&&b.sharedSourceHashes);assert.deepEqual(a.sharedSourceHashes,b.sharedSourceHashes,'common pre-scope source hash parity');
 for(const p of ['src/types/economy.ts','src/components/EconomyView.tsx'])assert.equal(a.sourceHashes[p],b.sourceHashes[p],p+' source parity');
 for(const p of ['src/lib/economy.ts','src/context/GameContext.tsx','scripts/economy-stress.ts'])assert.notEqual(a.sourceHashes[p],b.sourceHashes[p],p+' scope distinction');
}
const out={kind:'AP3-R4-breadth-paired-evidence-v1',technicalReports:reports.length,pairs,candidateMaterial:{passed:pairs.filter(p=>p.candidate.material==='PASS').length,failed:pairs.filter(p=>p.candidate.material==='FAIL').length,incomplete:pairs.filter(p=>p.candidate.material==='INCOMPLETE').length},candidateExposed:pairs.filter(p=>p.exposed).length,observations:'Exposure and material criteria reported separately; CI success denotes complete evidence, not AP3 acceptance. Compare equal/unequal horizons explicitly.'};
fs.writeFileSync('breadth-pair-summary.json',JSON.stringify(out,null,2));
console.log(JSON.stringify({...out,pairs:pairs.map(p=>({strategy:p.strategy,division:p.division,material:p.candidate.material,exposed:p.exposed,cashDelta:p.cashDelta,otherNetDelta:p.otherNetDelta,comparisonScope:p.comparisonScope}))}));
