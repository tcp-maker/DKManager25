import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const manifestBytes=fs.readFileSync(new URL('./ap3-material-manifest-v1.json',import.meta.url));
export const manifestHash=createHash('sha256').update(manifestBytes).digest('hex');
assert.equal(manifestHash,'11c54cfcb4159a26043e4d50b20a3da6d66df0258ec2ac3a5922473d9b463b1d');
const m=JSON.parse(manifestBytes).plannedMatrices;
const job=(group,division,strategy,seed,seasons,policy='legacy')=>({
  id:[group,'d'+division,strategy,seed,'s'+seasons,policy].join('-'),
  group,division,strategy,seed,seasons,policy
});
export const plan={
 economy:m.economy.divisions.flatMap(d=>m.economy.strategies.flatMap(s=>m.economy.seeds.map(seed=>job('economy',d,s,seed,m.economy.seasons)))),
 stadium:m.stadium.divisions.flatMap(d=>m.stadium.policies.flatMap(p=>m.stadium.seeds.map(seed=>job('stadium',d,m.stadium.strategy,seed,m.stadium.seasons,p)))),
 H5:m.H5.divisions.flatMap(d=>m.H5.strategies.flatMap(s=>m.H5.horizons.map(n=>job('H5',d,s,m.H5.seed,n)))),
 P10:m.P10.divisions.flatMap(d=>m.P10.strategies.map(s=>job('P10',d,s,m.P10.seed,m.P10.seasons)))
};
export const jobs=Object.values(plan).flat();
assert.equal(jobs.length,120);
assert.equal(new Set(jobs.map(x=>x.id)).size,120);
for(const [k,v] of Object.entries(plan))assert.equal(v.length,m[k].count);
assert.equal(new Set(jobs.map(x=>x.seed)).size,5);
assert.ok(jobs.every(x=>x.seed.startsWith('ap3-material-v1-')&&!x.seed.includes('validation')));
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  if(process.argv[2]==='--github'){
    assert.ok(process.env.GITHUB_OUTPUT);
    for(const [k,v] of Object.entries(plan)) fs.appendFileSync(process.env.GITHUB_OUTPUT,k+'='+JSON.stringify({include:v})+'\n');
  }else console.log(JSON.stringify({kind:'AP3-candidate-test-plan-v1',manifestHash,counts:Object.fromEntries(Object.entries(plan).map(([k,v])=>[k,v.length])),jobs},null,2));
}
