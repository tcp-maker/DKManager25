/** AP3 H1 / R1: independent browser-storage assertions. No game code changes. */
import assert from 'node:assert/strict';
import { saveStoredGameState, loadStoredGameResult, loadStoredBackupResult, restoreStoredBackup, deleteStoredGameState, createInternalSnapshot, listVersionedSaves } from '../src/platform/storage';
import { encodeGameSave, decodeGameSave } from '../src/platform/saveCodec';

const KEY='dkmanager25_gamestate', BACKUP=KEY+'_backup', HISTORY=KEY+'_history_v1';
const values=new Map<string,string>();
let quota=5*1024*1024, rejected=0;
let rejectBackupOnce=false;
let rejectPrimaryOnce=false;
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  getItem:(key:string)=>values.get(key)??null,
  removeItem:(key:string)=>{values.delete(key);},
  setItem:(key:string,value:string)=>{
    if(key===KEY&&rejectPrimaryOnce){rejectPrimaryOnce=false;throw Object.assign(new Error('INJECTED_PRIMARY_INTERRUPTION'),{name:'InterruptedWriteError'});}
    if(key===BACKUP&&rejectBackupOnce){rejectBackupOnce=false;throw Object.assign(new Error('Injected backup write failure'),{name:'QuotaExceededError'});}
    const bytes=[...values].reduce((n,[k,v])=>n+(k===key?0:v.length*2),0)+value.length*2;
    if(bytes>quota){rejected++;const e=new Error('QuotaExceededError');e.name='QuotaExceededError';throw e;}
    values.set(key,value);
  },
}});
const state=(n:number)=>({selectedClub:{id:'h1-r1'},budget:n,season:n,leagueMatches:[]});
const checks:{test:string;status:'PASS'|'FAIL';error?:string}[]=[];
async function check(test:string,fn:()=>Promise<void>){
  try {await fn();checks.push({test,status:'PASS'});}
  catch(e){checks.push({test,status:'FAIL',error:String(e)});}
}
await check('H1-T1: codec, active save, backup, restore, reset',async()=>{
  await deleteStoredGameState();quota=5*1024*1024;
  assert.deepEqual(decodeGameSave(encodeGameSave(state(1))),state(1));
  await saveStoredGameState(state(1));
  await saveStoredGameState(state(2));
  assert.deepEqual(loadStoredGameResult(),{status:'valid',state:state(2)});
  assert.deepEqual(loadStoredBackupResult(),{status:'valid',state:state(1)});
  assert.equal(await restoreStoredBackup(),true);
  assert.deepEqual(loadStoredGameResult(),{status:'valid',state:state(1)});
  await deleteStoredGameState();
  assert.equal(loadStoredGameResult().status,'missing');
});
await check('H1-T2: corrupt active and backup detected',async()=>{
  await deleteStoredGameState();
  values.set(KEY,'{corrupt json');
  assert.equal(loadStoredGameResult().status,'corrupt');
  values.set(KEY,JSON.stringify({unrelated:true}));
  assert.equal(loadStoredGameResult().status,'corrupt');
  values.set(KEY,JSON.stringify({selectedClub:{id:''}}));
  assert.equal(loadStoredGameResult().status,'corrupt');
  values.set(BACKUP,'{bad');
  assert.equal(loadStoredBackupResult().status,'corrupt');
  assert.equal(await restoreStoredBackup(),false);
  await deleteStoredGameState();
});
await check('H1-T3: 5 MiB quota retry preserves exact active save',async()=>{
  await deleteStoredGameState();quota=5*1024*1024;
  await saveStoredGameState(state(3));
  await createInternalSnapshot();
  assert.ok((await listVersionedSaves()).length>=1);
  // Compute a quota that forces the primary write to fail with history
  // present, but allows the same write after valid optional history is evicted.
  const baseline=values.get(KEY)!;
  const history=values.get(HISTORY)!;
  assert.ok(history,'valid optional history is required');
  const target={...state(4),padding:'q'.repeat(20)};
  const encodedTarget=encodeGameSave(target);
  const projectedWithHistory=baseline.length*2 + baseline.length*2 + history.length*2;
  const projectedTargetWithHistory=encodedTarget.length*2 + baseline.length*2 + history.length*2;
  const projectedAfterEviction=encodedTarget.length*2 + baseline.length*2;
  assert.ok(projectedTargetWithHistory>projectedAfterEviction);
  quota=Math.max(projectedAfterEviction,Math.min(projectedWithHistory,projectedTargetWithHistory-2));
  assert.ok(quota<projectedTargetWithHistory,'test must force an initial primary quota rejection');
  const before=rejected;
  await saveStoredGameState(target);
  assert.deepEqual(loadStoredGameResult(),{status:'valid',state:target});
  assert.ok(rejected>before,'quota recovery was not exercised');
  assert.equal(values.get(HISTORY),undefined,'optional history must be evicted to recover quota');
  assert.equal(values.get(BACKUP),baseline,'backup must survive history-only recovery');
  await deleteStoredGameState();
});
await check('H1-T4: permanent quota failure preserves previous active save',async()=>{
  await deleteStoredGameState();quota=5*1024*1024;
  await saveStoredGameState(state(10));
  const baseline=values.get(KEY)!;
  quota=0;
  await assert.rejects(saveStoredGameState({...state(11),payload:'z'.repeat(100)}),/QuotaExceededError/);
  assert.equal(values.get(KEY),baseline,'failed save must not overwrite previous active save');
  assert.deepEqual(loadStoredGameResult(),{status:'valid',state:state(10)});
  quota=5*1024*1024;
  await deleteStoredGameState();
});
await check('H1-T5: quota boundary and repeated save/reload',async()=>{
  await deleteStoredGameState();quota=5*1024*1024;
  const first={...state(20),payload:'a'.repeat(1000)};
  const second={...state(21),payload:'b'.repeat(1500)};
  const firstBytes=encodeGameSave(first).length*2;
  quota=firstBytes-1;
  await assert.rejects(saveStoredGameState(first),/QuotaExceededError/);
  assert.equal(loadStoredGameResult().status,'missing');
  quota=firstBytes;
  await saveStoredGameState(first);
  assert.deepEqual(loadStoredGameResult(),{status:'valid',state:first});
  quota=5*1024*1024;
  await saveStoredGameState(second);
  assert.deepEqual(loadStoredGameResult(),{status:'valid',state:second});
  await saveStoredGameState(first);
  assert.deepEqual(loadStoredGameResult(),{status:'valid',state:first});
  await deleteStoredGameState();
});
await check('H1-T6 smoke: repeated saves with deterministic season states',async()=>{
  await deleteStoredGameState();quota=5*1024*1024;
  for(const season of [5,10,20]){
    for(let week=1;week<=10;week++){
      const expected={...state(season),week,leagueMatches:Array.from({length:week*10},(_,i)=>({id:i,score:i%4}))};
      await saveStoredGameState(expected);
      assert.deepEqual(loadStoredGameResult(),{status:'valid',state:expected},`season ${season} week ${week}`);
    }
  }
  await deleteStoredGameState();
});

