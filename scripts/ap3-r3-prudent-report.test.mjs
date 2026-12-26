import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decompose} from './ap3-r3-prudent-report.mjs';
function ledger(season,cash){
 return {season,week:22,openingCash:cash-50,closingCash:cash,cashDelta:50,ledgerNet:50,deltaVsSeasonLabel:0,debt:0,stadiumCapacity:500,squadSize:11,byCategory:{'income:sponsor':200,'expense:wages':100,'expense:stadium_upgrade':50}};
}
test('ordinary accounts exclude investment and show high reserve',()=>{
 const d=decompose([1,2,3,4,5].map(i=>ledger(i,200+i*50)));
 assert.equal(d.windows[0].I,1000);assert.equal(d.windows[0].E,500);
 assert.equal(d.windows[0].byCategory['expense:stadium_upgrade'],250);
 assert.equal(d.windows[0].reserve,4.5);assert.equal(d.windows[0].reserveExcess,150);
 assert.equal(d.windows[0].reserveShortfall,0);assert.equal(d.windows[0].weightBalance,1/3);
});
test('shortfall and incomplete windows are preserved',()=>{
 const d=decompose([1,2,3,4,5].map(i=>ledger(i,10)));
 assert.equal(d.windows[0].reserveShortfall,15);assert.equal(d.windows[0].reserveExcess,0);
 assert.equal(d.windows[1].complete,false);
});
test('ledger mismatch rejects',()=>assert.throws(()=>decompose([{...ledger(1,100),cashDelta:0}])));
