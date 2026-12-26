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
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1});