await check('H1-T4b: corrupt primary restored from valid backup',async()=>{
  await deleteStoredGameState();quota=5*1024*1024;
  await saveStoredGameState(state(40));
  await saveStoredGameState(state(41));
  assert.deepEqual(loadStoredBackupResult(),{status:'valid',state:state(40)});
  values.set(KEY,'{corrupt primary');
  assert.equal(loadStoredGameResult().status,'corrupt');
  assert.equal(await restoreStoredBackup(),true);
  assert.deepEqual(loadStoredGameResult(),{status:'valid',state:state(40)});
  await deleteStoredGameState();
});
await check('H1-T4c: quota eviction of both history and backup recovers primary',async()=>{
  await deleteStoredGameState();quota=5*1024*1024;
  await saveStoredGameState(state(50));
  await createInternalSnapshot();
  const previous=values.get(KEY)!;
  const target={...state(51),payload:'x'.repeat(400)};
  const targetBytes=encodeGameSave(target).length*2;
  const backupBytes=previous.length*2;
  const historyBytes=values.get(HISTORY)!.length*2;
  assert.ok(historyBytes>0);
  // New primary alone fits; with backup it does not, forcing two evictions.
  quota=targetBytes+Math.max(0,Math.floor(backupBytes/2));
  assert.ok(quota>=targetBytes&&quota<targetBytes+backupBytes);
  const before=rejected;
  await saveStoredGameState(target);
  assert.deepEqual(loadStoredGameResult(),{status:'valid',state:target});
  assert.equal(values.has(HISTORY),false);
  assert.equal(values.has(BACKUP),false);
  assert.ok(rejected>before);
  await deleteStoredGameState();quota=5*1024*1024;
});
await check('H1-T5b: explicit snapshot history rotates at three entries',async()=>{
  await deleteStoredGameState();quota=5*1024*1024;
  for(let n=1;n<=5;n++){
    await saveStoredGameState(state(60+n));
    await createInternalSnapshot();
  }
  const snapshots=await listVersionedSaves();
  assert.equal(snapshots.length,3);
  assert.deepEqual(snapshots.map(x=>(x.state as {season:number}).season),[65,64,63]);
  assert.ok(snapshots.every(x=>x.status==='valid'));
  await deleteStoredGameState();
});
await check('H1 negative control: deliberately incorrect expectation must fail',async()=>{
  await deleteStoredGameState();quota=5*1024*1024;
  await saveStoredGameState(state(70));
  let detected=false;
  try { assert.deepEqual(loadStoredGameResult(),{status:'valid',state:state(71)}); }
  catch(e){ detected=e instanceof assert.AssertionError; }
  assert.equal(detected,true,'negative control failed to detect a wrong state');
  assert.deepEqual(loadStoredGameResult(),{status:'valid',state:state(70)});
  await deleteStoredGameState();
});


