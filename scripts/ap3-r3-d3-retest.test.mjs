import test from 'node:test';
import assert from 'node:assert/strict';
import {isViableStadiumStep,canPreserveStadiumStep,selectAffordableStaffing} from './ap3-r3-d3-retest.mjs';
test('stage 500 seats only if demand, reserve and positive margin all exist',()=>{
 const x={cash:1000000,reserve:500000,demand:1000,capacity:500,stepCost:500000,netChange:100};
 assert.equal(isViableStadiumStep(x),true);
 assert.equal(isViableStadiumStep({...x,cash:999999}),false);
 assert.equal(isViableStadiumStep({...x,demand:500}),false);
 assert.equal(isViableStadiumStep({...x,netChange:0}),false);
});
test('optional purchases preserve the existing forward reserve plus real stadium cost',()=>{
 assert.equal(canPreserveStadiumStep({cash:1800000,purchaseCost:300000,required:1000000,stepCost:500000}),true);
 assert.equal(canPreserveStadiumStep({cash:1799999,purchaseCost:300000,required:1000000,stepCost:500000}),false);
});
test('choose the highest affordable staffing level, rather than always zero',()=>{
 const x=[{level:0,averageWeekNet:10000},{level:4,averageWeekNet:-10000},{level:5,averageWeekNet:-30000}];
 const d=selectAffordableStaffing(x,750000,500000);
 assert.equal(d.level,4);assert.equal(d.projectedCash,530000);assert.equal(d.fallback,false);
});
test('cash shortage when every staffing choice fails is explicit, never manufactured funds',()=>{
 const d=selectAffordableStaffing([{level:5,averageWeekNet:-50000},{level:0,averageWeekNet:-5000}],400000,500000);
 assert.equal(d.level,0);assert.equal(d.projectedCash,290000);assert.equal(d.fallback,true);
});
test('projected end cash exactly equal to reserve is allowed',()=>{
 assert.equal(selectAffordableStaffing([{level:0,averageWeekNet:10},{level:5,averageWeekNet:0}],500000,500000).level,5);
});
