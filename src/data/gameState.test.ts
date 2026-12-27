import { createKeyedTestStorage } from './keyedTestStorage';
import { playRequiredCupMatch } from './cupTestHelper';
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { createNewClubGameState, finishRoundMatch, GameProvider, getCurrentWeekMatch, getCurrentCupRecord, getUpcomingCupFixture, loadGameState, MATCH_DURATION_MS, purchasePlayer, sellOwnedPlayer, startRoundMatch, updateOwnedPlayer, useGame } from '../context/GameContext';
import { createDefaultEconomyState, createEconomyTransaction } from '../lib/economy';
import { buildLeagueStandings, buildRoundMatchRecords, buildSeasonArchiveEntry, getLeagueSeasonSchedule, getSeasonFixtures, LEAGUES, normalizeLeagueMatchRecords } from './leagues';
import { getCurrentTeamSquad, getTeamSquadRecord, normalizePlayerRecord, PLAYER_REGISTRY, TRANSFER_MARKET_PLAYERS } from './players';
import MatchView from '../components/MatchView';
import { MAX_SQUAD_SIZE, MIN_MATCH_SQUAD_SIZE } from '../types/squads';

const club = LEAGUES[0].teams[0];
const otherClub = LEAGUES[0].teams[1];
const storageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
let saved: string | null;

beforeEach(() => {
  saved = null;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: createKeyedTestStorage(() => saved, value => { saved = value; }),
  });
});

