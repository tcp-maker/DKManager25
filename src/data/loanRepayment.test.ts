import { playRequiredCupMatch } from './cupTestHelper';
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import App from '../App';
import EconomyView from '../components/EconomyView';
import StadiumView from '../components/StadiumView';
import { createNewClubGameState, finishRoundMatch, GameProvider, getUpcomingCupFixture, loadGameState, MATCH_DURATION_MS, startRoundMatch, useGame, type GameState } from '../context/GameContext';
import { calculateClubSolvency, SEASON_INTEREST_RATE, WEEKLY_INTEREST_RATE, calculateLoanOffer, calculateSquadValue, calculatePeriodSummary, createEconomyTransaction, STADIUM_UPGRADE_COST } from '../lib/economy';
import { getLoanPreview, getStadiumUpgradePreview, getWeekForecast } from '../lib/economyPreview';
import { applyLoanRepayment, getMinimumLoanPayment, getRepaymentPlan } from '../lib/loans';
import { getSeasonFixtures, LEAGUES } from './leagues';
import { getTeamSquadRecord } from './players';

const club = LEAGUES[0].teams[0];
const storageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
let saved: string | null;
beforeEach(() => {
  saved = null;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: () => saved, setItem: (_key: string, value: string) => { saved = value; }, removeItem: () => { saved = null; },
  } });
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
const createState = (debt = 0) => {
  const players = getTeamSquadRecord(club);
  const initial = createNewClubGameState(club);
  return loadGameState({ ...initial, budget: 100000000, squad: { clubId: club.id, players },
    startingLineup: Object.keys(players).slice(0, 11), economy: {...initial.economy, debt} })!;
};
const offerFor = (state: GameState) => calculateLoanOffer({cash: state.budget, debt: state.economy.debt,
  stadiumBookValue: state.economy.stadiumBookValue, squadValue: calculateSquadValue(state.squad.players)});
const renderEconomy = (state: GameState) => renderToStaticMarkup(createElement(GameProvider, {
  initialState: state, children: createElement(EconomyView),
}));

