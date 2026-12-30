import React from '../../ap3-v217-sustainable-cover-pilot/node_modules/react';
import {createRoot} from '../../ap3-v217-sustainable-cover-pilot/node_modules/react-dom/client';
import {GameProvider,useGame} from '../../ap3-v217-sustainable-cover-pilot/src/context/GameContext';
import SaveBackup from '../../ap3-v217-sustainable-cover-pilot/src/components/SaveBackup';
import {decodeGameSave} from '../../ap3-v217-sustainable-cover-pilot/src/platform/saveCodec';
import {loadStoredGameResult} from '../../ap3-v217-sustainable-cover-pilot/src/platform/storage';
const api:any={};
Object.assign(globalThis,{AP0UI:api});
const getFixture=async(name:string)=>decodeGameSave(await (await fetch('/fixture/'+name)).text());
api.backupFor=async(name:string)=>JSON.stringify({format:'dkmanager25-backup',version:1,gameState:await getFixture(name)},null,2);
api.persisted=()=>loadStoredGameResult();
api.raw=()=>localStorage.getItem('dkmanager25_gamestate');
api.directRead=(raw:string)=>{const prev=localStorage.getItem('dkmanager25_gamestate');try{localStorage.setItem('dkmanager25_gamestate',raw);return loadStoredGameResult().status;}finally{if(prev)localStorage.setItem('dkmanager25_gamestate',prev);else localStorage.removeItem('dkmanager25_gamestate');}};
function Probe(){const {gameState,saveStatus}=useGame();api.state=gameState;api.status=saveStatus;return <SaveBackup/>}
const name=new URL(location.href).searchParams.get('initial')??'hold';
if(name==='stored')createRoot(document.getElementById('root')!).render(<GameProvider><Probe/></GameProvider>);
else getFixture(name).then(state=>createRoot(document.getElementById('root')!).render(<GameProvider initialState={state}><Probe/></GameProvider>));
