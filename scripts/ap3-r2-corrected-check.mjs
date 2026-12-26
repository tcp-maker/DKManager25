import fs from 'node:fs';
import assert from 'node:assert/strict';
import contractModule from './ap3-r2-contract.cjs';
const {validContract,validCareerEvidence}=contractModule;
const [id,path,variant]=process.argv.slice(2);
assert.ok(['reference','position'].includes(variant));
const c=JSON.parse(fs.readFileSync('scripts/ap3-r2-corrected-cases.json','utf8')).find(x=>x.id===id);assert.ok(c);
const logs=fs.readFileSync(path,'utf8');
const rows=logs.split('\n').flatMap(l=>{try{return [JSON.parse(l)]}catch{return []}});
const result=rows.filter(x=>x.result);assert.equal(result.length,1);
const r=result[0].result;assert.equal(r.r2Recruitment,variant);
assert.equal(r.strategy,'balanced');assert.equal(r.stadiumPolicy,c.stadium);
if(c.seed!=='no-career')assert.equal(r.seed,c.seed);
const match=rows.filter(x=>x.kind==='R2-match-played-v1'&&x.season===c.failureSeason&&x.week===1);
assert.equal(match.length,1,'original failure point must produce an actual recorded league match');
assert.ok(validContract(match[0].contract));
if(variant==='reference'){
  // B only: same original decision state, no A1 correction; actual recorded match.
  assert.equal(match[0].headcount,c.expectedHeadcount);
  assert.equal(match[0].cash,c.expectedCash);
  assert.deepEqual(match[0].naturalMissing,c.expectedNaturalMissing);
}else if(c.a1Confirmed){
  // At the original A1 failure point, a natural goalkeeper must have been recruited.
  assert.ok(!match[0].naturalMissing.includes('GK'),'A1 correction must restore actual natural GK coverage');
}
assert.ok(!rows.some(x=>x.rosterBlock));
assert.ok(validCareerEvidence(r));
const horizon=variant==='reference'?c.failureSeason:c.seasons;
const normal=horizon===20?r.status==='complete'&&r.season===20:r.status==='partial'&&r.season===horizon+1;
assert.ok(normal||((c.id.startsWith('h1-')||c.id.startsWith('eco-'))&&r.status==='bankrupt'), 'reference-case career horizon/valid bankruptcy');
if(normal)assert.ok(validContract(r.finalMatchContract));
const storage=rows.filter(x=>x.storageRecovery===true);
assert.equal(storage.length,1);assert.equal(storage[0].independentMemoryReference,true);assert.equal(storage[0].activeSaveReadable,true);
assert.equal(storage[0].committedSavePoints,storage[0].verifiedCommittedSavePoints);
assert.equal(storage[0].primaryWriteCompletions,storage[0].committedSavePoints);
console.log(JSON.stringify({kind:'R2-corrected-replay-v1',id,variant,originalJob:c.originalJob,match:match[0],a1Confirmed:c.a1Confirmed,
  status:r.status,season:r.season,weeks:r.weeks,finalMatchContract:r.finalMatchContract,r2Balance:r.r2Balance,storageVerified:true}));
