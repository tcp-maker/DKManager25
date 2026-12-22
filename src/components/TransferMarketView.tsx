import React, { useState } from 'react';
import { getAcademySaleWeeksRemaining } from '../lib/academy';
import ConfirmAction from './ConfirmAction';
import PlayerDetailsPanel from './PlayerDetailsPanel';
import {
  TRANSFER_CATEGORIES,
  TRANSFER_CATEGORY_LABELS,
  ROLE_LABELS,
  playerMatchesTransferCategory,
  type TransferCategory,
} from '../data/players';
import { estimateWeeklySalary, formatCurrency } from '../lib/economy';
import { useGame } from '../context/GameContext';
import { Player } from '../types/player';
import { MAX_SQUAD_SIZE, MIN_MATCH_SQUAD_SIZE } from '../types/squads';

export const getPurchasePrice = (player: Player) => player.askingPrice ?? player.value;

export const sortTransferPlayers = (players: Player[], sort: 'standard' | 'price'): Player[] =>
  sort === 'price' ? [...players].sort((a, b) => getPurchasePrice(a) - getPurchasePrice(b) || a.name.localeCompare(b.name, 'da-DK')) : players;

const TransferMarketView: React.FC = () => {
  const { gameState, sellPlayer, updatePlayer, addPlayer } = useGame();
  const needsPlayers = Object.keys(gameState.squad.players).length < MIN_MATCH_SQUAD_SIZE;
  const [activeTab, setActiveTab] = useState<'squad' | 'market'>(() => needsPlayers ? 'market' : 'squad');
  const [marketSort, setMarketSort] = useState<'standard' | 'price'>(() => needsPlayers ? 'price' : 'standard');
  const [activeMarketCategory, setActiveMarketCategory] = useState<TransferCategory>('all');
  const [selectedBuyPlayer, setSelectedBuyPlayer] = useState<Player | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Konverter Record til Array
  const playerList = Object.values(gameState.squad.players);
  const isSquadFull = playerList.length >= MAX_SQUAD_SIZE;
  const saleWeeks=(id:string)=>getAcademySaleWeeksRemaining(gameState.academy,id,gameState.season,gameState.week);
  const playersForSale = playerList.filter(p => p.isForSale);
  const squadPlayers = playerList.filter(p => !p.isForSale);

  const availableForBuy = Object.values(gameState.transferMarket)
    .filter(player => !Object.prototype.hasOwnProperty.call(gameState.squad.players, player.id));
  const filteredAvailableForBuy = sortTransferPlayers(
    availableForBuy.filter(player => playerMatchesTransferCategory(player, activeMarketCategory)),
    marketSort,
  );

  const handleSellPlayer = (playerId: string): string | null => {
    const player = gameState.squad.players[playerId];
    if (!player) {
      return 'Spilleren findes ikke længere i truppen.';
    }

    if (saleWeeks(playerId)>0) return `Talentet kan først sælges om ${saleWeeks(playerId)} uger.`;
    if (!sellPlayer(playerId)) return 'Salget kunne ikke gennemføres.';
    setStatusMessage(`${player.name} blev solgt for ${player.value.toLocaleString('da-DK')} kr.`);
    return null;
  };

  const handleBuyPlayer = (player: Player): string | null => {
    if (Object.keys(gameState.squad.players).length >= MAX_SQUAD_SIZE) {
      return `Truppen er fuld. Du kan højst have ${MAX_SQUAD_SIZE} spillere.`;
    }

    const price = getPurchasePrice(player);
    if (gameState.budget < price) {
      return `Ikke tilstrækkelige midler. Du har ${gameState.budget.toLocaleString('da-DK')} kr, men ${player.name} koster ${price.toLocaleString('da-DK')} kr.`;
    }

    const wasAdded = addPlayer(player);
    if (!wasAdded) {
      return `Købet af ${player.name} kunne ikke gennemføres.`;
    }

    setSelectedBuyPlayer(null);
    setStatusMessage(`${player.name} blev købt for ${price.toLocaleString('da-DK')} kr.`);
    return null;
  };

  const handleToggleSale = (playerId: string) => {
    const player = gameState.squad.players[playerId];
    if (player && (player.isForSale || saleWeeks(playerId)===0)) {
      updatePlayer(playerId, {
        isForSale: !player.isForSale,
        askingPrice: !player.isForSale ? player.value : undefined
      });
    }
  };

  return (
    <div className="max-w-2xl mx-auto sm:p-4">
      <h1 className="text-3xl font-bold mb-6">Transfermarked</h1>

      {/* Budget Info */}
      <div className="bg-blue-50 border-l-4 border-blue-500 p-4 mb-6 rounded">
        <p className="text-lg font-semibold">Budget: <span className="text-blue-600">{gameState.budget.toLocaleString('da-DK')} kr</span></p>
        <p className="text-sm text-gray-600">Sæson {gameState.season} • Uge {gameState.week}</p>
      </div>

      {statusMessage && (
        <div role="status" className="mb-6 rounded border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {statusMessage}
        </div>
      )}

      {/* Tabs */}
      <div role="tablist" aria-label="Transfermarked" className="mb-6 flex flex-wrap gap-1 border-b">
        <button
          type="button"
          role="tab"
          id="transfer-squad-tab"
          aria-selected={activeTab === 'squad'}
          aria-controls="transfer-squad-panel"
          onClick={() => setActiveTab('squad')}
          className={`px-4 py-2 font-semibold border-b-2 ${
            activeTab === 'squad'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-gray-600 hover:text-gray-900'
          }`}
        >
          Min Trup ({playerList.length}/{MAX_SQUAD_SIZE})
        </button>
        <button
          type="button"
          role="tab"
          id="transfer-market-tab"
          aria-selected={activeTab === 'market'}
          aria-controls="transfer-market-panel"
          onClick={() => setActiveTab('market')}
          className={`px-4 py-2 font-semibold border-b-2 ${
            activeTab === 'market'
              ? 'border-blue-600 text-blue-600'
              : 'border-transparent text-gray-600 hover:text-gray-900'
          }`}
        >
          Køb Spillere ({availableForBuy.length})
        </button>
      </div>

      {/* Squad Tab */}
      {activeTab === 'squad' && (
        <div role="tabpanel" id="transfer-squad-panel" aria-labelledby="transfer-squad-tab" tabIndex={0}>
          <h2 className="text-2xl font-bold mb-4">Min Trup</h2>
          {squadPlayers.length === 0 ? (
            <p className="text-gray-500 text-center py-8">Ingen spillere i trupen endnu</p>
          ) : (
            <div className="space-y-3">
              {squadPlayers.map(player => (
                <div key={player.id} className="bg-white border border-gray-200 rounded-lg p-4 flex flex-wrap gap-3 justify-between items-center hover:shadow-md transition">
                  <div className="min-w-0 flex-1 break-words">
                    <h3 className="font-bold text-lg">{player.name}</h3>
                    <p className="text-sm text-gray-600">{ROLE_LABELS[player.primaryRole]} • {player.age} år • ASI: {player.asi}</p>
                    <p className="text-sm font-semibold text-green-600">Værdi: {player.value.toLocaleString('da-DK')} kr</p>
                    {saleWeeks(player.id)>0 && <p className="text-xs font-medium text-gray-600">Akademitalent · salgsbinding: {saleWeeks(player.id)} uger</p>}
                  </div>
                  <button
                    disabled={saleWeeks(player.id)>0}
                    onClick={() => handleToggleSale(player.id)}
                    className="bg-orange-500 hover:bg-orange-600 text-white font-bold py-2 px-4 rounded transition disabled:bg-gray-300 disabled:text-gray-600 disabled:cursor-not-allowed"
                  >
                    Sælg
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Spillere til salg */}
          {playersForSale.length > 0 && (
            <div className="mt-8">
              <h3 className="text-xl font-bold mb-4 text-orange-600">Til Salg</h3>
              <div className="space-y-3">
                {playersForSale.map(player => (
                  <div key={player.id} className="bg-orange-50 border-2 border-orange-300 rounded-lg p-4 flex flex-wrap gap-3 justify-between items-center">
                    <div className="min-w-0 flex-1 break-words">
                      <h3 className="font-bold text-lg">{player.name}</h3>
                      <p className="text-sm text-gray-600">{ROLE_LABELS[player.primaryRole]} • ASI: {player.asi}</p>
                      <p className="text-sm font-semibold text-orange-600">Prisønsker: {player.askingPrice?.toLocaleString('da-DK')} kr</p>
                    </div>
                    <div className="min-w-0 w-full sm:w-auto">
                      <button
                        onClick={() => handleToggleSale(player.id)}
                        className="bg-gray-500 hover:bg-gray-600 text-white font-bold py-2 px-4 rounded transition"
                      >
                        Annuller
                      </button>
                      <div className="mt-2">
                        <ConfirmAction
                          label="Sælg Nu"
                          confirmLabel="Bekræft salg"
                          confirmMessage={`Sælg ${player.name} nu for ${player.value.toLocaleString('da-DK')} kr? Denne handling kan ikke fortrydes.`}
                          onConfirm={() => handleSellPlayer(player.id)}
                          disabled={saleWeeks(player.id)>0}
                          disabledMessage={`Salgsbinding: ${saleWeeks(player.id)} uger.`}
                          buttonClassName="bg-green-500 hover:bg-green-600 text-white"
                          confirmButtonClassName="bg-green-600 hover:bg-green-700 text-white"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Market Tab */}
      {activeTab === 'market' && (
        <div role="tabpanel" id="transfer-market-panel" aria-labelledby="transfer-market-tab" tabIndex={0}>
          <h2 className="text-2xl font-bold mb-4">Ledige Spillere</h2>
          <p className="mb-4 text-sm text-gray-600">
            Trup: {playerList.length}/{MAX_SQUAD_SIZE} spillere
          </p>
          <div
            className="mb-5 flex gap-2 overflow-x-auto pb-2"
            role="tablist"
            aria-label="Transfermarkedets positioner"
          >
            {TRANSFER_CATEGORIES.map(category => {
              const count = category === 'all'
                ? availableForBuy.length
                : availableForBuy.filter(player => playerMatchesTransferCategory(player, category)).length;
              return (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={activeMarketCategory === category}
                  onClick={() => {
                    setActiveMarketCategory(category);
                    setSelectedBuyPlayer(null);
                  }}
                  className={`whitespace-nowrap rounded-full border px-3 py-2 text-sm font-semibold transition ${
                    activeMarketCategory === category
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-gray-300 bg-white text-gray-700 hover:border-blue-400'
                  }`}
                >
                  {TRANSFER_CATEGORY_LABELS[category]} ({count})
                </button>
              );
            })}
          </div>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="transfer-sort" className="text-sm font-semibold text-gray-700">Sortér spillere</label>
            <select
              id="transfer-sort"
              value={marketSort}
              onChange={event => {
                setMarketSort(event.target.value === 'price' ? 'price' : 'standard');
                setSelectedBuyPlayer(null);
              }}
              className="rounded border border-gray-300 bg-white px-3 py-2 text-sm"
            >
              <option value="standard">Standard</option>
              <option value="price">Laveste købspris først</option>
            </select>
          </div>
          {isSquadFull && (
            <p role="status" className="mb-4 rounded border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Truppen er fuld. Sælg en spiller, før du køber flere.
            </p>
          )}
          {filteredAvailableForBuy.length === 0 ? (
            <p className="text-gray-500 text-center py-8">
              Ingen {TRANSFER_CATEGORY_LABELS[activeMarketCategory].toLocaleLowerCase('da-DK')} på markedet
            </p>
          ) : (
            <div className="space-y-3">
              {filteredAvailableForBuy.map(player => (
                <div key={player.id} className={`bg-white border rounded-lg p-4 transition ${
                  selectedBuyPlayer?.id === player.id
                    ? 'border-blue-500 bg-blue-50 shadow-md'
                    : 'border-gray-200 hover:shadow-md'
                }`}>
                  <button
                    type="button"
                    onClick={() => setSelectedBuyPlayer(selectedBuyPlayer?.id === player.id ? null : player)}
                    aria-expanded={selectedBuyPlayer?.id === player.id}
                    aria-controls={selectedBuyPlayer?.id === player.id ? `transfer-player-${player.id}` : undefined}
                    className="flex w-full items-start justify-between gap-3 text-left focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <span className="min-w-0 flex-1 break-words">
                      <span className="block font-bold text-lg">{player.name}</span>
                      <span className="block text-sm text-gray-600">{ROLE_LABELS[player.primaryRole]} • {player.age} år • ASI: {player.asi}</span>
                      <span className="mt-2 block text-lg font-bold text-blue-600">Pris: {getPurchasePrice(player).toLocaleString('da-DK')} kr</span>
                    </span>
                    <span className={`rounded px-3 py-1 text-xs font-bold ${
                      gameState.budget >= getPurchasePrice(player)
                        ? 'bg-green-100 text-green-800'
                        : 'bg-red-100 text-red-800'
                    }`}>
                      {gameState.budget >= getPurchasePrice(player) ? 'Råd' : 'For dyr'}
                    </span>
                  </button>

                  {/* Expanded details */}
                  {selectedBuyPlayer?.id === player.id && (
                    <div id={`transfer-player-${player.id}`} className="mt-4 pt-4 border-t">
                      <div className="mb-4">
                        <PlayerDetailsPanel player={player} title="Spillerprofil" />
                      </div>
                      <p className="text-sm text-gray-700 mb-4">
                        Køb denne spiller til {getPurchasePrice(player).toLocaleString('da-DK')} kr. Du vil have{' '}
                        <span className="font-bold text-green-600">
                          {(gameState.budget - getPurchasePrice(player)).toLocaleString('da-DK')} kr
                        </span>{' '}
                        tilbage.
                      </p>
                      <p className="mb-3 text-sm text-gray-700">Ekstra lønudgift pr. uge: <strong>{formatCurrency(estimateWeeklySalary(player))}</strong></p>
                      <div>
                        <ConfirmAction
                          label={isSquadFull ? 'Trup fuld' : gameState.budget >= getPurchasePrice(player) ? 'Køb Spiller' : 'Ikke råd'}
                          confirmLabel="Bekræft køb"
                          confirmMessage={`Køb ${player.name} for ${getPurchasePrice(player).toLocaleString('da-DK')} kr? Du vil have ${(gameState.budget - getPurchasePrice(player)).toLocaleString('da-DK')} kr tilbage bagefter.`}
                          onConfirm={() => handleBuyPlayer(player)}
                          disabled={isSquadFull || gameState.budget < getPurchasePrice(player)}
                          disabledMessage={isSquadFull
                            ? `Du kan højst have ${MAX_SQUAD_SIZE} spillere.`
                            : gameState.budget < getPurchasePrice(player)
                              ? `Du mangler ${(getPurchasePrice(player) - gameState.budget).toLocaleString('da-DK')} kr.`
                              : undefined}
                          buttonClassName="bg-blue-600 hover:bg-blue-700 text-white"
                          confirmButtonClassName="bg-blue-700 hover:bg-blue-800 text-white"
                        />
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default TransferMarketView;
