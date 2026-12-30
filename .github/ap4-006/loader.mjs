import { registerHooks } from 'node:module';
import { existsSync,readFileSync } from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import ts from '../../node_modules/typescript/lib/typescript.js';
const arm=process.env.AP4_ARM??'A0';
const rankArms=['R1','L1','RL1'];
const popArms=[];
if(!['A0',...rankArms,...popArms].includes(arm))throw Error('invalid arm');
function replaceOnce(s,a,b){if(s.split(a).length!==2)throw Error('unexpected V217 source');return s.replace(a,b);}
registerHooks({resolve(spec,ctx,next){try{return next(spec,ctx);}catch(e){if(!spec.startsWith('.')||!ctx.parentURL?.startsWith('file:'))throw e;const url=new URL(spec,ctx.parentURL);for(const suffix of ['.ts','.tsx','/index.ts','/index.tsx']){let candidate=fileURLToPath(url)+suffix; if(existsSync(candidate))return {url:pathToFileURL(candidate).href,shortCircuit:true};}throw e;}},load(url,ctx,next){
if(url.startsWith('file:')&&url.endsWith('.json')&&!url.includes('/node_modules/'))return {source:'export default '+readFileSync(fileURLToPath(url),'utf8'),format:'module',shortCircuit:true};
if(url.startsWith('file:')&&/\.tsx?$/.test(url)){let path=fileURLToPath(url),code=readFileSync(path,'utf8');
if(path.endsWith('/src/data/ap2CareerMatrix.test.ts')&&rankArms.includes(arm)){code=replaceOnce(code,`const rank=(p:Player,strategy:number)=>strategy===0
  ? -(cost(p)+22*p.salary)
  : strategy===1 ? p.asi/Math.max(1,cost(p)+22*p.salary) : p.asi;`,`const rank=(p:Player,strategy:number)=>{
  const rem=Math.max(1,Math.min(4,40-p.age));
  const longevity=.65+.35*rem/4;
  const c=cost(p)/rem+22*p.salary;
  return strategy===0?-c:strategy===1?p.asi*longevity*longevity/Math.max(1,c):p.asi*longevity;
};`);}
if(path.endsWith('/src/data/ap2CareerMatrix.test.ts')&&['R1','RL1'].includes(arm)){
  code=replaceOnce(code,'let p=ordered(available,strategyIndex)[0];',`const age38Count=Object.values(before.squad.players).filter(x=>x.position===position&&x.age>=38).length;
        const eligible=required?available.filter(x=>x.age<39):available.filter(x=>x.age<39&&(x.age<38||age38Count===0));
        let p=ordered(eligible,strategyIndex)[0];
        if(!p&&required)p=ordered(available,strategyIndex)[0];`);
}
if(path.endsWith('/src/data/ap2CareerMatrix.test.ts')&&['L1','RL1'].includes(arm)){
  code=replaceOnce(code,`const reserve=s.season===1&&s.week===1?initialReserve:Math.max(strategy.reserveMin,Math.round(calculateSquadWageBill(s.squad.players)*strategy.stressWeeks));
        const severe=s.budget<reserve&&getWeekForecast(s).averageWeekNet<0;`,`const baseReserve=s.season===1&&s.week===1?initialReserve:Math.max(strategy.reserveMin,Math.round(calculateSquadWageBill(s.squad.players)*strategy.stressWeeks));
        const imminent=Object.values(s.squad.players).filter(p=>p.age>=39).length;
        const reserve=baseReserve+100_000*imminent;
        const missingStarter=positions.some((pos,i)=>positionCount(s,pos)<starters[i]);
        const severe=(s.budget<reserve&&getWeekForecast(s).averageWeekNet<0)||(missingStarter&&s.budget<baseReserve+250_000);`);
}
if(path.endsWith('/src/lib/academy.ts')&&popArms.includes(arm)){code=replaceOnce(code,'nextMarket[id]=createGeneratedYouth(id,player.primaryRole,randomInt(rng,16,20),randomInt(rng,43,62));',`const age=randomInt(rng,16,20);
    const q=rng();
    const asi=q<.05?30+Math.floor(q/.05*6):q>=.95?70+Math.min(5,Math.floor((q-.95)/.05*6)):43+Math.min(19,Math.floor((q-.05)/.90*20));
    nextMarket[id]=createGeneratedYouth(id,player.primaryRole,age,asi);`);}
let source=ts.transpileModule(code,{fileName:path,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX}}).outputText;return{source,format:'module',shortCircuit:true};}return next(url,ctx);}});
