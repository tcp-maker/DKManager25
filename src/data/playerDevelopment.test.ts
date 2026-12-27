import { playRequiredCupMatch } from './cupTestHelper';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { createNewClubGameState, finishRoundMatch, GameProvider, loadGameState, MATCH_DURATION_MS, purchasePlayer, sellOwnedPlayer, startRoundMatch, useGame } from '../context/GameContext';
import { getSeasonFixtures, LEAGUES, normalizeLeagueMatchRecord } from './leagues';
import { getTeamSquadRecord, calculateASI, SKILL_KEYS, normalizePlayer } from './players';
import { DEVELOPMENT_UNITS, getAgeDevelopmentRate, getAnnualDevelopmentRate, getTrainingDevelopmentFactor, normalizeMatchDevelopment, normalizePlayerDevelopment, type MatchDevelopmentContext } from '../lib/developmentRules';
import { agePlayerAtSeasonEnd, developPlayerPool, developPlayerWeek } from '../lib/playerDevelopment';
import { getAccountingEntries } from '../lib/economyHistory';
import PlayerDetailsPanel from '../components/PlayerDetailsPanel';
import type { Player, PlayerSkills } from '../types/player';

const club = LEAGUES[3].teams[0];
const source = Object.values(getTeamSquadRecord(club))[0];
const makePlayer = (age: number, skill = 60, id = source.id): Player => ({
  ...source, id, age, skills: Object.fromEntries(SKILL_KEYS.map(key => [key, skill])) as unknown as PlayerSkills,
  asi: skill, value: 1000000, salary: 20000,
});
const weeks = (player: Player, level: number, participation: 'starter' | 'reserve' | 'outside', count = 22) => {
  let next = player;
  for (let i = 0; i < count; i++) next = developPlayerWeek(next, level, participation);
  return next;
};
const exactDelta = (before: Player, after: Player) =>
  after.asi - before.asi + (after.development?.remainder ?? 0) / DEVELOPMENT_UNITS;

