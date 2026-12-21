import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createNewClubGameState, GameProvider, loadGameState, purchasePlayer, sellOwnedPlayer } from '../context/GameContext';
import { LEAGUES } from './leagues';
import { calculateAttendanceEstimate, calculatePeriodSummary, calculateSeasonSummary, createEconomyTransaction } from '../lib/economy';
import { compactEconomyJournal, getAccountingEntries, getArchivedTransactionCount, normalizeArchivedWeeks, RECENT_TRANSACTION_LIMIT } from '../lib/economyHistory';
import EconomyView from '../components/EconomyView';
import ClubView from '../components/ClubView';
import SeasonAccountsTable from '../components/SeasonAccountsTable';
import type { EconomyTransaction } from '../types/economy';

const club=LEAGUES[0].teams[0];
const reload=(state:unknown)=>loadGameState(JSON.parse(JSON.stringify(state)))!;
const entries=(season:number,week:number,start:number):EconomyTransaction[]=>[
  createEconomyTransaction(start,season,week,'income','sponsor',200000,'Sponsor'),
  createEconomyTransaction(start+1,season,week,'expense','wages',150000,'Løn'),
  createEconomyTransaction(start+2,season,week,'income','ticket_sales',180000,'Liga'),
  createEconomyTransaction(start+3,season,week,'income','cup_ticket_sales',120000,'Pokal'),
  createEconomyTransaction(start+4,season,week,'income','cup_prize',50000,'Præmie'),
  createEconomyTransaction(start+5,season,week,'expense','facility_maintenance',12000,'Vedligeholdelse'),
];

it('preserves every season and week category total, counts and league attendance over 20 seasons with no duplicate detail',()=>{
  let original:EconomyTransaction[]=[];
  let journal={transactions:[] as EconomyTransaction[],archivedWeeks:[] as ReturnType<typeof normalizeArchivedWeeks>};
  for(let season=1;season<=20;season++)for(let week=1;week<=22;week++){
    const newEntries=entries(season,week,original.length+1);
    original=[...original,...newEntries];
    journal=compactEconomyJournal({transactions:[...journal.transactions,...newEntries],archivedWeeks:journal.archivedWeeks});
  }
  assert.equal(journal.transactions.length,RECENT_TRANSACTION_LIMIT);
  assert.equal(getArchivedTransactionCount(journal.archivedWeeks)+journal.transactions.length,original.length);
  const restored=reload({...createNewClubGameState(club),season:20,week:22,economy:{
    ...createNewClubGameState(club).economy,...journal,transactionSequence:original.length}});
  assert.equal(restored.economy.historyIncompleteThroughSeason,0);
  assert.deepEqual(restored.economy.archivedWeeks,journal.archivedWeeks);
  for(let season=1;season<=20;season++){
    const accounting=getAccountingEntries(restored.economy,season);
    assert.deepEqual(calculateSeasonSummary(accounting,season),calculateSeasonSummary(original,season));
    for(let week=1;week<=22;week++)assert.deepEqual(calculatePeriodSummary(accounting,season,week),calculatePeriodSummary(original,season,week));
    assert.deepEqual(calculateAttendanceEstimate(accounting,season,1200,3000),calculateAttendanceEstimate(original,season,1200,3000));
    for(const category of ['ticket_sales','cup_ticket_sales','cup_prize','sponsor','wages','facility_maintenance']){
      assert.equal(accounting.filter(t=>t.category===category).reduce((n,t)=>n+t.amount,0),
        original.filter(t=>t.season===season&&t.category===category).reduce((n,t)=>n+t.amount,0));
    }
  }
  assert.deepEqual(reload(restored).economy,restored.economy);
});

