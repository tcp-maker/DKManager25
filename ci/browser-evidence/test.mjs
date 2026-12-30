import sparticuz from '@sparticuz/chromium';
import {chromium} from 'playwright-core';
import {build} from '../../ap0_stadium_retest/tooling/node_modules/esbuild/lib/main.js';
import {isDeepStrictEqual as equal} from 'node:util';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const dir=path.dirname(fileURLToPath(import.meta.url)),root=path.dirname(dir);
await build({entryPoints:[path.join(dir,'entry.tsx')],bundle:true,format:'iife',platform:'browser',target:'chrome120',define:{'process.env.NODE_ENV':'"production"'},outfile:path.join(dir,'bundle.js')});
const fixtures={hold:'stadium-d0-balanced-ap3-material-v1-a-s20-hold',economy:'economy-d2-balanced-ap3-material-v1-a-s20-legacy'};
const raw=Object.fromEntries(await Promise.all(Object.entries(fixtures).map(async([k,v])=>[k,await fs.readFile(path.join(root,'fixtures',v,'terminal-primary.raw'))])));
const js=await fs.readFile(path.join(dir,'bundle.js'),'utf8'),errors=[],result={purpose:'AP0:3 cumulative, actual current-candidate SaveBackup UI and GameProvider in isolated Chromium, not physical iOS/Android or published PWA',sourceRevision:'062c2e75f3184a3d87e668ef6723a6e5ba038d19',productRevision:'0133373591b7b23c9f725e4df6221c75c5adadea',fixtureRun:52781037625,tests:{}};
const stateJSON=x=>JSON.parse(JSON.stringify(x));
const browser=await chromium.launch({executablePath:await sparticuz.executablePath(),headless:true,args:sparticuz.args.filter(a=>!['--disable-web-security','--allow-running-insecure-content','--disable-site-isolation-trials'].includes(a))});
const context=await browser.newContext({acceptDownloads:true});
await context.route('http://ap03-current.test/**',async route=>{
 const p=new URL(route.request().url()).pathname;
 if(p==='/')return route.fulfill({contentType:'text/html; charset=utf-8',body:'<!doctype html><meta charset="utf-8"><div id="root"></div><script src="/bundle.js"></script>'});
 if(p==='/bundle.js')return route.fulfill({contentType:'application/javascript; charset=utf-8',body:js});
 if(p.startsWith('/fixture/')&&raw[p.slice(9)])return route.fulfill({contentType:'application/json; charset=utf-8',body:raw[p.slice(9)]});
 return route.fulfill({status:404});
});
async function open(mode){
 const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));page.on('dialog',d=>d.accept());await page.goto('http://ap03-current.test/?initial='+mode);
 await page.waitForFunction(()=>globalThis.AP0UI?.status==='saved');
 return page;
}
async function verified(page){
 const state=stateJSON(await page.evaluate(()=>globalThis.AP0UI.state));
 const stored=await page.evaluate(()=>globalThis.AP0UI.persisted());assert.equal(stored.status,'valid');assert.ok(equal(stored.state,state));
 return state;
}
async function importFile(page,buffer,club){
 await page.locator('input[aria-label="Vælg sikkerhedskopi"]').setInputFiles({name:'ap03-backup.json',mimeType:'application/json',buffer});
 await page.getByText('Spillet er indlæst. Vent på Gemt, før du lukker spillet.',{exact:true}).waitFor();
 await page.waitForFunction(id=>globalThis.AP0UI?.state?.selectedClub?.id===id&&globalThis.AP0UI?.status==='saved',club);
 return verified(page);
}
try{
 let p=await open('hold');const before=await verified(p);
 const [download]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:'Eksportér spil',exact:true}).click()]);
 const exported=await fs.readFile(await download.path());const doc=JSON.parse(exported.toString());assert.equal(doc.format,'dkmanager25-backup');assert.equal(doc.version,1);assert.ok(equal(doc.gameState,before));assert.ok(exported.length<10*1024*1024);
 result.tests.export={status:'PASS',bytes:exported.length,exactState:true};
 const other=Buffer.from(await p.evaluate(()=>globalThis.AP0UI.backupFor('economy')));const otherDoc=JSON.parse(other.toString());assert.notEqual(otherDoc.gameState.selectedClub.id,doc.gameState.selectedClub.id);
 assert.ok(equal(await importFile(p,other,otherDoc.gameState.selectedClub.id),otherDoc.gameState));
 assert.ok(equal(await importFile(p,exported,doc.gameState.selectedClub.id),doc.gameState));
 result.tests.importRoundtrip={status:'PASS',differentClub:true,exactState:true};
 await p.close();p=await open('stored');assert.ok(equal(await verified(p),doc.gameState));
 result.tests.closeReopen={status:'PASS',noFixtureInjected:true,exactState:true};
 await p.close();assert.equal(errors.length,0);result.status='PASS';
}catch(e){result.status='FAIL';result.error=String(e);result.stack=e.stack;process.exitCode=1}
finally{await context.close();await browser.close();result.pageErrors=errors;result.browserVersion=browser.version();await fs.writeFile(path.join(dir,'result.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2))}
