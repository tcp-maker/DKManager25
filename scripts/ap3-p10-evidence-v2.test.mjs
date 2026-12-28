import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {checkManagerWeek,aggregateP10,classifyP10} from './ap3-p10-evidence-v2.mjs';
const p=(id,position='DF')=>({id,position});
const snap=(cash,roster,debt=0)=>({cash,debt,roster});
const s0=snap(1000,[p('a')]),s1=snap(900,[p('a'),p('b','FW')]),s2=snap(900,[p('a'),p('b','FW'),p('c','GK')]);
const action=(ordinal,kind,id,before,after,success=true)=>({season:1,week:1,ordinal,action:{kind,id},success,before,after});
const actions=[action(1,'buy','b',s0,s1),action(2,'academy-sign','c',s1,s2)];
const boundary={season:1,week:1,before:s0,after:s2,actionCount:2,academySigned:1};
test('real market then academy acquisition is accepted without false academy-first chronology',()=>{
 const r=checkManagerWeek(boundary,actions);assert.equal(r.ok,true);assert.equal(r.academy,1);assert.equal(r.market,1);
});
test('action omissions, duplicate ordinals, mismatched player identity and wrong academy count are rejected',()=>{
 assert.equal(checkManagerWeek(boundary,actions.slice(1)).ok,false);
 assert.equal(checkManagerWeek(boundary,[actions[0],{...actions[1],ordinal:1}]).ok,false);
 assert.equal(checkManagerWeek(boundary,[actions[0],{...actions[1],action:{kind:'academy-sign',id:'invented'}}]).ok,false);
 assert.equal(checkManagerWeek({...boundary,academySigned:2},actions).ok,false);
 assert.equal(checkManagerWeek(boundary,[actions[0],{...actions[1],before:s0}]).ok,false);
});
test('no-action boundary, invalid price and failed action changing roster',()=>{
 assert.ok(checkManagerWeek({...boundary,before:s0,after:s0,actionCount:0,academySigned:0},[]).ok);
 assert.equal(checkManagerWeek(boundary,[{...actions[0],success:false},actions[1]]).ok,false);
 assert.equal(checkManagerWeek({...boundary,after:snap(1000,s1.roster),actionCount:1,academySigned:0},[action(1,'buy','b',s0,snap(1000,s1.roster))]).ok,false);
 assert.equal(checkManagerWeek(null,[]).ok,false);
});
test('P10 aggregate requires all 12 exact cases, same revision, matches and actual shortage recovery',()=>{
 const plan=JSON.parse(readFileSync(new URL('./ap3-reference/ap3-candidate-test-plan.json',import.meta.url)));
 const names=['Superliga','1. division','2. division','3. division'];
 const reports=plan.jobs.filter(j=>j.group==='P10').map((j,i)=>({scenarioId:j.id,job:j,club:'club'+j.division,divisionName:names[j.division],revision:'a'.repeat(40),status:'PASS',shortageRecovery:i===0}));
 assert.equal(aggregateP10(reports).status,'PASS');
 assert.equal(aggregateP10(reports.slice(1)).status,'INCOMPLETE');
 assert.equal(aggregateP10([reports[0],...reports.slice(0,-1)]).status,'INCOMPLETE');
 assert.equal(aggregateP10(reports.map((r,i)=>i===0?{...r,revision:'b'.repeat(40)}:r)).status,'INCOMPLETE');
 assert.equal(aggregateP10(reports.map(r=>({...r,shortageRecovery:false}))).status,'FAIL');
 assert.equal(aggregateP10(reports.map((r,i)=>i===0?{...r,status:'FAIL'}:r)).status,'FAIL');
 assert.equal(classifyP10({},[],null).status,'INCOMPLETE');
});
