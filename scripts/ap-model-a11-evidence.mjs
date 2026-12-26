// A1.1 step 4.1: read actual GitHub Actions evidence, not acceptance.
import {pathToFileURL} from 'node:url';
export async function collectRun(repo, runId, request) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !/^\d+$/.test(String(runId))) throw Error('Invalid repository or run ID');
  const base='/repos/'+repo+'/actions/runs/'+runId;
  const run=await request(base);
  if(String(run.id)!==String(runId)||!run.head_sha||!Number.isInteger(run.run_attempt)) throw Error('Invalid run identity');
  const jobs=[]; const ids=new Set();
  let total;
  for(let page=1;page<=1000;page++){
    const data=await request(base+'/attempts/'+run.run_attempt+'/jobs?per_page=100&page='+page);
    if(!Array.isArray(data.jobs)||!Number.isInteger(data.total_count)||data.total_count<0) throw Error('Invalid jobs response');
    if(total!==undefined&&total!==data.total_count) throw Error('Job count changed during collection');
    total=data.total_count;
    for(const job of data.jobs){
      if(!Number.isInteger(job.id)||ids.has(job.id)||String(job.run_id)!==String(runId)) throw Error('Invalid or duplicate job identity');
      ids.add(job.id);
      jobs.push({id:job.id,name:job.name,status:job.status,conclusion:job.conclusion??null,url:job.html_url??null});
    }
    if(jobs.length>=total||data.jobs.length===0)break;
  }
  if(jobs.length!==total)throw Error('Incomplete job collection');
  const after=await request(base);
  if(after.run_attempt!==run.run_attempt||after.head_sha!==run.head_sha||after.status!==run.status||after.conclusion!==run.conclusion)throw Error('Run changed during collection; retry');
  const allSuccessful=run.status==='completed'&&run.conclusion==='success'&&jobs.length>0&&jobs.every(j=>j.status==='completed'&&j.conclusion==='success');
  return {repository:repo,runId:run.id,attempt:run.run_attempt,revision:run.head_sha,workflowStatus:run.status,workflowConclusion:run.conclusion,jobs,allSuccessful,acceptance:'not-evaluated',collectedAt:new Date().toISOString()};
}
// Step 4.2: strict revision and expected job coverage, not material acceptance.
export function verifyEvidence(record, expected) {
  const sha=/^[a-f0-9]{40}$/i;
  if (!record || !expected || !sha.test(expected.revision) ||
      record.revision!==expected.revision || record.repository!==expected.repository ||
      String(record.runId)!==String(expected.runId) || record.attempt!==expected.attempt ||
      record.workflowStatus!=='completed' || record.workflowConclusion!=='success' ||
      record.allSuccessful!==true || record.acceptance!=='not-evaluated' ||
      !Array.isArray(record.jobs) || !Array.isArray(expected.jobNames) ||
      !expected.jobNames.length || record.jobs.length!==expected.jobNames.length) return false;
  const ids=new Set(), names=new Set();
  for(const j of record.jobs) {
    if(!Number.isInteger(j.id)||ids.has(j.id)||typeof j.name!=='string'||names.has(j.name)||
       j.status!=='completed'||j.conclusion!=='success') return false;
    ids.add(j.id); names.add(j.name);
  }
  return new Set(expected.jobNames).size===expected.jobNames.length &&
    expected.jobNames.every(n=>names.has(n));
}

async function main(){
  const [repo,...ids]=process.argv.slice(2);
  if(!repo||!ids.length||!process.env.GITHUB_TOKEN)throw Error('Usage: GITHUB_TOKEN=... node scripts/ap-model-a11-evidence.mjs owner/repo runId ...');
  const request=async path=>{
    const response=await fetch('https://api.github.com'+path,{headers:{Authorization:'Bearer '+process.env.GITHUB_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'}});
    if(!response.ok)throw Error('GitHub API HTTP '+response.status);
    return response.json();
  };
  const runs=[];
  for(const id of ids)runs.push(await collectRun(repo,id,request));
  console.log(JSON.stringify({schema:'a11-evidence-v1',runs},null,2));
}
if(process.argv[2]!=='--verify-self-test'&&process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1});

// Local deterministic checks, executed only with explicit flag.
if(process.argv[2]==='--verify-self-test'){
  const {default:assert}=await import('node:assert/strict');
  const expected={repository:'a/b',runId:1,attempt:1,revision:'a'.repeat(40),jobNames:['one','two']};
  const record={...expected,workflowStatus:'completed',workflowConclusion:'success',allSuccessful:true,acceptance:'not-evaluated',jobs:[{id:2,name:'one',status:'completed',conclusion:'success'},{id:3,name:'two',status:'completed',conclusion:'success'}]};
  const cases=[['valid',record,true],['revision',{...record,revision:'b'.repeat(40)},false],['attempt',{...record,attempt:2},false],['repository',{...record,repository:'x/y'},false],['run',{...record,runId:2},false],['missing',{...record,jobs:record.jobs.slice(1)},false],['duplicate',{...record,jobs:[record.jobs[0],record.jobs[0]]},false],['failed',{...record,jobs:[record.jobs[0],{...record.jobs[1],conclusion:'failure'}]},false],['wrong job',{...record,jobs:[record.jobs[0],{...record.jobs[1],name:'other'}]},false],['pending',{...record,workflowStatus:'in_progress'},false]];
  for(const [name,value,want] of cases){assert.equal(verifyEvidence(value,expected),want);console.log('PASS revision evidence '+name);}
}
