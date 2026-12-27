import { createKeyedTestStorage } from './keyedTestStorage';
import { getFormationRatingEffect, getFormationSlots } from '../lib/formations';
import { playRequiredCupMatch } from './cupTestHelper';
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ClubView from '../components/ClubView';
import EconomyView from '../components/EconomyView';
import MatchView from '../components/MatchView';
import { canChangeCoach, createNewClubGameState, finishRoundMatch, GameProvider, getActiveMatchPlayers, loadGameState, MATCH_DURATION_MS, startRoundMatch, useGame, type GameState } from '../context/GameContext';
import { getCoachBoostPercent, getCoachBoostRate, getCoachMatchBonus, getCoachSalary, COACH_LEVELS } from '../lib/coaches';
import { getWeekForecast } from '../lib/economyPreview';
import { getSeasonFixtures, LEAGUES } from './leagues';
import { calculateSquadStrength, getCalibratedMatchPerformanceRating, getBalancedOpponentStrength, getMatchPerformanceRating, getTeamSquadRecord, getTeamSquad, selectMatchSquad, SKILL_KEYS } from './players';

const club = LEAGUES[0].teams[0];
const fixtures = getSeasonFixtures(club);
const base = () => {
  const initial = createNewClubGameState(club);
  const players = getTeamSquadRecord(club);
  return loadGameState({...initial, budget: 100000000, squad: { clubId: club.id, players }, startingLineup: Object.keys(players).slice(0, 11)})!;
};
const storageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
let saved: string | null;
beforeEach(() => {
  saved = null;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: createKeyedTestStorage(() => saved, value => { saved = value; }) });
});
afterEach(() => {
  if (storageDescriptor) Object.defineProperty(globalThis, 'localStorage', storageDescriptor);
  else Reflect.deleteProperty(globalThis, 'localStorage');
});
const capture = (state: GameState) => {
  let actions!: ReturnType<typeof useGame>;
  const Capture = () => { actions = useGame(); return null; };
  renderToStaticMarkup(createElement(GameProvider, { initialState: state, children: createElement(Capture) }));
  return actions;
};
const renderView = (View: typeof ClubView, state: GameState) => renderToStaticMarkup(createElement(GameProvider, {
  initialState: state, children: createElement(View),
}));
const neutralRating = (state: GameState) => getMatchPerformanceRating(calculateSquadStrength(getActiveMatchPlayers(state)), false);
const startSeeded = (state: GameState, first: number) => {
  const original = Math.random;
  let seed = 1234567;
  let firstCall = true;
  Math.random = () => {
    if (firstCall) { firstCall = false; return first; }
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  try { return startRoundMatch(state, fixtures[state.week - 1].id, 1000); }
  finally { Math.random = original; }
};

describe('cheftræner – match bonus, persistence and weekly salary', () => {
  it('offers no coach or five increasingly powerful, increasingly expensive levels', () => {
    for (const level of COACH_LEVELS) {
      assert.equal(getCoachBoostPercent(level), level * 2);
      assert.equal(getCoachBoostRate(level), level * 2 / 100);
      assert.equal(getCoachSalary(level), 10000 * level);
      assert.equal(getCoachMatchBonus(80, level), 80 * level * 2 / 100);
    }
    assert.equal(getCoachMatchBonus(0, 5), 0);
  });

  it('defaults legacy saves to no coach and rejects invalid stored and selected levels', () => {
    const state = base();
    const { coachLevel: _coachLevel, ...legacy } = state;
    assert.equal(loadGameState(legacy)!.coachLevel, 0);
    for (const value of [-1, 6, 2.5, '5', NaN, Infinity, null]) {
      assert.equal(loadGameState({...state, coachLevel: value})!.coachLevel, 0);
    }
    const actions = capture(state);
    for (const value of [-1, 6, 2.5, NaN, Infinity]) assert.notEqual(actions.setCoachLevel(value), null);
    assert.equal(saved, null);
  });

  it('hires, replaces and dismisses a single coach before kickoff without one-off fees', () => {
    const state = base();
    const actions = capture(state);
    for (const level of [1, 5, 2, 0]) {
      assert.equal(actions.setCoachLevel(level), null);
      const next = loadGameState()!;
      assert.equal(next.coachLevel, level);
      assert.equal(next.budget, state.budget);
      assert.deepEqual(next.squad, state.squad);
      assert.deepEqual(next.economy.transactions, state.economy.transactions);
    }
  });

  it('limits coaching to the actual active lineup, excluding reserves, duplicate and extra IDs', () => {
    const state = base();
    const ids = Object.keys(state.squad.players);
    assert.ok(ids.length > 11);
    const reserveId = ids[11];
    const reserve = state.squad.players[reserveId];
    const skills = { ...reserve.skills };
    for (const key of SKILL_KEYS) skills[key] = 100;
    const strongReserve = {...reserve, asi:100, skills};
    const withReserve = {...state, squad:{...state.squad, players:{...state.squad.players,[reserveId]: strongReserve}}};
    assert.equal(getActiveMatchPlayers({...state, startingLineup: [...ids, ids[0]]}).length, 11);
    assert.equal(getActiveMatchPlayers({...state, startingLineup: [ids[0], ids[0], ...ids.slice(1,8)]}).length, 8);
    assert.equal(neutralRating(withReserve), neutralRating(state));
    assert.deepEqual(startSeeded({...state, coachLevel:5},0.5).pendingMatch!.records, startSeeded({...withReserve, coachLevel:5},0.5).pendingMatch!.records);
    const slots=getFormationSlots(state.formation);
    const four=slots.map((slot,i)=>slots.findIndex(s=>s.position===slot.position)===i ? state.startingLineup[i] : '');
    const reduced={...state, startingLineup:four, coachLevel:5 as const};
    assert.equal(getActiveMatchPlayers(reduced).length,4);
    assert.ok(startSeeded(reduced,0.5).pendingMatch);
    const missingForward=[...four];
    const fw=slots.findIndex(slot=>slot.position==='FW');
    const spareDf=slots.findIndex((slot,i)=>slot.position==='DF'&&!missingForward[i]);
    missingForward[spareDf]=missingForward[fw];missingForward[fw]='';
    assert.equal(getActiveMatchPlayers({...reduced,startingLineup:missingForward}).length,4);
    assert.equal(startSeeded({...reduced,startingLineup:missingForward},0.5).pendingMatch,null);
    const three=[...four];three[fw]='';
    assert.equal(startSeeded({...reduced,startingLineup:three},0.5).pendingMatch,null);
  });

  it('uses the boost in the actual home and away match engine without changing players or facility levels', () => {
    for (const fixture of [fixtures.find(f=>f.isHome)!,fixtures.find(f=>!f.isHome)!]) {
      const state = {...base(), week:fixture.week};
      const activeStrength = calculateSquadStrength(getActiveMatchPlayers(state));
      const baselineStrength = calculateSquadStrength(selectMatchSquad(getTeamSquad(club)));
      const user = getCalibratedMatchPerformanceRating(activeStrength, baselineStrength, club.baseRating, fixture.isHome);
      const opponent = getMatchPerformanceRating(getBalancedOpponentStrength(fixture.opponentRating), !fixture.isHome);
      const neutralDifference=user-(fixture.isHome?3:0)-opponent+(!fixture.isHome?3:0);
      const formationEffect=getFormationRatingEffect(state.formation,state.startingLineup.map(id=>state.squad.players[id]),activeStrength,neutralDifference);
      const delta = fixture.isHome ? user-opponent+formationEffect : opponent-user-formationEffect;
      const bonus = getCoachMatchBonus(neutralRating(state),5);
      const win = (d: number) => Math.max(0.15, Math.min(0.75,0.45+d/200));
      const uncoachedBoundary = win(delta) + (fixture.isHome ? 0 : 0.22);
      const coachedBoundary = win(delta + (fixture.isHome ? bonus : -bonus)) + (fixture.isHome ? 0 : 0.22);
      assert.notEqual(uncoachedBoundary,coachedBoundary);
      const roll = (uncoachedBoundary + coachedBoundary) / 2;
      const noCoach = startSeeded(state,roll);
      const coached = startSeeded({...state, coachLevel:5},roll);
      const result = (s:GameState) => {
        const match = s.pendingMatch!.records.find(r=>r.isUserMatch)!;
        return fixture.isHome ? match.homeGoals-match.awayGoals : match.awayGoals-match.homeGoals;
      };
      assert.equal(result(noCoach),0);
      assert.ok(result(coached)>0);
      assert.deepEqual(coached.squad,state.squad);
      assert.equal(coached.trainingFacilityLevel,state.trainingFacilityLevel);
      assert.equal(coached.medicalFacilityLevel,state.medicalFacilityLevel);
    }
  });

  it('locks the trainer through kickoff, reload, and final whistle until the salary is paid exactly once', () => {
    const state = base();
    const hire = capture(state);
    assert.equal(hire.setCoachLevel(5),null);
    const hired = loadGameState()!;
    const before = getWeekForecast(state);
    const after = getWeekForecast(hired);
    assert.equal(after.coachSalary,50000);
    assert.equal(after.totalWageBill,before.wageBill+50000);
    assert.equal(after.cashAfterSettlement,before.cashAfterSettlement-50000);
    const opened = startSeeded(hired,0.5);
    assert.equal(canChangeCoach(opened),false);
    const restored = loadGameState(JSON.parse(JSON.stringify(opened)))!;
    assert.equal(restored.coachLevel,5);
    assert.ok(restored.pendingMatch);
    assert.notEqual(capture(restored).setCoachLevel(0),null);
    const finished = finishRoundMatch(restored,restored.pendingMatch!,1000+MATCH_DURATION_MS);
    const actions = capture(finished);
    assert.equal(canChangeCoach(finished),false);
    assert.notEqual(actions.setCoachLevel(0),null);
    const forecast = getWeekForecast(finished);
    assert.notEqual(actions.handleNextWeek('1-1'),null);
    assert.equal(actions.handleNextWeek('1-1'),null);
    const settled = loadGameState()!;
    assert.equal(settled.budget,forecast.cashAfterSettlement);
    assert.equal(settled.coachLevel,5);
    const wages = settled.economy.transactions.filter(t=>t.category==='coach_wages');
    assert.equal(wages.length,1);
    assert.equal(wages[0].amount,50000);
    assert.equal(wages[0].type,'expense');
    assert.equal(canChangeCoach(settled),true);
    assert.equal(actions.setCoachLevel(0),null);
    assert.equal(getWeekForecast(loadGameState()!).coachSalary,0);
    assert.equal(loadGameState()!.economy.transactions.filter(t=>t.category==='coach_wages').length,1);
  });

  it('retains the coach across season rollover and does not retain it after restart', () => {
    const state = {...base(), coachLevel:3 as const};
    const actions = capture(state);
    for (const fixture of fixtures) {
      actions.recordMatchResult(fixture,1,1);
      playRequiredCupMatch(actions);
      assert.notEqual(actions.handleNextWeek(`1-${fixture.week}`),null);
    }
    const after = loadGameState()!;
    assert.equal(after.season,2);
    assert.equal(after.week,1);
    assert.equal(after.coachLevel,3);
    assert.equal(after.economy.transactions.filter(t=>t.category==='coach_wages').length,22);
    assert.equal(after.economy.transactions.filter(t=>t.category==='coach_wages').reduce((s,t)=>s+t.amount,0),660000);
    actions.restartCurrentClub();
    assert.equal(loadGameState()!.coachLevel,0);
  });

  it('shows coach level, prices and upcoming bonus in UI and separate coach wages in economy', () => {
    const state = {...base(),coachLevel:4 as const};
    const clubHtml = renderView(ClubView,state);
    assert.match(clubHtml,/Nuværende cheftræner/);
    assert.match(clubHtml,/4 af 5 stjerner/);
    assert.match(clubHtml,/50[.]000 kr\/uge/);
    assert.match(clubHtml,/\+10%/);
    assert.match(clubHtml,/40[.]000 kr/);
    assert.match(renderView(EconomyView,state),/Heraf trænerløn: 40[.]000 kr/);
    assert.match(renderView(MatchView,state),/\+8% kampboost/);
    const finished = startSeeded(state,0.5);
    assert.match(renderView(ClubView,finished),/Træneren kan ændres igen inden næste kamp/);
    assert.doesNotMatch(renderView(MatchView,finished),/\+8% kampboost/);
  });
});
