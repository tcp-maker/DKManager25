/** AP3 H1 / R1: independent browser-storage assertions. No game code changes. */
import assert from 'node:assert/strict';
import { saveStoredGameState, loadStoredGameResult, loadStoredBackupResult, restoreStoredBackup, deleteStoredGameState, createInternalSnapshot, listVersionedSaves } from '../src/platform/storage';
import { encodeGameSave, decodeGameSave } from '../src/platform/saveCodec';

const KEY='dkmanager25_gamestate', BACKUP=KEY+'_backup', HISTORY=KEY+'_history_v1';
const values=new Map<string,string>();
let quota=5*1024*1024, rejected=0;
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  getItem:(key:string)=>values.get(key)??null,
  removeItem:(key:string)=>{values.delete(key);},
  setItem:(key:string,value:string)=>{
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
  // Preserve a valid history snapshot and set a deterministic quota one byte
  // above the current total. The next primary write is larger and must retry
  // after optional history is evicted. No malformed JSON is introduced.
  const baseline=values.get(KEY)!;
  const bytes=[...values.values()].reduce((n,v)=>n+v.length*2,0);
  quota=bytes+1;
  const before=rejected;
  const target={...state(4),padding:'q'.repeat(1000)};
  await saveStoredGameState(target);
  assert.deepEqual(loadStoredGameResult(),{status:'valid',state:target});
  assert.ok(rejected>before,'quota recovery was not exercised');
  assert.equal(values.get(HISTORY),undefined,'optional history must be evicted to recover quota');
  assert.ok(baseline.length>0);
  await deleteStoredGameState();
});
for(const entry of checks)console.log(JSON.stringify(entry));
const failed=checks.filter(x=>x.status==='FAIL');
console.log(JSON.stringify({suite:'AP3-H1-R1',passed:checks.length-failed.length,total:checks.length,failed:failed.length}));
if(failed.length)process.exitCode=1;
