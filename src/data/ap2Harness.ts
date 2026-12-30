import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { GameProvider, loadGameState, useGame, type GameState } from '../context/GameContext';
import { loadStoredGameState } from '../platform/storage';
import { createKeyedTestStorage } from './keyedTestStorage';

export const seededRng = (seed:number) => {
  let n = seed >>> 0;
  return () => { n = (Math.imul(n,1664525)+1013904223)>>>0; return n/4294967296; };
};

export const withAp2Harness = <T>(seed:number, fn:(h:{
  mount:(state:GameState)=>void; read:()=>GameState;
  reload:()=>GameState; actions:()=>ReturnType<typeof useGame>; primary:()=>string|null;
})=>T):T => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const originalRandom = Math.random;
  let saved:string|null = null;
  let actions!:ReturnType<typeof useGame>;
  const Capture=()=>{actions=useGame();return null;};
  const mount=(state:GameState)=>{renderToString(createElement(GameProvider,{initialState:state,children:createElement(Capture)}));};
  const read=()=>{const state=loadStoredGameState() as GameState|null; assert.ok(state?.selectedClub,'primary save missing/invalid'); return state;};
  const reload=()=>{const state=loadGameState(); assert.ok(state?.selectedClub,'reload failed'); mount(state);return state;};
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:createKeyedTestStorage(()=>saved,value=>{saved=value;})});
  Math.random=seededRng(seed);
  try {return fn({mount,read,reload,actions:()=>actions,primary:()=>saved});}
  finally {
    Math.random=originalRandom;
    if(descriptor)Object.defineProperty(globalThis,'localStorage',descriptor);
    else Reflect.deleteProperty(globalThis,'localStorage');
  }
};