it('migrates only surviving old posteringer, marks earlier seasons incomplete and never changes actual cash or debt',()=>{
  const base=createNewClubGameState(club);
  const old=Array.from({length:30},(_,i)=>entries(3,Math.floor(i/2)+1,201+i*6)).flat();
  const legacy=reload({...base,season:4,week:1,budget:7777777,economy:{
    ...base.economy,archivedWeeks:undefined,historyIncompleteThroughSeason:undefined,transactions:old,transactionSequence:380,debt:500000}});
  assert.equal(legacy.budget,7777777);assert.equal(legacy.economy.debt,500000);
  assert.equal(legacy.economy.historyIncompleteThroughSeason,3);
  assert.equal(legacy.economy.archivedWeeks.length,0);
  const next=reload(legacy);assert.deepEqual(next.economy,legacy.economy);
  const later=reload({...legacy,season:7,week:2});
  assert.equal(later.economy.historyIncompleteThroughSeason,3);
  assert.equal(calculateSeasonSummary(getAccountingEntries(later.economy,3),3).net,calculateSeasonSummary(old,3).net);
});

it('keeps archive and live entries additive even after more than 180 transactions in one week, including reload and new transfers',()=>{
  const base=reload({...createNewClubGameState(club),budget:100000000});
  let state=base;
  for(let i=0;i<200;i++){
    state=purchasePlayer(state,'buy1');
    state=sellOwnedPlayer(state,'buy1');
  }
  const account=getAccountingEntries(state.economy,1,1);
  assert.equal(state.economy.transactions.length,180);
  assert.equal(getArchivedTransactionCount(state.economy.archivedWeeks),220);
  assert.equal(state.economy.transactionSequence,400);
  assert.equal(calculatePeriodSummary(account,1,1).net,state.budget-base.budget);
  assert.equal(state.economy.historyIncompleteThroughSeason,0);
  const restored=reload(state);
  assert.deepEqual(restored.economy,state.economy);
  const bought=purchasePlayer(restored,'buy1');
  assert.equal(bought.economy.transactionSequence,401);
  assert.equal(getArchivedTransactionCount(bought.economy.archivedWeeks),221);
  assert.equal(calculatePeriodSummary(getAccountingEntries(bought.economy,1,1),1,1).net,bought.budget-base.budget);
});

it('rejects malformed or duplicate archive rows and marks gaps instead of inventing transactions',()=>{
  const archive={season:1,week:1,count:1,income:{ticket_sales:150,unknown:1,wages:NaN},expenses:{}};
  const base=createNewClubGameState(club);
  const state=reload({...base,economy:{...base.economy,transactionSequence:3,archivedWeeks:[archive,archive,{season:-1,week:1,count:1,income:{loan:500},expenses:{}}]}});
  assert.deepEqual(state.economy.archivedWeeks,[{season:1,week:1,count:1,income:{ticket_sales:150},expenses:{}}]);
  assert.equal(state.economy.historyIncompleteThroughSeason,1);
  assert.equal(state.budget,base.budget);
});

it('shows full archived current-season totals and selectable past seasons; explicitly warns of legacy gaps',()=>{
  const base=createNewClubGameState(club);
  const journal=compactEconomyJournal({transactions:Array.from({length:40},(_,i)=>entries(i<20?1:2,i%20+1,i*6+1)).flat(),archivedWeeks:[]});
  const state=reload({...base,season:2,week:21,economy:{...base.economy,...journal,transactionSequence:240,historyIncompleteThroughSeason:2}});
  const render=(component:typeof EconomyView)=>renderToStaticMarkup(createElement(GameProvider,{initialState:state,children:createElement(component)}));
  const html=render(EconomyView);
  assert.match(html,/Regnskabssæson/);assert.match(html,/Sæson 1<\/option>/);
  assert.match(html,/Ufuldstændigt historisk regnskab/);
  assert.match(html,/4[.]000[.]000 kr/); // sponsor across 20 weeks
  assert.match(render(ClubView),/Historikken fra før opdateringen kan være ufuldstændig/);
  const end=renderToStaticMarkup(createElement(SeasonAccountsTable,{state}));
  assert.match(end,/Sæsonregnskaber/);assert.match(end,/1 \*/);assert.match(end,/4[.]000[.]000 kr|11[.]000[.]000 kr/);
});
