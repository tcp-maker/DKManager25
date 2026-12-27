import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createNewClubGameState, getCurrentFixture, getUpcomingCupFixture, loadGameState } from '../context/GameContext';
import { LEAGUES } from './leagues';
import { getTeamSquadRecord } from './players';
import { calculateClubSolvency, calculateLoanOffer, calculateSquadValue } from '../lib/economy';
import { getWeekForecast } from '../lib/economyPreview';
import { recommendLineup } from '../lib/formations';
import { withAp2Harness } from './ap2Harness';

const club=LEAGUES[3].teams[0];
const stressState=()=>{
  const base=createNewClubGameState(club);
  const players=getTeamSquadRecord(club);
  return {...base,squad:{clubId:club.id,players},startingLineup:recommendLineup(Object.values(players),base.formation)};
};

it('AP2.1: actual loan authorization, cash/debt transfer, one loan and one interest/repayment per week',()=>{
  withAp2Harness(9001,h=>{
    const initial=stressState();
    h.mount(initial);assert.equal(h.actions().restoreGameState(initial),true);
    const before=h.read();
    const offer=calculateLoanOffer({cash:before.budget,debt:before.economy.debt,
      stadiumBookValue:before.economy.stadiumBookValue,squadValue:calculateSquadValue(before.squad.players)});
    assert.ok(offer.amount>0);
    const unchanged=h.primary();
    assert.notEqual(h.actions().takeLoan(offer.amount+1),null);assert.equal(h.primary(),unchanged);
    const amount=Math.min(100_000,offer.amount);
    assert.equal(h.actions().takeLoan(amount),null);
    const after=h.read();
    assert.equal(after.budget,before.budget+amount);assert.equal(after.economy.debt,before.economy.debt+amount);
    const duplicate=h.primary();assert.notEqual(h.actions().takeLoan(1),null);assert.equal(h.primary(),duplicate);
    const fixture=getCurrentFixture(after);assert.ok(fixture);
    h.actions().recordMatchResult(fixture,1,1);
    const cup=getUpcomingCupFixture(h.read());if(cup)h.actions().recordMatchResult(cup,0,1);
    const pre=h.read(),forecast=getWeekForecast(pre);
    assert.notEqual(h.actions().handleNextWeek('1-1'),null);
    const settled=h.read();
    assert.equal(settled.budget,forecast.cashAfterSettlement);assert.equal(settled.economy.debt,amount-forecast.principalRepayment);
    const entries=settled.economy.transactions.filter(t=>t.season===1&&t.week===1);
    assert.equal(entries.filter(t=>t.category==='interest').reduce((n,t)=>n+t.amount,0),forecast.interestCost);
    assert.equal(entries.filter(t=>t.category==='loan_repayment').reduce((n,t)=>n+t.amount,0),forecast.principalRepayment);
    const saved=h.primary();assert.equal(h.actions().handleNextWeek('1-1'),null);assert.equal(h.primary(),saved);
    assert.equal(h.reload().economy.debt,settled.economy.debt);
  });
});

it('AP2.1: controlled distressed-club boundary, real loss settlement, irreversible bankruptcy after reload',()=>{
  withAp2Harness(9002,h=>{
    const initial=stressState();
    // Deliberate adverse fixture, not a representative starting career.
    const players=Object.fromEntries(Object.entries(initial.squad.players).map(([id,p])=>[id,{...p,salary:Math.max(p.salary,45_000)}]));
    const gross=calculateSquadValue(players)+initial.economy.stadiumBookValue;
    const edge=Math.floor(-gross/2)-gross;
    assert.equal(calculateClubSolvency(edge+1,calculateSquadValue(players),initial.economy.stadiumBookValue,0).isBankrupt,false);
    assert.equal(calculateClubSolvency(edge,calculateSquadValue(players),initial.economy.stadiumBookValue,0).isBankrupt,true);
    assert.equal(calculateClubSolvency(edge-1,calculateSquadValue(players),initial.economy.stadiumBookValue,0).isBankrupt,true);
    const stressed=loadGameState({...initial,budget:edge+1,squad:{clubId:club.id,players}});
    assert.ok(stressed);assert.equal(stressed.economy.isBankrupt,false);
    h.mount(stressed);assert.equal(h.actions().restoreGameState(stressed),true);
    assert.notEqual(h.actions().takeLoan(1),null);
    const first=getCurrentFixture(h.read());assert.ok(first);h.actions().recordMatchResult(first,0,4);
    const cup=getUpcomingCupFixture(h.read());if(cup)h.actions().recordMatchResult(cup,0,4);
    const forecast=getWeekForecast(h.read());assert.ok(forecast.net<0,'adverse fixture did not create a loss');
    assert.equal(forecast.projectedSolvency.isBankrupt,true);
    assert.notEqual(h.actions().handleNextWeek('1-1'),null);
    const closed=h.read();assert.equal(closed.budget,forecast.cashAfterSettlement);assert.equal(closed.economy.isBankrupt,true);
    assert.equal(h.reload().economy.isBankrupt,true);
    const saved=h.primary();assert.equal(h.actions().handleNextWeek(),null);assert.notEqual(h.actions().takeLoan(1),null);
    assert.equal(h.primary(),saved);
  });
});
