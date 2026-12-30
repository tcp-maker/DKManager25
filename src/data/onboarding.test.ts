import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import App from '../App';
import SelectTeamView from '../components/SelectTeamView';
import SquadReadiness from '../components/SquadReadiness';
import TransferMarketView, { getPurchasePrice, sortTransferPlayers } from '../components/TransferMarketView';
import { createNewClubGameState, finishRoundMatch, GameProvider, getStartingBudget, MATCH_DURATION_MS, purchasePlayer, startRoundMatch, type GameState } from '../context/GameContext';
import { getSeasonFixtures, LEAGUES } from './leagues';
import { MAX_SQUAD_SIZE, MIN_MATCH_SQUAD_SIZE } from '../types/squads';
import { getFormationSlots } from '../lib/formations';

const noop = () => {};
const renderApp = (state: GameState) =>
  renderToStaticMarkup(createElement(GameProvider, { initialState: state, children: createElement(App) }));
const renderTransfer = (state: GameState) =>
  renderToStaticMarkup(createElement(GameProvider, { initialState: state, children: createElement(TransferMarketView) }));
const buyCheapestPlayers = (state: GameState, count: number) =>
  sortTransferPlayers(Object.values(state.transferMarket), 'price').slice(0, count)
    .reduce((current, player) => purchasePlayer(current, player.id), state);

describe('first-match onboarding', () => {
  it('displays the actual division budgets and not the former fixed 10 mio. kr.', () => {
    const markup = renderToStaticMarkup(createElement(SelectTeamView, { onSelectClub: noop }));
    const expected = [15000000, 12000000, 10500000, 9500000];
    for (const [index, league] of LEAGUES.entries()) {
      const budget = expected[index];
      assert.equal(getStartingBudget(league.name), budget);
      assert.ok(markup.includes(`Startbudget: ${budget.toLocaleString('da-DK')} kr.`));
      for (const club of league.teams) {
        assert.equal(createNewClubGameState(club).budget, budget);
      }
    }
    assert.doesNotMatch(markup, /10[.]000[.]000|10 mio[.]/);
  });

  it('provides a feasible route to the required number of purchased players for all 48 clubs at the approved budgets', () => {
    for (const { teams } of LEAGUES) {
      for (const club of teams) {
        const initial = createNewClubGameState(club);
        const bought = buyCheapestPlayers(initial, MIN_MATCH_SQUAD_SIZE);
        assert.equal(Object.keys(bought.squad.players).length, MIN_MATCH_SQUAD_SIZE, club.name);
        assert.ok(bought.budget > 0, club.name);
        const cost = Object.values(bought.squad.players).reduce((sum, player) => sum + getPurchasePrice(initial.transferMarket[player.id]), 0);
        assert.equal(bought.budget, initial.budget - cost, club.name);
      }
    }
  });

  it('shows live remaining-player counts and the appropriate next action', () => {
    const guide = (squadSize: number, isTransferView = false) => renderToStaticMarkup(createElement(SquadReadiness, {
      squadSize, budget: 1230000, isFirstMatch: true, isTransferView, onOpenTransfers: noop, onOpenMatches: noop,
    }));
    assert.match(guide(0), new RegExp(`mindst ${MIN_MATCH_SQUAD_SIZE} spillere mere`));
    assert.match(guide(0), /Gå til transfermarkedet/);
    assert.match(guide(MIN_MATCH_SQUAD_SIZE - 1), /mindst én spiller mere/);
    assert.doesNotMatch(guide(MIN_MATCH_SQUAD_SIZE - 1, true), /Gå til transfermarkedet|Gå til Kampe/);
    assert.match(guide(MIN_MATCH_SQUAD_SIZE), /Gå til Kampe/);
    assert.match(guide(MAX_SQUAD_SIZE, true), /Gå til Kampe/);
    assert.match(guide(MIN_MATCH_SQUAD_SIZE), /1[.]230[.]000 kr[.]/);
  });

  it('uses the saved squad and budget without resetting a manager who reloads', () => {
    const state = buyCheapestPlayers(createNewClubGameState(LEAGUES[3].teams[0]), MIN_MATCH_SQUAD_SIZE - 1);
    const markup = renderApp(JSON.parse(JSON.stringify(state)));
    assert.match(markup, /Din første kamp/);
    assert.ok(markup.includes(`${MIN_MATCH_SQUAD_SIZE - 1} / ${MAX_SQUAD_SIZE}`));
    assert.match(markup, /mindst én spiller mere/);
    assert.ok(markup.includes(state.budget.toLocaleString('da-DK')));
    assert.match(renderApp(buyCheapestPlayers(state, 1)), /Gå til Kampe/);
  });

  it('hides the introductory prompt during an active or completed first match', () => {
    const fresh = createNewClubGameState(LEAGUES[3].teams[0]);
    const sorted = sortTransferPlayers(Object.values(fresh.transferMarket), 'price');
    const chains = ['GK', 'DF', 'MF', 'FW'] as const;
    const recruits = chains.map(chain => sorted.find(player => player.position === chain)!);
    assert.ok(recruits.every(Boolean));
    const initial = recruits.reduce((s, player) => purchasePlayer(s, player.id), fresh);
    const startingLineup = getFormationSlots(initial.formation).map(() => '');
    for (const player of recruits) startingLineup[getFormationSlots(initial.formation).findIndex(slot => slot.position === player.position)] = player.id;
    const state = { ...initial, startingLineup };
    const pending = startRoundMatch(state, getSeasonFixtures(state.selectedClub)[0].id, 1000);
    assert.ok(pending.pendingMatch);
    assert.doesNotMatch(renderApp(pending), /Din første kamp/);
    const finished = finishRoundMatch(pending, pending.pendingMatch!, 1000 + MATCH_DURATION_MS);
    assert.doesNotMatch(renderApp(finished), /Din første kamp/);
  });

  it('opens the low-squad transfer market on buying, with real purchase prices sorted', () => {
    const initial = createNewClubGameState(LEAGUES[3].teams[0]);
    const markup = renderTransfer(initial);
    assert.match(markup, /id="transfer-market-tab" aria-selected="true"/);
    assert.match(markup, /value="price" selected=""/);
    const market = Object.values(initial.transferMarket);
    const original = [...market];
    const sorted = sortTransferPlayers(market, 'price');
    assert.deepEqual(market, original);
    assert.equal(sortTransferPlayers(market, 'standard'), market);
    assert.ok(sorted.every((player, index) => !index || getPurchasePrice(sorted[index - 1]) <= getPurchasePrice(player)));
    const sample = sorted.slice(0, 8);
    const positions = sample.map(player => markup.indexOf(player.name.replace(/&/g, '&amp;')));
    assert.ok(positions.every((position, index) => position >= 0 && (!index || position > positions[index - 1])));
    const ready = buyCheapestPlayers(initial, MIN_MATCH_SQUAD_SIZE);
    assert.match(renderTransfer(ready), /id="transfer-squad-tab" aria-selected="true"/);
  });
});
