import test from 'node:test';
import assert from 'node:assert/strict';
import {annualizedRecruitmentCost,replacementProvision} from './ap3-r3-lifecycle.mjs';
const p=(id,position,age,price=0)=>({id,position,age,price});
const targets={GK:1,DF:4,MF:4,FW:2};
test('annualized player cost penalizes short remaining life without excluding lawful emergency candidates',()=>{
 assert.ok(annualizedRecruitmentCost(600000,15000,24,40)<annualizedRecruitmentCost(400000,15000,39,40));
 assert.equal(annualizedRecruitmentCost(400000,15000,39,40),730000);
});
test('no imminent retirements means no provision, even with pre-existing natural gaps',()=>{
 assert.deepEqual(replacementProvision([p('a','GK',37)],[],40,targets),{cost:0,unpriced:0,needs:{GK:0,DF:0,MF:0,FW:0}});
});
test('two-year forecast prices each incremental shortfall against non-retiring distinct market players',()=>{
 const owned=[p('a','GK',38),p('b','DF',39),p('c','DF',20)];
 const market=[p('a','GK',20,100),p('new','GK',22,500),p('old','GK',38,50),p('d','DF',20,300)];
 assert.deepEqual(replacementProvision(owned,market,40,targets),{cost:800,unpriced:0,needs:{GK:1,DF:1,MF:0,FW:0}});
});
test('a young replacement already signed reduces future shortfall and excludes its price',()=>{
 const owned=[p('a','GK',39),p('new','GK',22,500)];
 assert.deepEqual(replacementProvision(owned,[p('new','GK',22,500)],40,targets),{cost:0,unpriced:0,needs:{GK:0,DF:0,MF:0,FW:0}});
});
test('lack of a viable market replacement is explicit, never zero-cost invented funds',()=>{
 const r=replacementProvision([p('a','FW',39),p('b','FW',38)],[p('old','FW',39,10),p('one','FW',20,100)],40,targets);
 assert.equal(r.cost,100);assert.equal(r.unpriced,1);assert.equal(r.needs.FW,2);
});