await check('H1-T4d: failed backup write does not block active save',async()=>{
  await deleteStoredGameState();quota=5*1024*1024;
  await saveStoredGameState(state(80));
  rejectBackupOnce=true;
  await saveStoredGameState(state(81));
  assert.equal(rejectBackupOnce,false,'backup failure injection must be exercised');
  assert.deepEqual(loadStoredGameResult(),{status:'valid',state:state(81)});
  await deleteStoredGameState();
});


await check('H1-T5c: exact 5 MiB boundary with encoded active state',async()=>{
  await deleteStoredGameState();quota=5*1024*1024;
  const target={...state(90),payload:'m'.repeat(2500000)};
  const encoded=encodeGameSave(target);
  const bytes=encoded.length*2;
  assert.ok(bytes<5*1024*1024,'encoded state must fit simulated quota');
  quota=bytes-1;
  await assert.rejects(saveStoredGameState(target),/QuotaExceededError/);
  assert.equal(loadStoredGameResult().status,'missing');
  quota=bytes;
  await saveStoredGameState(target);
  assert.deepEqual(loadStoredGameResult(),{status:'valid',state:target});
  const used=[...values.values()].reduce((n,v)=>n+v.length*2,0);
  assert.ok(used<=quota);
  console.log(JSON.stringify({boundary:'exact-encoded-primary',bytes,quota,used,rejected}));
  await deleteStoredGameState();quota=5*1024*1024;
});