describe('weekly ASI development and season aging', () => {
  it('implements all approved age boundaries and the 0–40% facility factor', () => {
    const cases = [[16,2.5],[20,2.5],[21,1.5],[24,1.5],[25,.75],[27,.75],[28,.25],[32,.25],[33,-1],[35,-1],[36,-2],[38,-2],[39,-3],[50,-3]];
    for (const [age, rate] of cases) assert.equal(getAgeDevelopmentRate(age),rate);
    for (const [i, factor] of [1,1.1,1.2,1.3,1.4].entries()) assert.equal(getTrainingDevelopmentFactor(i+1),factor);
    assert.ok(Math.abs(getAnnualDevelopmentRate(20,5,'reserve')-2.1)<1e-10);
    assert.equal(getAnnualDevelopmentRate(20,5,'outside'),0);
    assert.equal(getAnnualDevelopmentRate(39,5,'starter'),-3);
    assert.equal(getAnnualDevelopmentRate(39,1,'outside'),-3);
  });

  it('preserves fractional points exactly over 22 rounds at each level, starter and reserve', () => {
    for (const age of [19,22,26,30,34,37,40]) {
      for (let level = 1; level <= 5; level++) {
        for (const participation of ['starter','reserve','outside'] as const) {
          const start = makePlayer(age);
          const next = weeks(start,level,participation);
          assert.ok(Math.abs(exactDelta(start,next)-getAnnualDevelopmentRate(age,level,participation)) < 1e-10, `${age} ${level} ${participation}`);
          assert.equal(next.asi, calculateASI(next.skills));
          assert.equal(next.salary,start.salary);
        }
      }
    }
    const young = makePlayer(19);
    const first = weeks(young,1,'starter');
    const aged = agePlayerAtSeasonEnd(first);
    const second = weeks(aged,1,'starter');
    assert.equal(second.asi,65);
    assert.equal(second.development?.remainder,0);
    assert.equal(aged.development?.lastSeasonChange,2);
    assert.equal(aged.development?.seasonStartAsi,62);
  });

  it('keeps skills within 1–100 and adjusts market valuation without increasing fixed wages', () => {
    const young = makePlayer(20);
    const progressed = weeks(young,5,'starter');
    assert.ok(progressed.value > young.value);
    const old = makePlayer(39);
    const declined = weeks(old,5,'starter');
    assert.ok(declined.value < old.value);
    assert.equal(declined.salary,old.salary);
    assert.equal(weeks(makePlayer(20,100),5,'starter').asi,100);
    assert.equal(weeks(makePlayer(40,1),1,'reserve').asi,1);
    const peak = makePlayer(27);
    const aged = agePlayerAtSeasonEnd(peak);
    assert.equal(aged.age,28);
    assert.ok(aged.value < peak.value);
    assert.deepEqual(aged.skills,peak.skills);
    assert.equal(aged.salary,peak.salary);
  });

  it('validates saved fractional data and prevents unassigned or duplicated starter IDs', () => {
    const player = weeks(makePlayer(19),5,'starter',4);
    assert.deepEqual(normalizePlayer(JSON.parse(JSON.stringify(player)))?.development,player.development);
    for (const remainder of [NaN,Infinity,-22000,22000,0.5]) assert.equal(normalizePlayerDevelopment({remainder,seasonStartAsi:60}),undefined);
    assert.equal(normalizeMatchDevelopment({squadIds:['a'],starterIds:['b'],trainingLevel:1}),undefined);
    assert.equal(normalizeMatchDevelopment({squadIds:['a','a'],starterIds:['a'],trainingLevel:1}),undefined);
    assert.equal(normalizeMatchDevelopment({squadIds:['a'],starterIds:['a'],trainingLevel:6}),undefined);
    assert.equal(normalizePlayer(makePlayer(19))?.development,undefined);
  });

  it('awards only kickoff-squad development, even after transfers; market ages without free training', () => {
    const start = makePlayer(19,60,'start');
    const reserve = makePlayer(19,60,'reserve');
    const buy = makePlayer(19,60,'buy');
    const old = makePlayer(39,60,'old');
    const context: MatchDevelopmentContext = { squadIds:['start','reserve'],starterIds:['start'],trainingLevel:5 };
    const pool = developPlayerPool({reserve,buy},{start,old},context,true);
    assert.equal(pool.market.start.age,20);
    assert.equal(pool.market.start.development?.remainder,3500);
    assert.equal(pool.players.reserve.development?.remainder,2100);
    assert.equal(pool.players.buy.development?.remainder,0);
    assert.equal(pool.market.old.development?.remainder,-3000);
    const legacy = developPlayerPool({start},{old},undefined,false);
    assert.equal(legacy.players.start,start);
    assert.equal(legacy.market.old,old);
  });

  it('captures real kickoff participants and level, survives reload and settles exactly once after lineup/transfer changes', () => {
    const baseline = createNewClubGameState(club);
    const raw = getTeamSquadRecord(club);
    const players = Object.fromEntries(Object.keys(raw).map(id => [id,{...makePlayer(19,60,id),position:raw[id].position,primaryRole:raw[id].primaryRole}]));
    const rawIds = Object.keys(players);
    const anchors = (['GK', 'DF', 'MF', 'FW'] as const).map(position => rawIds.find(id => players[id].position === position)!);
    assert.ok(anchors.every(Boolean), 'Development fixture requires all four tactical lines');
    const ids = [...new Set([...anchors, ...rawIds])];
    const initial = loadGameState({...baseline,budget:100000000,squad:{clubId:club.id,players},startingLineup:ids.slice(0,11),trainingFacilityLevel:5})!;
    const fixture = getSeasonFixtures(club,initial.leagueMembership)[0];
    const pending = startRoundMatch(initial,fixture.id,1000);
    assert.ok(pending.pendingMatch);
    const reloaded = loadGameState(JSON.parse(JSON.stringify(pending)))!;
    const snapshot = reloaded.pendingMatch!.records.find(record => record.isUserMatch)!.development!;
    assert.deepEqual(snapshot.starterIds,ids.slice(0,11));
    assert.equal(snapshot.trainingLevel,5);
    assert.equal(normalizeLeagueMatchRecord(reloaded.pendingMatch!.records.find(record => record.isUserMatch))?.development?.squadIds.length,ids.length);
    // Transfer a starter and select a reserve while the simulated match is running.
    let moved = sellOwnedPlayer(reloaded,ids[0]);
    const youngMarket = Object.values(moved.transferMarket).find(p => p.age <= 20 && !snapshot.squadIds.includes(p.id))!;
    assert.ok(youngMarket);
    moved = purchasePlayer(moved,youngMarket.id);
    moved = {...moved,startingLineup:ids.slice(1,12),trainingFacilityLevel:1};
    const finished = finishRoundMatch(moved,moved.pendingMatch!,1000+MATCH_DURATION_MS);
    assert.equal(finished.squad.players[ids[11]].development,undefined);
    const priorStorage = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
    let saved: string | null = null;
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>saved,setItem:(_key:string,value:string)=>{saved=value;},removeItem:()=>{saved=null;}}});
    try {
      let actions!: ReturnType<typeof useGame>;
      const Capture = () => { actions = useGame();return null; };
      renderToString(createElement(GameProvider,{initialState:finished,children:createElement(Capture)}));
      assert.notEqual(actions.handleNextWeek('1-1'),null);
      assert.equal(actions.handleNextWeek('1-1'),null);
      const settled = loadGameState()!;
      assert.equal(settled.transferMarket[ids[0]].development?.remainder,3500);
      assert.equal(settled.squad.players[ids[1]].development?.remainder,3500);
      assert.equal(settled.squad.players[ids[11]].development?.remainder,2100);
      assert.equal(settled.squad.players[youngMarket.id].development,undefined);
      assert.equal(settled.week,2);
      assert.equal(settled.economy.transactions.filter(t=>t.category==='wages').length,1);
      const repurchased = purchasePlayer(settled,ids[0]);
      assert.equal(repurchased.squad.players[ids[0]].development?.remainder,3500);
    } finally {
      if(priorStorage) Object.defineProperty(globalThis,'localStorage',priorStorage);
      else Reflect.deleteProperty(globalThis,'localStorage');
    }
  });

  it('integrates 66 settled rounds, three promotions and age changes without resetting development, assets or salaries', () => {
    const baseline = createNewClubGameState(club);
    const raw = getTeamSquadRecord(club);
    const players = Object.fromEntries(Object.keys(raw).map(id => [id,{...makePlayer(19,60,id),position:raw[id].position,primaryRole:raw[id].primaryRole}]));
    const ids = Object.keys(players);
    const marketYoung = makePlayer(19,60,'test-young');
    const marketOld = makePlayer(39,60,'test-old');
    const initial = loadGameState({...baseline,budget:1000000000,coachLevel:3,
      squad:{clubId:club.id,players},startingLineup:ids.slice(0,11),trainingFacilityLevel:5,
      transferMarket:{[marketYoung.id]:marketYoung,[marketOld.id]:marketOld}})!;
    const original = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
    let saved: string | null = null;
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>saved,setItem:(_key:string,value:string)=>{saved=value;},removeItem:()=>{saved=null;}}});
    try {
      let actions!: ReturnType<typeof useGame>;
      const Capture = () => { actions = useGame();return null; };
      renderToString(createElement(GameProvider,{initialState:initial,children:createElement(Capture)}));
      let current = initial;
      for (let season=1;season<=3;season++) {
        const fixtures = getSeasonFixtures(current.selectedClub,current.leagueMembership);
        for (const fixture of fixtures) {
          actions.recordMatchResult(fixture,4,0);
          playRequiredCupMatch(actions);
          assert.notEqual(actions.handleNextWeek(`${season}-${fixture.week}`),null);
          assert.equal(actions.handleNextWeek(`${season}-${fixture.week}`),null);
        }
        current = loadGameState()!;
        assert.equal(current.season,season+1);
        assert.equal(current.week,1);
        assert.equal(current.selectedClub?.league,LEAGUES[3-season].name);
        assert.equal(current.squad.players[ids[0]].age,19+season);
        assert.equal(current.coachLevel,3);
        assert.equal(current.economy.stadiumBookValue,initial.economy.stadiumBookValue);
        assert.ok(Object.values(current.squad.players).every(p=>p.salary===20000));
      }
      const starter = current.squad.players[ids[0]];
      const reserve = current.squad.players[ids[11]];
      assert.equal(starter.asi,69);
      assert.equal(starter.development?.remainder,2200);
      assert.equal(reserve.asi,65);
      assert.equal(reserve.development?.remainder,10120);
      assert.equal(current.transferMarket[marketYoung.id].age,22);
      assert.equal(current.transferMarket[marketYoung.id].asi,60);
      // Retirement is now enforced at the next rollover when the old player
      // reaches 40. The market replacement keeps the position count stable.
      assert.equal(current.transferMarket[marketOld.id],undefined);
      const replacement=Object.values(current.transferMarket).find(p=>p.id.startsWith('market-youth-'));
      assert.ok(replacement);
      assert.equal(replacement.primaryRole,marketOld.primaryRole);
      assert.ok(replacement.age>=18&&replacement.age<=22);
      assert.equal(current.seasonHistory.length,3);
      assert.equal(current.leagueMatches.length,396);
      const completedCupMatches=current.cupSeasons.filter(c=>c.season<=3).flatMap(c=>c.matches.filter(m=>m.isUserMatch));
      const homeCupMatches=completedCupMatches.filter(m=>m.homeTeamId===initial.selectedClub?.id);
      assert.equal(current.economy.transactionSequence,66*6+33+completedCupMatches.length+2*homeCupMatches.length); // maintenance, actual cup income and separate home operations
      // Accounting entries include archived weeks: do not infer three-season counts from the capped recent journal.
      const cupOperations=getAccountingEntries(current.economy).filter(t=>t.category==='cup_operations');
      assert.ok(cupOperations.every(t=>t.type==='expense'));
      assert.deepEqual(cupOperations.map(t=>`${t.season}-${t.week}`).sort(),homeCupMatches.map(m=>`${m.season}-${m.week}`).sort());
      assert.ok(current.economy.transactions.filter(t=>t.category==='facility_maintenance').every(t=>t.amount===12000));
    } finally {
      if(original) Object.defineProperty(globalThis,'localStorage',original);
      else Reflect.deleteProperty(globalThis,'localStorage');
    }
  });

  it('renders the age rate, current season change and saved previous season change on player profile', () => {
    const first = weeks(makePlayer(19),5,'starter');
    const aged = agePlayerAtSeasonEnd(first);
    const html = renderToString(createElement(PlayerDetailsPanel,{player:weeks(aged,5,'starter',8)})).replace(/<!--.*?-->/g,'');
    assert.match(html,/Spillerudvikling/);
    assert.match(html,/\+2,5 ASI-point/);
    assert.match(html,/ASI denne sæson/);
    assert.match(html,/ASI sidste sæson/);
    assert.match(html,/Opsamlet delpoint/);
  });
});