afterEach(() => {
  if (storageDescriptor) {
    Object.defineProperty(globalThis, 'localStorage', storageDescriptor);
  } else {
    Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

describe('club and squad save migration', () => {
  it('starts new clubs with league-based budgets, empty squads and their players on the market', () => {
    const startingBudgets = [15000000, 12000000, 10500000, 9500000];

    for (const [index, league] of LEAGUES.entries()) {
      const selectedClub = league.teams[0];
      const state = createNewClubGameState(selectedClub);

      assert.equal(state.budget, startingBudgets[index], league.name);
      assert.deepEqual(state.squad, { clubId: selectedClub.id, players: {} });
      for (const player of Object.values(getTeamSquadRecord(selectedClub))) {
        assert.equal(state.transferMarket[player.id]?.id, player.id);
      }
      assert.ok(Object.keys(state.transferMarket).length >= MAX_SQUAD_SIZE);
    }
  });

  it('keeps only unique owned players in the saved starting lineup', () => {
    const players = getTeamSquadRecord(club);
    const playerIds = Object.keys(players);
    const state = loadGameState({
      selectedClub: club,
      squad: { clubId: club.id, players },
      startingLineup: [playerIds[0], playerIds[0], 'missing-player', playerIds[1]],
    })!;

    assert.deepEqual(state.startingLineup.slice(0, 4), [playerIds[0], '', '', playerIds[1]]);
    assert.equal(state.startingLineup.length, 11);
  });

  it('caps purchases at the shared squad limit and prevents match results with too few players', () => {
    let state = createNewClubGameState(club);
    state = { ...state, budget: 1000000000 };
    const marketPlayers = Object.values(state.transferMarket);

    for (const player of marketPlayers.slice(0, MAX_SQUAD_SIZE)) {
      state = purchasePlayer(state, player.id);
    }

    assert.equal(Object.keys(state.squad.players).length, MAX_SQUAD_SIZE);
    assert.equal(purchasePlayer(state, marketPlayers[MAX_SQUAD_SIZE].id), state);

    const underfilledState = createNewClubGameState(club);
    const fixture = getSeasonFixtures(club)[0];
    let actions!: ReturnType<typeof useGame>;
    const Capture = () => {
      actions = useGame();
      return null;
    };
    saved = JSON.stringify(underfilledState);
    renderToString(createElement(GameProvider, { children: createElement(Capture) }));
    actions.recordMatchResult(fixture, 2, 0);
    assert.equal(actions.handleNextWeek(), null);
  });

  it('returns actual loan and week results through stale provider callbacks', () => {
    let actions!: ReturnType<typeof useGame>;
    const Capture = () => {
      actions = useGame();
      return null;
    };
    renderToString(createElement(GameProvider, { children: createElement(Capture) }));
    assert.notEqual(actions.takeLoan(), null);
    assert.equal(actions.handleNextWeek(), null);
    actions.selectClub(club);
    const newGameMarket = createNewClubGameState(club).transferMarket;
    for (const player of Object.values(newGameMarket).slice(0, MIN_MATCH_SQUAD_SIZE)) {
      assert.equal(actions.addPlayer(player), true);
    }
    assert.equal(actions.takeLoan(), null);
    assert.match(actions.takeLoan()!, /ét nyt lån/);
    assert.equal(actions.handleNextWeek(), null);
    const fixture = getSeasonFixtures(club)[0];
    actions.recordMatchResult(fixture, 2, 0);
    assert.equal(actions.handleNextWeek(), fixture.isHome ? 1250 * 150 : 0);
    assert.equal(actions.handleNextWeek(), null);
    assert.equal(actions.takeLoan(), null);
    assert.match(actions.takeLoan()!, /ét nyt lån/);
  });

  it('blocks reloaded weeks without a recorded current-week user result', () => {
    const fixtures = getSeasonFixtures(club);
    const leagueMatches = fixtures.reduce((matches, fixture) => [
      ...matches,
      ...buildRoundMatchRecords(
        getLeagueSeasonSchedule(club), 1, club.id, fixture.id,
        { homeGoals: 2, awayGoals: 0 }, matches,
      ),
    ], [] as ReturnType<typeof buildRoundMatchRecords>);

    for (const state of [
      { week: 0, leagueMatches: [] },
      { week: fixtures[fixtures.length - 1].week + 1, leagueMatches },
      { season: 2, week: 0, leagueMatches },
    ]) {
      saved = JSON.stringify({ selectedClub: club, budget: 100000000, ...state });
      let actions!: ReturnType<typeof useGame>;
      const Capture = () => {
        actions = useGame();
        return null;
      };
      renderToString(createElement(GameProvider, { children: createElement(Capture) }));
      assert.equal(actions.handleNextWeek(), null);
      assert.equal(actions.handleNextWeek(), null);
    }
  });

  it('keeps a processed week idempotent after reload', () => {
    const fixture = getSeasonFixtures(club)[0];
    saved = JSON.stringify({
      selectedClub: club,
      leagueMatches: buildRoundMatchRecords(
        getLeagueSeasonSchedule(club), 1, club.id, fixture.id,
        { homeGoals: 2, awayGoals: 0 }, [],
      ),
      economy: { ...createDefaultEconomyState(club, 3000), lastProcessedWeekKey: '1-1' },
    });
    let actions!: ReturnType<typeof useGame>;
    const Capture = () => {
      actions = useGame();
      return null;
    };
    renderToString(createElement(GameProvider, { children: createElement(Capture) }));
    actions.recordMatchResult(fixture, 2, 0);
    assert.equal(actions.handleNextWeek(), null);
    assert.equal(actions.handleNextWeek(), null);
  });

  it('blocks out-of-order fixtures and preserves normal weekly and season progression', () => {
    saved = JSON.stringify({ selectedClub: club, budget: 100000000 });
    let actions!: ReturnType<typeof useGame>;
    const Capture = () => {
      actions = useGame();
      return null;
    };
    renderToString(createElement(GameProvider, { children: createElement(Capture) }));
    const fixtures = getSeasonFixtures(club);
    actions.recordMatchResult(fixtures[1], 2, 0);
    assert.equal(actions.handleNextWeek(), null);
    actions.recordMatchResult(fixtures[0], 2, 0);
    assert.notEqual(actions.handleNextWeek(), null);
    assert.equal(actions.handleNextWeek(), null);
    for (const fixture of fixtures.slice(1)) {
      actions.recordMatchResult(fixture, 2, 0);
      playRequiredCupMatch(actions);
      assert.notEqual(actions.handleNextWeek(), null);
      assert.equal(actions.handleNextWeek(), null);
    }
    const nextSeason = loadGameState()!;
    assert.equal(nextSeason.season, 2);
    const nextFixture = getSeasonFixtures(nextSeason.selectedClub, nextSeason.leagueMembership)[0];
    actions.recordMatchResult(nextFixture, 2, 0);
    assert.notEqual(actions.handleNextWeek(), null);
    assert.equal(actions.handleNextWeek(), null);
  });

  it('rejects non-finite game, economy, transaction and summary fields', () => {
    for (const value of [NaN, Infinity, -Infinity]) {
      const state = loadGameState({
        selectedClub: club, budget: value, season: value, week: value,
        fanCount: value, fanMood: value, stadiumCapacity: value,
        economy: {
          debt: value, stadiumBookValue: value, consecutiveCrisisWeeks: value,
          transactionSequence: value,
          transactions: [
            { ...createEconomyTransaction(1, 1, 1, 'income', 'loan', 10, 'Loan'), amount: value },
            createEconomyTransaction(2, value, 1, 'income', 'loan', 10, 'Loan'),
            createEconomyTransaction(3, 1, value, 'income', 'loan', 10, 'Loan'),
          ],
          lastWeekSummary: { season: 1, week: 1, income: value, expenses: 0, net: value },
        },
      })!;
      assert.equal(state.budget, 10000000);
      assert.equal(state.season, 1);
      assert.equal(state.week, 1);
      assert.equal(state.fanCount, 1200);
      assert.equal(state.fanMood, 50);
      assert.equal(state.stadiumCapacity, 3000);
      assert.equal(state.economy.debt, 0);
      assert.equal(state.economy.consecutiveCrisisWeeks, 0);
      assert.equal(state.economy.transactionSequence, 0);
      assert.equal(state.economy.lastWeekSummary, null);
      assert.deepEqual(state.economy.transactions, []);
      assert.ok(Number.isFinite(state.economy.stadiumBookValue));
      assert.ok(Number.isFinite(state.economy.weeklyInterestRate));
    }
  });

  it('normalizes finite but invalid save ranges before gameplay calculations', () => {
    const state = loadGameState({
      selectedClub: club,
      budget: Number.MAX_VALUE,
      fanCount: -10,
      fanMood: 150,
      stadiumCapacity: 0,
      season: 0,
      week: -2,
    })!;
    assert.equal(state.budget, 10000000);
    assert.equal(state.fanCount, 1200);
    assert.equal(state.fanMood, 100);
    assert.equal(state.stadiumCapacity, 3000);
    assert.equal(state.season, 1);
    assert.equal(state.week, 1);
  });

  it('keeps transaction IDs unique beyond the ledger limit and across reloads', () => {
    let state = loadGameState({ selectedClub: club, budget: 100000000 })!;
    const ids = new Set<string>();
    for (let index = 0; index < 200; index += 1) {
      state = purchasePlayer(state, 'buy1');
      ids.add(state.economy.transactions[state.economy.transactions.length - 1]!.id);
      state = sellOwnedPlayer(state, 'buy1');
      ids.add(state.economy.transactions[state.economy.transactions.length - 1]!.id);
    }
    assert.equal(ids.size, 400);
    assert.equal(state.economy.transactions.length, 180);
    assert.equal(state.economy.transactionSequence, 400);
    saved = JSON.stringify(state);
    state = purchasePlayer(loadGameState()!, 'buy1');
    assert.equal(state.economy.transactionSequence, 401);
    assert.equal(ids.has(state.economy.transactions[state.economy.transactions.length - 1]!.id), false);
  });

  it('migrates missing or stale counters and repairs legacy duplicate ledger IDs', () => {
    const transaction = createEconomyTransaction(900, 1, 1, 'income', 'loan', 10, 'Loan');
    for (const transactionSequence of [undefined, 1, NaN, Infinity]) {
      const state = loadGameState({
        selectedClub: club, budget: 100000000,
        economy: { transactionSequence, transactions: [transaction, transaction] },
      })!;
      assert.equal(state.economy.transactionSequence, 900);
      assert.equal(new Set(state.economy.transactions.map(entry => entry.id)).size, 2);
      const next = purchasePlayer(state, 'buy1');
      assert.equal(next.economy.transactionSequence, 901);
      saved = JSON.stringify(next);
      assert.deepEqual(loadGameState(), next);
    }
  });

  it('makes rapid calls through the same stale provider callbacks authoritative', () => {
    const [first, second] = TRANSFER_MARKET_PLAYERS;
    saved = JSON.stringify({ selectedClub: club, budget: first.value + second.value - 1 });
    let actions!: ReturnType<typeof useGame>;
    const Capture = () => {
      actions = useGame();
      return null;
    };
    renderToString(createElement(GameProvider, { children: createElement(Capture) }));
    assert.equal(actions.addPlayer({ ...first, value: 0 }), true);
    assert.equal(actions.addPlayer(first), false);
    assert.equal(actions.addPlayer({ ...first, id: 'own_buy1_1_1_2' }), false);
    assert.equal(actions.addPlayer(second), false);
    actions.sellPlayer(first.id);
    actions.sellPlayer(first.id);
    assert.equal(actions.addPlayer(second), true);
    assert.equal(actions.addPlayer(first), false);
  });

  it('migrates owned market clones, preserves finances, and gives ownership priority over market copies', () => {
    const source = TRANSFER_MARKET_PLAYERS[0];
    saved = JSON.stringify({
      selectedClub: club, budget: 456789, season: 3, week: 8,
      squad: { clubId: club.id, players: {
        own_buy1_1_1_1: { ...source, id: 'own_buy1_1_1_1', age: 34, asi: 888 },
        duplicateKey: { ...source, id: 'own_buy1_1_1_1', age: 20 },
      } },
      transferMarket: { buy1: source, alias: { ...TRANSFER_MARKET_PLAYERS[1], id: 'buy2' } },
    });
    const state = loadGameState()!;
    assert.deepEqual(Object.keys(state.squad.players), ['buy1']);
    assert.equal(state.squad.players.buy1.age, 34);
    assert.equal(state.squad.players.buy1.asi, 100);
    assert.equal(state.budget, 456789);
    assert.equal(state.season, 3);
    assert.equal(state.week, 8);
    assert.deepEqual(Object.keys(state.transferMarket), ['buy2']);
    saved = JSON.stringify(state);
    assert.deepEqual(loadGameState(), state);
  });

  it('removes migrated owned identities from a legacy static market', () => {
    saved = JSON.stringify({
      selectedTeam: club,
      players: { own_buy1_1_1_1: { ...TRANSFER_MARKET_PLAYERS[0], id: 'own_buy1_1_1_1' } },
    });
    const state = loadGameState()!;
    assert.equal(state.transferMarket.buy1, undefined);
    assert.equal(Object.keys(state.transferMarket).length, TRANSFER_MARKET_PLAYERS.length - 1);
    assert.equal(purchasePlayer(state, 'buy1'), state);
  });

  it('transfers one stable identity, charges once, and rejects repeated/stale or unavailable purchases', () => {
    saved = JSON.stringify({ selectedClub: club, budget: 100000000 });
    const initial = loadGameState()!;
    const player = initial.transferMarket.buy1;
    const purchased = purchasePlayer(initial, player.id);
    assert.equal(purchased.budget, initial.budget - player.value);
    assert.equal(purchased.squad.players.buy1.id, 'buy1');
    assert.equal(purchased.transferMarket.buy1, undefined);
    assert.equal(purchased.economy.transactions.length, 1);
    assert.equal(purchasePlayer(purchased, 'buy1'), purchased);
    assert.equal(purchasePlayer(purchased, 'own_buy1_1_1_2'), purchased);
    assert.equal(purchasePlayer(purchased, 'unknown'), purchased);
    saved = JSON.stringify(purchased);
    const reloaded = loadGameState()!;
    assert.deepEqual(reloaded, purchased);
    assert.equal(purchasePlayer(reloaded, 'buy1'), reloaded);
    const sold = sellOwnedPlayer(reloaded, 'buy1');
    assert.equal(sold.budget, initial.budget);
    assert.equal(sold.squad.players.buy1, undefined);
    assert.equal(sold.transferMarket.buy1.id, 'buy1');
    assert.equal(sellOwnedPlayer(sold, 'buy1'), sold);
    saved = JSON.stringify(sold);
    assert.deepEqual(loadGameState(), sold);
    const boughtAgain = purchasePlayer(loadGameState()!, 'buy1');
    assert.equal(boughtAgain.squad.players.buy1.id, 'buy1');
    assert.equal(boughtAgain.economy.transactions.length, 3);
  });

  it('rejects insufficient funds, bankruptcy, and invalid prices without charging', () => {
    saved = JSON.stringify({ selectedClub: club, budget: 0 });
    const state = loadGameState()!;
    assert.equal(purchasePlayer(state, 'buy1'), state);
    const bankrupt = { ...state, budget: 100000000, economy: { ...state.economy, isBankrupt: true } };
    assert.equal(purchasePlayer(bankrupt, 'buy1'), bankrupt);
    for (const price of [-1, NaN, Infinity]) {
      const invalid = {
        ...state, budget: 100000000,
        transferMarket: { ...state.transferMarket, buy1: { ...state.transferMarket.buy1, askingPrice: price } },
      };
      assert.equal(purchasePlayer(invalid, 'buy1'), invalid);
    }
  });

  it('uses the market asking price consistently for purchase validation and accounting', () => {
    const initial = loadGameState({ selectedClub: club, budget: 100000000 })!;
    const player = initial.transferMarket.buy1;
    const askingPrice = player.value + 50000;
    const priced = {
      ...initial,
      budget: askingPrice,
      transferMarket: {
        ...initial.transferMarket,
        buy1: { ...player, askingPrice },
      },
    };
    const purchased = purchasePlayer(priced, player.id);
    assert.equal(purchased.budget, 0);
    assert.equal(purchased.economy.transactions[0].amount, askingPrice);
  });

  it('preserves progression and immutable IDs through sale, repurchase and global ownership views', () => {
    saved = JSON.stringify({ selectedClub: club, budget: 100000000 });
    const initial = loadGameState()!;
    const player = Object.values(initial.squad.players)[0];
    const progressed = updateOwnedPlayer(initial, player.id, { id: 'changed-id', asi: 100, age: 34 });
    assert.equal(progressed.squad.players[player.id].id, player.id);
    assert.equal(progressed.squad.players['changed-id'], undefined);
    const sold = sellOwnedPlayer(progressed, player.id);
    assert.equal(getCurrentTeamSquad(club, sold.squad, sold.transferMarket).some(p => p.id === player.id), false);
    const purchased = purchasePlayer(sold, player.id);
    assert.equal(purchased.squad.players[player.id].asi, 100);
    assert.equal(purchased.squad.players[player.id].age, 34);
    const otherPlayer = Object.values(getTeamSquadRecord(otherClub))[0];
    const relocated = purchasePlayer({
      ...purchased, transferMarket: { ...purchased.transferMarket, [otherPlayer.id]: otherPlayer },
    }, otherPlayer.id);
    assert.equal(getCurrentTeamSquad(otherClub, relocated.squad, relocated.transferMarket)
      .some(p => p.id === otherPlayer.id), false);
    const world = LEAGUES.flatMap(league => league.teams.flatMap(team =>
      getCurrentTeamSquad(team, relocated.squad, relocated.transferMarket)));
    const ids = [...world, ...Object.values(relocated.transferMarket)].map(p => p.id);
    assert.equal(ids.length, PLAYER_REGISTRY.playerOrder.length);
    assert.equal(new Set(ids).size, ids.length);
    for (const record of [relocated.squad.players, relocated.transferMarket]) {
      for (const [key, currentPlayer] of Object.entries(record)) {
        assert.equal(key, currentPlayer.id);
      }
    }
  });

  it('migrates a legacy save without losing transfers, finances or season progress', () => {
    const player = { ...Object.values(getTeamSquadRecord(club))[0], isForSale: true, askingPrice: 123456 };
    const players = normalizePlayerRecord({ [player.id]: player });
    const economy = { ...createDefaultEconomyState(club, 5500), debt: 400000, lastLoanWeekKey: '2-7' };
    saved = JSON.stringify({
      selectedTeam: club, players, budget: 765432, fanCount: 1500,
      fanMood: 65, stadiumCapacity: 5500, season: 2, week: 7, economy,
    });

    const state = loadGameState();
    assert.ok(state);
    assert.deepEqual(state.selectedClub, club);
    assert.deepEqual(state.squad, { clubId: club.id, players });
    assert.equal(state.budget, 765432);
    assert.equal(state.fanCount, 1500);
    assert.equal(state.fanMood, 65);
    assert.equal(state.stadiumCapacity, 5500);
    assert.equal(state.season, 2);
    assert.equal(state.week, 7);
    assert.equal(state.economy.debt, 400000);
    assert.equal(state.economy.lastLoanWeekKey, '2-7');
    assert.equal('selectedTeam' in state, false);
    assert.equal('players' in state, false);

    saved = JSON.stringify(state);
    assert.deepEqual(loadGameState(), state);
  });

  it('prefers the new club and squad fields over obsolete legacy fields', () => {
    const players = normalizePlayerRecord(getTeamSquadRecord(club));
    saved = JSON.stringify({
      selectedClub: club, squad: { clubId: club.id, players },
      selectedTeam: otherClub, players: getTeamSquadRecord(otherClub),
    });
    assert.deepEqual(loadGameState()?.squad, { clubId: club.id, players });
    assert.deepEqual(loadGameState()?.selectedClub, club);
  });

  it('backfills missing player data using the selected club', () => {
    saved = JSON.stringify({ selectedTeam: club });
    assert.deepEqual(loadGameState()?.squad, { clubId: club.id, players: getTeamSquadRecord(club) });
  });

  it('preserves recorded matches, season archives and economy transactions', () => {
    const fixture = getSeasonFixtures(club)[0];
    const leagueMatches = buildRoundMatchRecords(
      getLeagueSeasonSchedule(club), 1, club.id, fixture.id, { homeGoals: 2, awayGoals: 1 }, [],
    );
    const entry = buildSeasonArchiveEntry(club, 1, leagueMatches);
    assert.ok(entry);
    const transaction = {
      id: 'saved-sale', season: 1, week: 1, type: 'income', category: 'player_sale',
      amount: 250000, description: 'Salg af spiller',
    };
    saved = JSON.stringify({
      selectedTeam: club, players: getTeamSquadRecord(club), season: 2, week: 1,
      leagueMatches, seasonHistory: [entry],
      economy: { ...createDefaultEconomyState(club, 3000), transactions: [transaction] },
    });
    const state = loadGameState();
    assert.ok(state);
    assert.deepEqual(state.leagueMatches, normalizeLeagueMatchRecords(leagueMatches));
    assert.deepEqual(state.seasonHistory, [entry]);
    assert.deepEqual(state.economy.transactions, [transaction]);
  });

  it('backfills invalid player data using the selected club', () => {
    saved = JSON.stringify({ selectedClub: club, squad: { clubId: club.id, players: { invalid: {} } } });
    assert.deepEqual(loadGameState()?.squad, { clubId: club.id, players: getTeamSquadRecord(club) });
  });

  it('preserves intentionally empty legacy and new squads', () => {
    for (const fields of [
      { selectedTeam: club, players: {} },
      { selectedClub: club, squad: { clubId: club.id, players: {} } },
    ]) {
      saved = JSON.stringify(fields);
      assert.deepEqual(loadGameState()?.squad, { clubId: club.id, players: {} });
    }
  });

  it('never attaches another club’s saved squad to the selected club', () => {
    saved = JSON.stringify({
      selectedClub: club,
      squad: { clubId: otherClub.id, players: getTeamSquadRecord(otherClub) },
    });
    assert.deepEqual(loadGameState()?.squad, { clubId: club.id, players: getTeamSquadRecord(club) });
  });

  it('does not restore an obsolete club when the new selected club is explicitly null', () => {
    saved = JSON.stringify({ selectedClub: null, selectedTeam: club, players: getTeamSquadRecord(club) });
    assert.equal(loadGameState()?.selectedClub, null);
    assert.deepEqual(loadGameState()?.squad, { clubId: '', players: {} });
  });

  it('returns null when there is no saved game', () => {
    assert.equal(loadGameState(), null);
  });
});


describe('resumable matchday progression', () => {
  const withLineup = () => {
    const players = getTeamSquadRecord(club);
    return loadGameState({
      selectedClub: club, budget: 100000000,
      squad: { clubId: club.id, players }, startingLineup: Object.keys(players).slice(0, 11),
    })!;
  };
  const captureActions = (initialState: unknown) => {
    let actions!: ReturnType<typeof useGame>;
    const Capture = () => { actions = useGame(); return null; };
    renderToString(createElement(GameProvider, { initialState, children: createElement(Capture) }));
    return actions;
  };

  it('saves the entire simulated round immediately and restores identical results after reload', () => {
    const state = withLineup();
    const fixture = getSeasonFixtures(club)[0];
    const actions = captureActions(state);
    assert.equal(actions.startMatch(fixture.id), true);
    assert.equal(actions.startMatch(fixture.id), false);
    assert.equal(actions.startMatch(getSeasonFixtures(club)[1].id), false);
    assert.equal(actions.handleNextWeek(), null);
    const reloaded = loadGameState()!;
    const pending = reloaded.pendingMatch!;
    assert.equal(pending.week, 1);
    assert.equal(pending.records.length, 6);
    assert.equal(reloaded.leagueMatches.length, 0);
    assert.equal(reloaded.fanCount, state.fanCount);
    assert.equal(finishRoundMatch(reloaded, pending, pending.startedAt + MATCH_DURATION_MS - 1), reloaded);
    const finished = finishRoundMatch(reloaded, pending, pending.startedAt + MATCH_DURATION_MS);
    assert.deepEqual(finished.leagueMatches, pending.records);
    assert.equal(finished.pendingMatch, null);
    assert.equal(finished.budget, state.budget);
    assert.equal(finishRoundMatch(finished, pending, pending.startedAt + MATCH_DURATION_MS), finished);
    assert.equal(startRoundMatch(finished, fixture.id), finished);
    assert.equal(startRoundMatch(finished, getSeasonFixtures(club)[1].id), finished);

    const markup = renderToString(createElement(GameProvider, {
      initialState: JSON.parse(JSON.stringify(finished)), children: createElement(MatchView),
    }));
    assert.match(markup, /Kamp Resultat/);
    assert.match(markup, /Gå til næste uge/);
    assert.doesNotMatch(markup, /Start Kamp/);
    const liveMarkup = renderToString(createElement(GameProvider, {
      initialState: reloaded, children: createElement(MatchView),
    }));
    assert.match(liveMarkup, /Kamp i gang/);
    assert.doesNotMatch(liveMarkup, /Start Kamp/);
  });

  it('rejects invalid lineups and stale or damaged pending records without changing the saved round', () => {
    const state = withLineup();
    const fixture = getSeasonFixtures(club)[0];
    const underfilled = { ...state, startingLineup: state.startingLineup.slice(0, 7) };
    assert.equal(startRoundMatch(underfilled, fixture.id), underfilled);
    assert.equal(startRoundMatch(state, getSeasonFixtures(club)[1].id), state);
    const live = startRoundMatch(state, fixture.id, 1000);
    const pending = live.pendingMatch!;
    assert.ok(pending);
    const corrupted = loadGameState({ ...live, pendingMatch: { ...pending, records: pending.records.slice(1) } })!;
    assert.equal(corrupted.pendingMatch, null);
    assert.equal(corrupted.leagueMatches.length, 0);
    const wrongWeek = loadGameState({ ...live, pendingMatch: { ...pending, week: 2 } })!;
    assert.equal(wrongWeek.pendingMatch, null);
    assert.equal(finishRoundMatch(live, { ...pending }, 1000 + MATCH_DURATION_MS), live);
  });

  it('settles consecutive pre-recorded legacy rounds separately instead of skipping their finances', () => {
    const state = withLineup();
    const schedule = getLeagueSeasonSchedule(club);
    const fixtures = getSeasonFixtures(club);
    const first = buildRoundMatchRecords(schedule, 1, club.id, fixtures[0].id, { homeGoals: 1, awayGoals: 0 }, []);
    const second = buildRoundMatchRecords(schedule, 1, club.id, fixtures[1].id, { homeGoals: 0, awayGoals: 1 }, first);
    const actions = captureActions({ ...state, leagueMatches: [...first, ...second] });
    assert.notEqual(actions.handleNextWeek('1-1'), null);
    assert.equal(actions.handleNextWeek('1-1'), null);
    assert.equal(loadGameState()!.week, 2);
    assert.notEqual(actions.handleNextWeek('1-2'), null);
    const next = loadGameState()!;
    assert.equal(next.week, 3);
    assert.deepEqual(next.economy.transactions.filter(t => t.category === 'ticket_sales').map(t => t.week), fixtures.slice(0,2).filter(f=>f.isHome).map(f=>f.week));
  });

  it('completes 22 ordered rounds with reloads, one settlement per round and a correct season transition', () => {
    let state = withLineup();
    const fixtures = getSeasonFixtures(club);
    for (const fixture of fixtures) {
      const before = state;
      assert.equal(state.week, fixture.week);
      state = startRoundMatch(state, fixture.id, 1000);
      assert.ok(state.pendingMatch);
      state = loadGameState(JSON.parse(JSON.stringify(state)))!;
      const pending = state.pendingMatch!;
      state = finishRoundMatch(state, pending, 1000 + MATCH_DURATION_MS);
      assert.equal(state.leagueMatches.length, fixture.week * 6);
      assert.ok(getCurrentWeekMatch(state));
      const actions = captureActions(JSON.parse(JSON.stringify(state)));
      const cupFixture=getUpcomingCupFixture(state);
      playRequiredCupMatch(actions,state);
      const settlementState=cupFixture ? loadGameState()! : state;
      const cupRecord=getCurrentCupRecord(settlementState);
      const cupHome=Boolean(cupRecord?.winnerId && cupRecord.homeTeamId===club.id);
      const expectedCupOperations=cupHome ? 120*Math.max(0,Math.min(settlementState.fanCount,settlementState.stadiumCapacity)-500) : 0;
      assert.notEqual(actions.handleNextWeek(`1-${fixture.week}`), null);
      assert.equal(actions.handleNextWeek(`1-${fixture.week}`), null);
      state = loadGameState()!;
      assert.equal(state.economy.lastProcessedWeekKey, `1-${fixture.week}`);
      const period = state.economy.transactions.filter(t => t.season === 1 && t.week === fixture.week);
      assert.equal(period.filter(t => t.category === 'ticket_sales').length, Number(fixture.isHome));
      assert.equal(period.filter(t => t.category === 'media_income').length, 1);
      assert.equal(period.filter(t => t.category === 'sponsor').length, 1);
      assert.equal(period.filter(t => t.category === 'wages').length, 1);
      assert.equal(period.filter(t => t.category === 'operations').length, 1);
      const cupCharges=period.filter(t=>t.category==='cup_operations');
      assert.equal(cupCharges.length,Number(cupHome));
      assert.equal(cupCharges.reduce((sum,t)=>sum+t.amount,0),expectedCupOperations);
      assert.equal(state.budget, before.budget + period.reduce((sum, t) => sum + (t.type === 'income' ? t.amount : -t.amount), 0));
    }
    assert.equal(state.season, 2);
    assert.equal(state.week, 1);
    assert.equal(state.leagueMatches.length, 132);
    assert.equal(new Set(state.leagueMatches.map(m => `${m.season}:${m.fixtureId}`)).size, 132);
    assert.equal(state.seasonHistory.length, 1);
    assert.equal(state.seasonHistory[0].season, 1);
    assert.ok(buildLeagueStandings(club, 1, state.leagueMatches).every(team => team.played === 22));
    assert.ok(buildLeagueStandings(club, 2, state.leagueMatches).every(team => team.played === 0));
    const completedCupMatches=state.cupSeasons[0].matches.filter(m=>m.isUserMatch);
    assert.equal(state.economy.transactionSequence, 99+completedCupMatches.length+2*completedCupMatches.filter(m=>m.homeTeamId===club.id).length);
  });
});