describe('loan cap and weekly amortization', () => {
  it('caps loans at half of net equity in every division, including one-krone boundaries and negative equity', () => {
    for (const league of LEAGUES) {
      const state = createNewClubGameState(league.teams[0]);
      const offer = offerFor(state);
      assert.equal(offer.maxDebt, Math.floor((state.budget + state.economy.stadiumBookValue) / 2));
      assert.equal(offer.amount, offer.maxDebt);
    }
    const input = { cash: 1000001, squadValue: 0, stadiumBookValue: 0, debt: 0 };
    assert.deepEqual(calculateLoanOffer(input), { amount: 500000, maxDebt: 500000, available: true });
    assert.equal(calculateLoanOffer({ ...input, cash: -1 }).amount, 0);
    assert.equal(calculateLoanOffer({ ...input, debt: 500000 }).amount, 0);
  });

  it('accepts a user-selected loan up to the entire free cap, never raising equity or cap by borrowing', () => {
    const state = createState();
    const offer = offerFor(state);
    const actions = capture(state);
    for (const invalid of [offer.amount + 1, 0, -1, 1.5, NaN, Infinity]) assert.notEqual(actions.takeLoan(invalid), null);
    assert.equal(saved, null);
    const requested = offer.amount;
    const preview = getLoanPreview(state, requested);
    assert.equal(actions.takeLoan(requested), null);
    const next = loadGameState()!;
    assert.equal(next.budget, state.budget + requested);
    assert.equal(next.economy.debt, requested);
    assert.equal(offerFor(next).maxDebt, offer.maxDebt);
    assert.equal(offerFor(next).amount, 0);
    assert.equal(getWeekForecast(next).equity, getWeekForecast(state).equity);
    assert.deepEqual(getWeekForecast(next), preview.forecast);
    assert.equal(getRepaymentPlan(next.economy).minimum, Math.ceil(requested / 20));
    assert.notEqual(actions.takeLoan(1), null);
  });

  it('allows a small loan and only one loan per week, even when unused capacity remains', () => {
    const state = createState();
    const actions = capture(state);
    assert.equal(actions.takeLoan(123456), null);
    const next = loadGameState()!;
    assert.equal(next.economy.debt, 123456);
    assert.equal(next.economy.loanBalances[0].principal, 123456);
    assert.equal(getRepaymentPlan(next.economy).minimum, 6173);
    assert.ok(offerFor(next).amount > 0);
    assert.match(actions.takeLoan(1)!, /ét nyt lån/);
  });

  it('migrates existing scalar debt without retroactive charges or changed budget', () => {
    const state = createState(200003);
    assert.equal(state.budget, 100000000);
    assert.deepEqual(state.economy.loanBalances, [{id: 'legacy-debt', principal: 200003, remaining: 200003}]);
    assert.equal(getRepaymentPlan(state.economy).minimum, 10001);
    assert.equal(state.economy.transactions.length, 0);
    const reloaded = loadGameState(JSON.parse(JSON.stringify(state)))!;
    assert.deepEqual(reloaded.economy.loanBalances, state.economy.loanBalances);
  });

  it('clamps a chosen repayment to the minimum and debt, saves the choice, and only changes cash at settlement', () => {
    const state = createState(1000000);
    const actions = capture(state);
    actions.setWeeklyRepayment(1);
    assert.equal(getRepaymentPlan(loadGameState()!.economy).amount, 50000);
    actions.setWeeklyRepayment(200000);
    const savedState = loadGameState()!;
    assert.equal(getRepaymentPlan(savedState.economy).amount, 200000);
    assert.equal(savedState.economy.debt, 1000000);
    assert.equal(savedState.budget, state.budget);
    const reload = capture(savedState);
    reload.setWeeklyRepayment(2000000);
    assert.equal(getRepaymentPlan(loadGameState()!.economy).amount, 1000000);
    assert.equal(reload.handleNextWeek(), null);
  });

  it('pays every loan minimum before assigning extra principal to the oldest active loan first', () => {
    const base = { debt: 290000, loanBalances: [
      { id: 'one', principal: 100000, remaining: 90000 }, { id: 'two', principal: 200000, remaining: 200000 },
    ], preferredWeeklyRepayment: 30000 };
    assert.equal(getRepaymentPlan(base).minimum, 15000);
    const next = applyLoanRepayment(base);
    assert.equal(next.amount, 30000);
    assert.equal(next.debt, 260000);
    assert.deepEqual(next.loanBalances.map(l => l.remaining), [70000, 190000]);
    assert.equal(getMinimumLoanPayment({id:'last', principal:100000, remaining:3}),3);
  });

  it('settles 20 minimum installments using the original principal, separate opening-balance interest and exactly-once bookkeeping', () => {
    let state = createState(1000000);
    const fixtures = getSeasonFixtures(club);
    let totalInterest = 0;
    for (let week = 1; week <= 20; week++) {
      const opened = startRoundMatch(state, fixtures[week - 1].id, 1000);
      assert.ok(opened.pendingMatch);
      assert.equal(getWeekForecast(opened).matchResult, 'none');
      state = finishRoundMatch(opened, opened.pendingMatch!, 1000 + MATCH_DURATION_MS);
      const actions = capture(state);
      playRequiredCupMatch(actions,state);
      const forecast = getWeekForecast(getUpcomingCupFixture(state)?loadGameState()!:state);
      assert.equal(forecast.principalRepayment, 50000);
      assert.equal(forecast.interestRate, 0.20 / 22);
      assert.equal(forecast.interestCost, Math.round(state.economy.debt * 0.20 / 22));
      totalInterest += forecast.interestCost;
      assert.notEqual(actions.handleNextWeek(`1-${week}`), null);
      assert.equal(actions.handleNextWeek(`1-${week}`), null);
      const next = loadGameState()!;
      assert.equal(next.budget, forecast.cashAfterSettlement);
      assert.equal(next.economy.debt, 1000000 - week * 50000);
      const tx = next.economy.transactions.filter(t => t.week === week && t.season === 1);
      assert.equal(tx.find(t => t.category === 'loan_repayment')?.amount, 50000);
      assert.equal(tx.filter(t => t.category === 'loan_repayment').length, 1);
      assert.equal(tx.find(t => t.category === 'interest')?.amount, forecast.interestCost);
      assert.deepEqual(next.economy.lastWeekSummary, calculatePeriodSummary(tx, 1, week));
      state = next;
    }
    assert.equal(totalInterest, 95455);
    assert.equal(state.economy.debt, 0);
    assert.equal(state.economy.loanBalances.length, 0);
    assert.equal(getWeekForecast(state).principalRepayment, 0);
    assert.equal(getWeekForecast(state).interestCost, 0);
  });

  it('indfrielse in one settlement pays principal once, interest on opening balance, then resets the chosen payment', () => {
    const state = createState(90001);
    const actions = capture(state);
    actions.setWeeklyRepayment(90001);
    const fixture = getSeasonFixtures(club)[0];
    actions.recordMatchResult(fixture, 2, 0);
    const before = loadGameState()!;
    const projected = getWeekForecast(before);
    assert.equal(projected.principalRepayment, 90001);
    assert.ok(projected.interestCost > 0);
    assert.notEqual(actions.handleNextWeek('1-1'), null);
    assert.equal(actions.handleNextWeek('1-1'), null);
    const after = loadGameState()!;
    assert.equal(after.budget, projected.cashAfterSettlement);
    assert.equal(after.economy.debt, 0);
    assert.equal(after.economy.preferredWeeklyRepayment, null);
    assert.equal(after.economy.transactions.filter(t=>t.category==='loan_repayment').length, 1);
  });

  it('preserves independent principal schedules when a second loan is opened after the first settlement', () => {
    const initial = createState();
    const actions = capture(initial);
    assert.equal(actions.takeLoan(100000), null);
    actions.recordMatchResult(getSeasonFixtures(club)[0], 2, 0);
    assert.notEqual(actions.handleNextWeek('1-1'), null);
    assert.equal(loadGameState()!.economy.debt, 95000);
    assert.equal(actions.takeLoan(200000), null);
    const second = loadGameState()!;
    assert.equal(getRepaymentPlan(second.economy).minimum, 15000);
    assert.deepEqual(second.economy.loanBalances.map(l => [l.principal, l.remaining]), [[100000, 95000], [200000, 200000]]);
    actions.recordMatchResult(getSeasonFixtures(club)[1], 2, 0);
    assert.notEqual(actions.handleNextWeek('1-2'), null);
    assert.deepEqual(loadGameState()!.economy.loanBalances.map(l => l.remaining), [90000, 190000]);
  });

  it('keeps mandatory payments and the selected full settlement consistent even with negative projected cash', () => {
    const base = createState(1000000);
    const state = loadGameState({ ...base, budget: 0 })!;
    const actions = capture(state);
    actions.setWeeklyRepayment(1000000);
    actions.recordMatchResult(getSeasonFixtures(club)[0], 0, 2);
    const before = loadGameState()!;
    const forecast = getWeekForecast(before);
    assert.ok(forecast.cashAfterSettlement < 0);
    assert.match(renderEconomy(before), /risikerer at gøre kassen negativ/);
    assert.notEqual(actions.handleNextWeek('1-1'), null);
    assert.equal(loadGameState()!.budget, forecast.cashAfterSettlement);
    assert.equal(loadGameState()!.economy.debt, 0);
  });

  it('shows a saved slider, separates interest and principal, and separates actual and forecast periods', () => {
    const state = createState(1000000);
    const preview = loadGameState({ ...state, week: 2, economy: {
      ...state.economy, preferredWeeklyRepayment: 250000,
      transactions: [createEconomyTransaction(1, 1, 2, 'income', 'loan', 12345, 'Aktuelt lån')],
      lastWeekSummary: { season: 1, week: 1, income: 100000, expenses: 55555, net: 44445 },
    } })!;
    const html = renderEconomy(preview);
    assert.match(html, /<input(?=[^>]*id="weekly-repayment")(?=[^>]*type="range")(?=[^>]*min="50000")(?=[^>]*max="1000000")(?=[^>]*value="250000")[^>]*>/);
    assert.match(html, /Aktuel uge · bogført/);
    assert.match(html, /Senest afsluttede uge/);
    assert.match(html, /Afdrag på gæld/);
    assert.match(html, /Renter/);
    assert.match(html, /Ugens minimumsbetaling/);
    assert.match(html, /59[.]091 kr/);
    assert.match(html, /Rente pr. sæson/);
    assert.match(html, /0,9091%/);
    assert.match(html, /50% af klubbens egenkapital/);
    assert.match(html, /44[.]445 kr/);
    assert.match(html, /12[.]345 kr/);
  });

  it('warns when stadium investment increases operating expense without increasing ticket sales', () => {
    const state = createState(1000000);
    const preview = getStadiumUpgradePreview(state);
    assert.equal(preview.cash, state.budget - STADIUM_UPGRADE_COST);
    assert.equal(preview.ticketChange, 0);
    assert.ok(preview.operationsChange > 0);
    assert.ok(preview.netChange < 0);
    assert.equal(preview.paybackWeeks, null);
    const highDemand = getStadiumUpgradePreview({...state, fanCount: 5500});
    assert.equal(highDemand.ticketChange, 187500);
    assert.ok(highDemand.paybackWeeks !== null);
    const html = renderToStaticMarkup(createElement(GameProvider, { initialState: state, children: createElement(StadiumView) }));
    assert.match(html, /Forventet ændring i gennemsnitlig ugentlig pengestrøm/);
  });
});

