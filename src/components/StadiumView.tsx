import React, { useState } from 'react';
import ConfirmAction from './ConfirmAction';
import { useGame } from '../context/GameContext';
import { formatCurrency, STADIUM_UPGRADE_COST, STADIUM_UPGRADE_SEATS, TICKET_PRICE } from '../lib/economy';
import { getStadiumUpgradePreview } from '../lib/economyPreview';

const StadiumView: React.FC = () => {
  const { gameState, upgradeStadium } = useGame();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const preview = getStadiumUpgradePreview(gameState);
  const weeklyRevenue = preview.before.ticketRevenue;
  const capacityUsage = gameState.stadiumCapacity > 0
    ? Math.max(0, Math.min(100, gameState.fanCount / gameState.stadiumCapacity * 100))
    : 0;
  const upgrades = Math.max(0, (gameState.stadiumCapacity - 3000) / STADIUM_UPGRADE_SEATS);

  // Stadium name based on team
  const stadiumName = gameState.selectedClub ? `${gameState.selectedClub.name} Stadion` : 'Dit Stadion';

  const handleUpgrade = (): string | null => {
    if (gameState.budget < STADIUM_UPGRADE_COST) {
      return `Du mangler ${(STADIUM_UPGRADE_COST - gameState.budget).toLocaleString('da-DK')} kr for at udvide stadion.`;
    }

    upgradeStadium();
    setStatusMessage(`Stadionet blev udvidet med ${STADIUM_UPGRADE_SEATS.toLocaleString('da-DK')} pladser.`);
    return null;
  };

  return (
    <div className="p-4 max-w-3xl mx-auto">
      <h1 className="text-3xl font-bold mb-6">Stadion</h1>

      {/* Stadium Overview */}
      <div className="bg-gradient-to-r from-amber-50 to-orange-50 border-l-4 border-orange-500 rounded-lg p-6 mb-6">
        <h2 className="text-2xl font-bold mb-4">{stadiumName}</h2>
        
        <div className="grid grid-cols-2 gap-4 mb-4">
          <div>
            <p className="text-sm text-gray-600">Kapacitet</p>
            <p className="text-2xl font-bold text-orange-600">{gameState.stadiumCapacity.toLocaleString('da-DK')}</p>
            <p className="text-xs text-gray-500 mt-1">pladser</p>
          </div>

          <div>
            <p className="text-sm text-gray-600">Nuværende Fans</p>
            <p className="text-2xl font-bold text-blue-600">{gameState.fanCount.toLocaleString('da-DK')}</p>
            <p className="text-xs text-gray-500 mt-1">{capacityUsage.toFixed(1)}% kapacitet</p>
          </div>
          <div>
            <p className="text-sm text-gray-600">Billetindtægt · denne uge</p>
            <p className="text-2xl font-bold text-green-600">{weeklyRevenue.toLocaleString('da-DK')} kr</p>
            <p className="text-xs text-gray-500 mt-1">{preview.before.isHome?'Ligahjemmekamp':'Ligaudekamp: intet billetsalg'}</p>
          </div>
          <div>
            <p className="text-sm text-gray-600">Fanhumør</p>
            <p className="text-2xl font-bold text-purple-600">{gameState.fanMood}/100</p>
            <p className="text-xs text-gray-500 mt-1">tilfredshed</p>
          </div>
        </div>

        {/* Capacity Usage Bar */}
        <div className="mt-4">
          <p className="text-sm font-semibold text-gray-700 mb-2">Estimeret belægning</p>
          <progress aria-label="Stadionets belægning" max={100} value={capacityUsage} className="h-3 w-full accent-blue-600">
            {capacityUsage}%
          </progress>
        </div>

        {/* Fanhumør Bar */}
        <div className="mt-4">
          <p className="text-sm font-semibold text-gray-700 mb-2">Fanhumør</p>
          <progress aria-label="Fanhumør" max={100} value={gameState.fanMood} className="h-3 w-full accent-purple-600">
            {gameState.fanMood}%
          </progress>
        </div>
      </div>

      {statusMessage && (
        <div role="status" className="mb-6 rounded border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {statusMessage}
        </div>
      )}

      {/* Stadium Upgrades */}
      <div className="bg-white border border-gray-200 rounded-lg p-6 mb-6">
        <h2 className="text-2xl font-bold mb-4">Stadion Udvidelse</h2>
        
        <p className="mb-4 text-sm text-gray-700">Hver udvidelse koster {formatCurrency(STADIUM_UPGRADE_COST)} og giver {STADIUM_UPGRADE_SEATS.toLocaleString('da-DK')} ekstra pladser. Du har gennemført {upgrades} udvidelser.</p>
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <h3 className="font-bold">Økonomi ved udvidelse</h3>
          <p className="mt-1 text-sm text-slate-600">Gennemsnit over 11 hjemme- og 11 udekampe med nuværende fans, humør, trup og gæld. Kasseprognosen gælder denne uge. Ikke en garanti for fremtidig indtjening.</p>
          <dl className="mt-3 divide-y divide-slate-200 text-sm">
            {[
              ['Ny kapacitet', preview.capacity.toLocaleString('da-DK') + ' pladser'],
              ['Kasse efter køb', formatCurrency(preview.cash)],
              ['Gns. ekstra billetsalg pr. uge', formatCurrency(preview.ticketChange, true)],
              ['Ændring i sponsorindtægt pr. uge', formatCurrency(preview.sponsorChange, true)],
              ['Ekstra drift pr. uge', formatCurrency(preview.operationsChange, true)],
              ['Ændring i renter pr. uge', formatCurrency(preview.interestChange, true)],
              ['Ændring i gns. ugentlig pengestrøm', formatCurrency(preview.netChange, true)],
              ['Forventet kasse efter afregning', formatCurrency(preview.after.cashAfterSettlement)],
            ].map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-2 py-2"><dt>{label}</dt><dd className="font-semibold">{value}</dd></div>)}
          </dl>
          <p className={`mt-2 text-sm font-semibold ${preview.paybackWeeks === null ? 'text-amber-800' : 'text-green-700'}`}>
            {preview.paybackWeeks === null ? 'Ingen tilbagebetalingstid ved den nuværende efterspørgsel og økonomi.'
              : `Simpel tilbagebetalingstid: ca. ${preview.paybackWeeks} uger, hvis pengestrømmen forbliver uændret.`}
          </p>
          <p className="mt-2 text-xs text-slate-600">Maksimalt ekstra billetsalg: {formatCurrency(STADIUM_UPGRADE_SEATS * TICKET_PRICE)} pr. ligahjemmekamp ved fuld udnyttelse af de nye pladser.</p>
          {preview.after.cashAfterSettlement < 0 && <p className="mt-2 text-sm font-semibold text-red-800">Prognose: Kassen risikerer at blive negativ efter afregning.</p>}
        </div>
        <div className="mt-4">
        <ConfirmAction
          label={gameState.budget >= STADIUM_UPGRADE_COST ? `Udvid stadion (${formatCurrency(STADIUM_UPGRADE_COST)})` : 'Ikke råd'}
          confirmLabel="Bekræft udvidelse"
          confirmMessage={`Udvid stadion for ${formatCurrency(STADIUM_UPGRADE_COST)} til ${preview.capacity.toLocaleString('da-DK')} pladser? Kasse efter køb: ${formatCurrency(preview.cash)}. Estimeret ændring i ugentlig pengestrøm: ${formatCurrency(preview.netChange, true)}.`}
          onConfirm={handleUpgrade}
          disabled={gameState.budget < STADIUM_UPGRADE_COST}
          disabledMessage={gameState.budget < STADIUM_UPGRADE_COST ? `Du mangler ${(STADIUM_UPGRADE_COST - gameState.budget).toLocaleString('da-DK')} kr.` : undefined}
          buttonClassName="bg-blue-600 hover:bg-blue-700 text-white"
          confirmButtonClassName="bg-blue-700 hover:bg-blue-800 text-white"
        />
        </div>
      </div>

      {/* Fan Engagement */}
      <div className="bg-gradient-to-r from-purple-50 to-pink-50 border-l-4 border-purple-500 rounded-lg p-6">
        <h2 className="text-2xl font-bold mb-4">👥 Fan Engagement</h2>

        <div className="space-y-4">
          <div className="bg-white rounded-lg p-4">
            <h3 className="font-bold mb-2">Sejre Påvirker Fans</h3>
            <ul className="text-sm text-gray-700 space-y-1">
              <li>✓ <span className="font-semibold">Sejr:</span> +50 fans, +mood</li>
              <li>⚖️ <span className="font-semibold">Uafgjort:</span> +10 fans</li>
              <li>✗ <span className="font-semibold">Nederlag:</span> -20 fans, -mood</li>
            </ul>
          </div>

          <div className="bg-white rounded-lg p-4">
            <h3 className="font-bold mb-2">Fanhumør Påvirker Performance</h3>
            <ul className="text-sm text-gray-700 space-y-1">
              <li>📈 <span className="font-semibold">Højt humør (75+):</span> Styrker sponsorindtægten</li>
              <li>📊 <span className="font-semibold">Neutralt humør (50-75):</span> Stabil sponsorindtægt</li>
              <li>📉 <span className="font-semibold">Lavt humør (&lt;50):</span> Reducerer sponsorindtægten</li>
            </ul>
          </div>

          <div className="bg-white rounded-lg p-4">
            <h3 className="font-bold mb-2">Tips til Fan Retention</h3>
            <ul className="text-sm text-gray-700 space-y-1">
              <li>🏆 Vind kampe regelmæssigt</li>
              <li>💰 Behold penge til drift og afdrag</li>
              <li>🤝 Køb dygtige spillere</li>
              <li>🎉 Udvid, når tilskuere og økonomi taler for det</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StadiumView;
