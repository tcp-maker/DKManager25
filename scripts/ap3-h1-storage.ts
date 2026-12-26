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


/** H1-T4f/T5e: the actual codec chooses plain JSON or dictionary packing.
 * The two independently built fixtures deliberately exercise both formats.
 * Journal bytes model UTF-16 values, not the physical quota of every browser.
 */
const measuredBytes = () => [...values].reduce((sum,[,raw])=>sum+raw.length*2,0);
const storageEvidence = () => ({
  bytes:measuredBytes(), quota, rejected,
  byKey:Object.fromEntries([...values].map(([key,raw])=>[key,raw.length*2])),
  keys:[...values.keys()].sort()
});
const encodedFixture = (kind:'small'|'packed',n:number, pressure=false) => ({
  ...state(n),
  leagueMatches:Array.from({length:kind==='packed'?(pressure?8000:3000):3},(_,i)=>({
    id:i,season:n,homeTeam:'Independent H1 fixture home club',
    awayTeam:'Independent H1 fixture away club',
    outcome:i%3===0?'Home victory':'Away victory',
    description:'Reproducible archive match event with a long repeated value for dictionary compression'.repeat(pressure?1:4),
    eventScore:i%5,week:i%22+1
  }))
});
for(const kind of ['small','packed'] as const){
  const assertFormat=(expected:ReturnType<typeof encodedFixture>)=>{
    const encoded=encodeGameSave(expected);
    const raw=JSON.stringify(expected);
    if(kind==='packed'){
      assert.ok(raw.length>=600000,'large fixture must exceed packing threshold');
      assert.equal(JSON.parse(encoded).format,'dkm-dictionary-1','large fixture must actually use packed codec');
      assert.ok(encoded.length<raw.length);
    }else{
      assert.ok(raw.length<600000);
      assert.equal(encoded,raw,'small fixture must actually use plain JSON');
    }
    assert.deepEqual(decodeGameSave(encoded),expected);
    return encoded;
  };
  await check('H1-T5e '+kind+': below, exactly at and above encoded quota with existing save',async()=>{
    const journal=[];
    try{
      for(const [label,delta,shouldPass] of [['under',2,true],['at',0,true],['over',-2,false]] as const){
        await deleteStoredGameState();quota=5*1024*1024;
        const previous=encodedFixture(kind,110),next=encodedFixture(kind,111);
        const priorRaw=assertFormat(previous),nextRaw=assertFormat(next);
        await saveStoredGameState(previous);
        await createInternalSnapshot();
        assert.equal(values.get(KEY),priorRaw);
        assert.ok(values.has(HISTORY),'must start with valid history');
        quota=nextRaw.length*2+delta;
        const before=storageEvidence();
        if(shouldPass){
          await saveStoredGameState(next);
          assert.deepEqual(loadStoredGameResult(),{status:'valid',state:next});
          assert.ok(measuredBytes()<=quota);
        }else{
          await assert.rejects(saveStoredGameState(next),/QuotaExceededError/);
          assert.equal(values.get(KEY),priorRaw,'unrecoverable quota failure must not change active bytes');
          assert.deepEqual(loadStoredGameResult(),{status:'valid',state:previous});
        }
        const after=storageEvidence();
        assert.ok(after.rejected>before.rejected,'fixture must exercise quota rejection');
        const entry={label,expectedBytes:nextRaw.length*2,before,after,rejections:after.rejected-before.rejected};
        journal.push(entry);
        if(!shouldPass){
          quota=nextRaw.length*2;
          const retryBefore=storageEvidence();
          await saveStoredGameState(next);
          assert.deepEqual(loadStoredGameResult(),{status:'valid',state:next});
          assert.ok(measuredBytes()<=quota);
          journal.push({label:'recovery-at-exact-quota',before:retryBefore,after:storageEvidence()});
        }
      }
      console.log(JSON.stringify({test:'H1-T5e',kind,journal}));
    }finally{quota=5*1024*1024;await deleteStoredGameState();}
  });

  await check('H1-T4f '+kind+': rotated snapshots, interrupted write and recovery',async()=>{
    const journal=[];
    try{
      await deleteStoredGameState();quota=5*1024*1024;
      for(let n=121;n<=125;n++){
        const expected=encodedFixture(kind,n);assertFormat(expected);
        const before=storageEvidence();
        await saveStoredGameState(expected);
        assert.deepEqual(loadStoredGameResult(),{status:'valid',state:expected});
        await createInternalSnapshot();
        const histories=await listVersionedSaves();
        assert.ok(histories.length<=3);
        assert.ok(histories.every(h=>h.status==='valid'));
        assert.deepEqual(histories[0].state,expected);
        if(n>=124)assert.deepEqual(histories.map(h=>(h.state as {season:number}).season),[n,n-1,n-2]);
        const after=storageEvidence();
        assert.equal(after.rejected,before.rejected,'rotation fixture should fit physical 5 MiB budget');
        assert.ok(after.bytes<=quota);
        journal.push({step:'save-and-snapshot',season:n,before,after,snapshots:histories.map(h=>(h.state as {season:number}).season)});
      }
      const previous=encodedFixture(kind,125), next=encodedFixture(kind,126);
      const oldRaw=values.get(KEY),oldHistory=values.get(HISTORY);
      assert.ok(oldRaw&&oldHistory);
      const before=storageEvidence();
      rejectPrimaryOnce=true;
      await assert.rejects(saveStoredGameState(next),/INJECTED_PRIMARY_INTERRUPTION/);
      assert.equal(rejectPrimaryOnce,false);
      assert.equal(values.get(KEY),oldRaw);
      assert.equal(values.get(HISTORY),oldHistory,'interrupted primary write must not rotate history');
      assert.deepEqual(loadStoredGameResult(),{status:'valid',state:previous});
      // Backup is explicitly refreshed to the previously active state before primary write.
      assert.deepEqual(loadStoredBackupResult(),{status:'valid',state:previous});
      journal.push({step:'injected-interruption',before,after:storageEvidence()});
      const retryBefore=storageEvidence();
      await saveStoredGameState(next);
      assert.deepEqual(loadStoredGameResult(),{status:'valid',state:next});
      assert.deepEqual(loadStoredBackupResult(),{status:'valid',state:previous});
      assert.deepEqual((await listVersionedSaves()).map(h=>(h.state as {season:number}).season),[125,124,123]);
      journal.push({step:'retry',before:retryBefore,after:storageEvidence()});
      console.log(JSON.stringify({test:'H1-T4f',kind,journal}));
    }finally{rejectPrimaryOnce=false;quota=5*1024*1024;await deleteStoredGameState();}
  });
}


