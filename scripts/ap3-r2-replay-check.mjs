import fs from 'node:fs';
import assert from 'node:assert/strict';
const [id,path,code]=process.argv.slice(2);
const scenarios=JSON.parse(fs.readFileSync('scripts/ap3-r2-replay-cases.json','utf8'));
const c=scenarios.find(c=>c.id===id);assert.ok(c);
const logs=fs.readFileSync(path,'utf8');
assert.notEqual(Number(code),0,'reference should reproduce original failure');
const rows=logs.split('\n').flatMap(l=>{try{return [JSON.parse(l)]}catch{return []}});
const expectedPhase=c.reason==='natural'?'natural-gate':'roster-block';
const terminal=rows.filter(x=>x.kind==='R2-candidate-summary-v1'&&x.phase===expectedPhase).at(-1);
assert.ok(terminal,'missing exact failure trace');
assert.equal(terminal.season,c.failureSeason);assert.equal(terminal.week,1);
assert.equal(terminal.seed,c.seed);assert.equal(terminal.division,c.division);assert.equal(terminal.stadiumPolicy,c.stadium);
if(c.reason==='natural'){
  assert.match(logs,new RegExp('R2: missing positional coverage at season '+c.failureSeason+', week 1'));
  assert.deepEqual(terminal.naturalMissing,['GK']);
}else{
  assert.match(logs,/R2: solvent club must not become blocked by an unplayable squad/);
  assert.ok(rows.some(x=>x.rosterBlock===true&&x.season===c.failureSeason&&x.week===1));
}
assert.ok(!logs.includes('H1-T6 INDEPENDENT_STATE_MISMATCH'));
const before=rows.filter(x=>x.kind==='R2-candidate-summary-v1'&&x.phase==='before-fill'&&x.season===terminal.season&&x.week===terminal.week);
assert.ok(before.length>0);
console.log(JSON.stringify({kind:'R2-replay-verdict-v1',id,originalJob:c.originalJob,expectedFailureReproduced:true,
  reason:c.reason,before,terminal}));