describe('fixed season interest and equity bankruptcy', () => {
  it('uses the same 20% nominal season rate over 22 weeks for every division and level of debt', () => {
    assert.equal(SEASON_INTEREST_RATE, 0.20);
    assert.equal(WEEKLY_INTEREST_RATE, 0.20 / 22);
    for (const league of LEAGUES) {
      const state = createNewClubGameState(league.teams[0]);
      const forecast = getWeekForecast(state, { debt: 1000000 });
      assert.equal(forecast.interestRate, WEEKLY_INTEREST_RATE);
      assert.equal(forecast.interestCost, 9091);
      assert.equal(getWeekForecast(state, { debt: 0 }).interestCost, 0);
    }
  });

  it('uses gross positive assets and includes overdraft as a liability at the exact -50% boundary', () => {
    const gross = 10000000;
    const at = calculateClubSolvency(-15000000, 7000000, 3000000, 0);
    assert.deepEqual(at, { clubValue: gross, equity: -gross / 2, bankruptcyThreshold: -gross / 2, equityRatio: -0.5, isBankrupt: true });
    assert.equal(calculateClubSolvency(-14999999, 7000000, 3000000, 0).isBankrupt, false);
    assert.equal(calculateClubSolvency(-15000001, 7000000, 3000000, 0).isBankrupt, true);
    assert.equal(calculateClubSolvency(1000000, 6000000, 3000000, 15000000).isBankrupt, true);
    assert.equal(calculateClubSolvency(-151, 101, 0, 0).isBankrupt, false);
    assert.equal(calculateClubSolvency(-152, 101, 0, 0).isBankrupt, true);
    assert.equal(calculateClubSolvency(0, 0, 0, 0).isBankrupt, false);
    assert.equal(calculateClubSolvency(-1, 0, 0, 0).isBankrupt, true);
  });

  it('closes the save at the threshold on reload, but does not close one krone above even after multiple crisis weeks', () => {
    const base = createState();
    const assets = calculateSquadValue(base.squad.players) + base.economy.stadiumBookValue;
    const above = loadGameState({ ...base, budget: Math.floor(-1.5 * assets) + 1, economy: { ...base.economy, consecutiveCrisisWeeks: 10 } })!;
    assert.equal(above.economy.isBankrupt, false);
    const at = loadGameState({ ...above, budget: Math.floor(-1.5 * assets) })!;
    assert.equal(at.economy.isBankrupt, true);
    assert.equal(at.pendingMatch, null);
    assert.equal(loadGameState({ ...at, budget: 100000000 })!.economy.isBankrupt, true);
    const actions = capture(at);
    assert.match(actions.takeLoan(1)!, /konkurs/);
    assert.equal(actions.handleNextWeek(), null);
    assert.equal(startRoundMatch(at, getSeasonFixtures(club)[0].id), at);
    const html = renderToStaticMarkup(createElement(GameProvider, { initialState: at, children: createElement(App) }));
    assert.match(html, /dreje nøglen om/);
    assert.match(html, /−50%/);
    assert.doesNotMatch(html, /tre sammenhængende/);
  });

  it('warns before settlement, closes on crossing the threshold, and cannot settle again', () => {
    const base = createState(1000000);
    const assets = calculateSquadValue(base.squad.players) + base.economy.stadiumBookValue;
    const state = loadGameState({ ...base, fanCount: 0, budget: Math.floor(-1.5 * assets) + base.economy.debt + 1 })!;
    assert.equal(state.economy.isBankrupt, false);
    const actions = capture(state);
    actions.recordMatchResult(getSeasonFixtures(club)[0], 0, 2);
    const before = loadGameState()!;
    const projected = getWeekForecast(before);
    assert.equal(projected.projectedSolvency.isBankrupt, true);
    assert.match(renderEconomy(before), /klubben går konkurs ved næste afregning/);
    assert.notEqual(actions.handleNextWeek('1-1'), null);
    const after = loadGameState()!;
    assert.equal(after.economy.isBankrupt, true);
    assert.equal(after.budget, projected.cashAfterSettlement);
    assert.deepEqual(getWeekForecast(after).solvency, projected.projectedSolvency);
    assert.equal(actions.handleNextWeek('1-1'), null);
  });

  it('continues a financially distressed club after more than three crisis weeks when above the equity boundary', () => {
    const base = createState(1000000);
    const state = loadGameState({ ...base, fanCount: 0, budget: 0, economy: { ...base.economy, consecutiveCrisisWeeks: 3 } })!;
    const actions = capture(state);
    actions.recordMatchResult(getSeasonFixtures(club)[0], 0, 2);
    assert.notEqual(actions.handleNextWeek('1-1'), null);
    const after = loadGameState()!;
    assert.equal(after.economy.consecutiveCrisisWeeks, 4);
    assert.equal(after.economy.isBankrupt, false);
    assert.equal(after.week, 2);
  });
});