await check('H1-T5f packed: optional snapshot quota pressure must preserve active state',async()=>{
  const journal=[];let explicitRejections=0;
  try{
    await deleteStoredGameState();quota=5*1024*1024;
    for(let n=131;n<=135;n++){
      const expected=encodedFixture('packed',n,true);
      assert.equal(JSON.parse(encodeGameSave(expected)).format,'dkm-dictionary-1');
      const saveBefore=storageEvidence();
      await saveStoredGameState(expected);
      assert.deepEqual(loadStoredGameResult(),{status:'valid',state:expected});
      const primary=values.get(KEY),backup=values.get(BACKUP),history=values.get(HISTORY);
      const before=storageEvidence();
      let snapshotStatus='saved';
      try{await createInternalSnapshot();}
      catch(error){
        assert.match(String(error),/QuotaExceededError/,'only real quota pressure may reject optional snapshot');
        explicitRejections++;
        snapshotStatus='quota-rejected';
        assert.equal(values.get(HISTORY),history,'failed optional snapshot must not alter existing history');
      }
      assert.equal(values.get(KEY),primary);
      assert.equal(values.get(BACKUP),backup);
      assert.deepEqual(loadStoredGameResult(),{status:'valid',state:expected});
      const snapshots=await listVersionedSaves();
      assert.ok(snapshots.length<=3 && snapshots.every(h=>h.status==='valid'));
      const after=storageEvidence();
      assert.ok(after.bytes<=quota);
      if(snapshotStatus==='quota-rejected')assert.ok(after.rejected>before.rejected);
      journal.push({season:n,snapshotStatus,saveBefore,before,after,historyCount:snapshots.length});
    }
    assert.ok(explicitRejections>0,'large pressured fixture must observe real explicit-snapshot rejection');
    console.log(JSON.stringify({test:'H1-T5f',explicitRejections,journal}));
  }finally{quota=5*1024*1024;await deleteStoredGameState();}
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
