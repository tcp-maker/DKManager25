import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useGame } from '../context/GameContext';
import { ROLE_LABELS } from '../data/players';
import PlayerDetailsPanel from './PlayerDetailsPanel';
import TeamBadge from './TeamBadge';

const playerCategories = [
  { position: 'GK', label: 'Målmænd (GK)' },
  { position: 'DF', label: 'Forsvar (DF)' },
  { position: 'MF', label: 'Midtbane (MF)' },
  { position: 'FW', label: 'Angreb (FW)' },
] as const;

const TeamView: React.FC = () => {
  const { gameState, updatePlayer } = useGame();
  const team = gameState.selectedClub;
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const playerDetailsRef = useRef<HTMLDivElement | null>(null);

  if (!team) return <div>Ingen trup valgt</div>;

  const players = Object.values(gameState.squad.players);
  const gkCount = players.filter(p => p.position === 'GK').length;
  const dfCount = players.filter(p => p.position === 'DF').length;
  const mfCount = players.filter(p => p.position === 'MF').length;
  const fwCount = players.filter(p => p.position === 'FW').length;
  const averageAsi = players.length > 0 ? Math.round(players.reduce((sum, player) => sum + player.asi, 0) / players.length) : 0;
  const selectedPlayer = useMemo(
    () => (selectedPlayerId ? gameState.squad.players[selectedPlayerId] ?? null : null),
    [selectedPlayerId, gameState.squad.players],
  );

  useEffect(() => {
    if (!selectedPlayer || !playerDetailsRef.current || typeof window === 'undefined') {
      return;
    }

    const playerDetailsElement = playerDetailsRef.current;
    const viewportOffset = 24;
    const rect = playerDetailsElement.getBoundingClientRect();
    const isAboveViewport = rect.top < viewportOffset;
    const isBelowViewport = rect.bottom > window.innerHeight - viewportOffset;

    if (!isAboveViewport && !isBelowViewport) {
      return;
    }

    const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const targetTop = Math.max(window.scrollY + rect.top - viewportOffset, 0);

    window.scrollTo({
      top: targetTop,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  }, [selectedPlayer?.id]);

  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <TeamBadge team={team} size="lg" />
        <div>
          <h2 className="text-3xl font-bold">{team.name}</h2>
          <p className="text-sm text-gray-600">{team.league}</p>
        </div>
      </div>
      
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
        <div className="bg-white p-4 rounded shadow">
          <p className="text-gray-600">Målmænd (GK)</p>
          <p className="text-2xl font-bold">{gkCount}</p>
        </div>
        <div className="bg-white p-4 rounded shadow">
          <p className="text-gray-600">Forsvar (DF)</p>
          <p className="text-2xl font-bold">{dfCount}</p>
        </div>
        <div className="bg-white p-4 rounded shadow">
          <p className="text-gray-600">Midtbane (MF)</p>
          <p className="text-2xl font-bold">{mfCount}</p>
        </div>
        <div className="bg-white p-4 rounded shadow">
          <p className="text-gray-600">Angreb (FW)</p>
          <p className="text-2xl font-bold">{fwCount}</p>
        </div>
        <div className="bg-white p-4 rounded shadow col-span-2 lg:col-span-1">
          <p className="text-gray-600">ASI (Average Skill Index)</p>
          <p className="text-2xl font-bold text-blue-600">{averageAsi}</p>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(320px,1fr)]">
        <div className="bg-white rounded shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-200">
                <tr>
                  <th className="p-3 text-left">Spiller</th>
                  <th className="p-3 text-left">Rolle</th>
                  <th className="p-3 text-left">Alder</th>
                  <th className="p-3 text-left">ASI</th>
                  <th className="p-3 text-left">Kampprioritet</th>
                  <th className="p-3 text-left">Værdi</th>
                </tr>
              </thead>
              <tbody>
                {playerCategories.map(category => (
                  <React.Fragment key={category.position}>
                    <tr className="border-t bg-gray-100">
                      <th colSpan={6} scope="rowgroup" className="p-3 text-left">{category.label}</th>
                    </tr>
                    {players.filter(player => player.position === category.position).map(player => (
                  <tr
                    key={player.id}
                    className={`border-t hover:bg-gray-50 ${selectedPlayer?.id === player.id ? 'bg-blue-50' : ''}`}
                  >
                    <td className="p-3 font-semibold">
                      <button
                        type="button"
                        onClick={() => setSelectedPlayerId(player.id)}
                        className="w-full text-left text-blue-700 hover:text-blue-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 rounded"
                      >
                        {player.name}
                      </button>
                    </td>
                    <td className="p-3">{ROLE_LABELS[player.primaryRole]}</td>
                    <td className="p-3">{player.age}</td>
                    <td className="p-3 font-bold text-blue-600">
                      {player.asi}
                      {player.development && player.asi !== player.development.seasonStartAsi && (
                        <span className={`ml-1 text-xs ${player.asi > player.development.seasonStartAsi ? 'text-green-700' : 'text-red-700'}`}
                          title="ASI-ændring i denne sæson">
                          {player.asi > player.development.seasonStartAsi ? '+' : ''}{player.asi - player.development.seasonStartAsi}
                        </span>
                      )}
                    </td>
                    <td className="p-3">
                      <select
                        aria-label={`Kampprioritet for ${player.name}`}
                        value={player.matchPriority ?? ''}
                        onChange={event => {
                          const value = event.target.value;
                          updatePlayer(player.id, {
                            matchPriority: value === '' ? undefined : Number(value) as 1 | 2 | 3,
                          });
                        }}
                        className="rounded border border-gray-300 bg-white px-2 py-1 text-sm"
                      >
                        <option value="">Ingen</option>
                        <option value="1">1 - Høj</option>
                        <option value="2">2 - Mellem</option>
                        <option value="3">3 - Lav</option>
                      </select>
                    </td>
                    <td className="p-3">{player.value.toLocaleString('da-DK')}</td>
                  </tr>
                    ))}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t bg-gray-50 px-4 py-3 text-sm text-gray-600">
            Tryk på en spiller for at se ASI, styrker, svagheder og alle specifikke evner.
          </div>
        </div>

        {selectedPlayer && (
          <div ref={playerDetailsRef}>
            <PlayerDetailsPanel
              player={selectedPlayer}
              title="Spillerside"
              onClose={() => setSelectedPlayerId(null)}
            />
          </div>
        )}
      </div>
    </div>
  );
};

export default TeamView;