await check('H1-T5d: physical 5 MiB UTF-16 boundary under/at/over with byte journal',async()=>{
  const limit=5*1024*1024;
  const base={...state(91),payload:''};
  const overhead=encodeGameSave(base).length*2;
  assert.ok(overhead<limit && overhead%2===0);
  // Derive the target using the actual codec, which can switch formats for large saves.
  const probeChars=Math.floor((limit-overhead)/2);
  const probeBytes=encodeGameSave({...base,payload:'x'.repeat(probeChars)}).length*2;
  const exactChars=probeChars+(limit-probeBytes)/2;
  assert.ok(Number.isInteger(exactChars) && exactChars>0);
  assert.equal(encodeGameSave({...base,payload:'x'.repeat(exactChars)}).length*2,limit);
  const journal: Array<{case:string;before:number;after:number;rejected:number;activeBytes:number}> = [];
  for(const [label,delta,shouldPass] of [['under',-1,true],['at',0,true],['over',1,false]] as const){
    await deleteStoredGameState();quota=limit;
    const expected={...base,payload:'x'.repeat(exactChars+delta)};
    const encoded=encodeGameSave(expected);
    const activeBytes=encoded.length*2;
    assert.equal(activeBytes,limit+delta*2);
    const before=[...values.values()].reduce((sum,v)=>sum+v.length*2,0);
    const rejectsBefore=rejected;
    if(shouldPass){
      await saveStoredGameState(expected);
      assert.deepEqual(loadStoredGameResult(),{status:'valid',state:expected});
    }else{
      await assert.rejects(saveStoredGameState(expected),/QuotaExceededError/);
      assert.equal(loadStoredGameResult().status,'missing');
    }
    const after=[...values.values()].reduce((sum,v)=>sum+v.length*2,0);
    assert.equal(after,shouldPass?activeBytes:0);
    journal.push({case:label,before,after,rejected:rejected-rejectsBefore,activeBytes});
  }
  console.log(JSON.stringify({test:'H1-T5d',quotaBytes:limit,journal}));
  await deleteStoredGameState();quota=limit;
});

await check('H1-T4e: interrupted primary write retains previous independent state',async()=>{
  await deleteStoredGameState();quota=5*1024*1024;
  const expectedBefore={...state(101),payload:'before-interruption'};
  const expectedAfter={...state(102),payload:'after-interruption'};
  await saveStoredGameState(expectedBefore);
  const rawBefore=values.get(KEY)!;
  const bytesBefore=[...values.values()].reduce((n,v)=>n+v.length*2,0);
  rejectPrimaryOnce=true;
  await assert.rejects(saveStoredGameState(expectedAfter),/INJECTED_PRIMARY_INTERRUPTION/);
  assert.equal(rejectPrimaryOnce,false,'injected interruption was not exercised');
  assert.equal(values.get(KEY),rawBefore,'primary bytes must be unchanged after interruption');
  assert.deepEqual(loadStoredGameResult(),{status:'valid',state:expectedBefore},'independently constructed expected state must survive');
  const bytesAfter=[...values.values()].reduce((n,v)=>n+v.length*2,0);
  assert.ok(bytesAfter>=rawBefore.length*2);
  console.log(JSON.stringify({test:'H1-T4e',primaryBytesBefore:rawBefore.length*2,primaryBytesAfter:values.get(KEY)!.length*2,totalBytesBefore:bytesBefore,totalBytesAfter:bytesAfter}));
  await saveStoredGameState(expectedAfter);
  assert.deepEqual(loadStoredGameResult(),{status:'valid',state:expectedAfter},'subsequent retry must save new state');
  await deleteStoredGameState();
});

// Controlled negative fixture: the suite MUST exit nonzero and the CI gate MUST reject it.
// This branch is used only by the separate negative-control workflow step.
if(process.env.H1_INJECT_FAILURE==='1'){
  checks.push({test:'H1 gate negative fixture: deliberately injected mismatch',status:'FAIL',error:'INJECTED_NEGATIVE_FIXTURE'});
}
for(const entry of checks)console.log(JSON.stringify(entry));
const failed=checks.filter(x=>x.status==='FAIL');
console.log(JSON.stringify({suite:'AP3-H1-R1',passed:checks.length-failed.length,total:checks.length,failed:failed.length}));
if(failed.length)process.exitCode=1;
