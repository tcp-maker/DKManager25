import React, { useState } from 'react';
import ConfirmAction from './ConfirmAction';
import { useGame } from '../context/GameContext';
import { formatCurrency, STADIUM_CAPACITY_STEPS, TICKET_PRICE, type StadiumChangeDirection } from '../lib/economy';
import { getStadiumChangePreview, getWeekForecast } from '../lib/economyPreview';

const StadiumView: React.FC = () => {
  const { gameState, changeStadium } = useGame();
  const [direction, setDirection] = useState<StadiumChangeDirection>('expand');
  const [seats, setSeats] = useState<number>(500);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const preview = getStadiumChangePreview(gameState, direction, seats);
  const before = preview?.before ?? getWeekForecast(gameState);
  const change = preview?.change;
  const cash = preview?.cash ?? gameState.budget;
  const netChange = preview?.netChange ?? 0;
  const weeklyRevenue = before.ticketRevenue;
  const capacityUsage = gameState.stadiumCapacity > 0
    ? Math.max(0, Math.min(100, gameState.fanCount / gameState.stadiumCapacity * 100)) : 0;

  // Stadium name based on team
  const stadiumName = gameState.selectedClub ? `${gameState.selectedClub.name} Stadion` : 'Dit Stadion';

  const handleChange = (): string | null => {
    const error = changeStadium(direction, seats);
    if (!error) setStatusMessage(`Stadionet blev ${direction === 'expand' ? 'udvidet' : 'reduceret'} med ${seats.toLocaleString('da-DK')} pladser.`);
    return error;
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
            <p className="text-xs text-gray-500 mt-1">{before.isHome?'Ligahjemmekamp':'Ligaudekamp: intet billetsalg'}</p>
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

      <div className="bg-white border border-gray-200 rounded-lg p-6 mb-6">
        <h2 className="text-2xl font-bold mb-4">Stadionombygning</h2>
        <div className="flex flex-wrap gap-3 mb-4">
          <label className="text-sm">Handling
            <select className="block border rounded p-2" value={direction} onChange={event => setDirection(event.target.value as StadiumChangeDirection)}>
              <option value="expand">Udbyg</option><option value="reduce">Reducér</option>
            </select>
          </label>
          <label className="text-sm">Pladser
            <select className="block border rounded p-2" value={seats} onChange={event => setSeats(Number(event.target.value))}>
              {STADIUM_CAPACITY_STEPS.map(step => <option key={step} value={step}>{step.toLocaleString('da-DK')}</option>)}
            </select>
          </label>
        </div>
        {change ? <div className="text-sm space-y-2 mb-4">
          <p>Ny kapacitet: <strong>{change.nextCapacity.toLocaleString('da-DK')} pladser</strong></p>
          <p>Ombygningspris: <strong>{formatCurrency(change.cost)}</strong></p>
          <p>Kasse efter ombygning: <strong>{formatCurrency(cash)}</strong></p>
          <p>Forventet ændring i gennemsnitlig ugentlig pengestrøm: <strong>{formatCurrency(netChange, true)}</strong></p>
          <p>Ændring i billetsalg pr. hjemmebanekamp ved fuld udnyttelse: {formatCurrency((direction === 'expand' ? 1 : -1) * seats * TICKET_PRICE, true)}</p>
          <p>Simpel tilbagebetalingstid: <strong>{preview?.paybackWeeks == null ? 'Ingen tilbagebetalingstid ved nuværende efterspørgsel' : preview.paybackWeeks + ' uger'}</strong></p>
          <p>Forventet kasse efter afregning: <strong>{formatCurrency(preview?.after.cashAfterSettlement ?? cash)}</strong></p>
          <p className="text-xs text-slate-600">Prognosen anvender en ligasæson med 11 hjemme- og 11 udekampe og afhænger af tilskuertal, sponsorer og drift. Ved reduktion nedskrives stadionets bogførte værdi uden kontant refusion.</p>
        </div> : <p className="text-red-700 mb-4">Reduktionen vil bringe stadion under minimum på 500 pladser.</p>}
        <ConfirmAction
          label={change ? `${direction === 'expand' ? 'Udbyg' : 'Reducér'} stadion (${formatCurrency(change.cost)})` : 'Ugyldig ombygning'}
          confirmLabel="Bekræft ombygning"
          confirmMessage={`Bekræft ${direction === 'expand' ? 'udbygning' : 'reduktion'} med ${seats} pladser for ${formatCurrency(change?.cost ?? 0)}?`}
          onConfirm={handleChange}
          disabled={!change || gameState.budget < (change?.cost ?? 0)}
          disabledMessage={!change ? 'Minimumskapaciteten er 500 pladser.' : `Klubben har ikke råd til ombygningen. Du mangler ${formatCurrency(Math.max(0,change.cost-gameState.budget))}.`}
          buttonClassName="bg-blue-600 hover:bg-blue-700 text-white"
          confirmButtonClassName="bg-blue-700 hover:bg-blue-800 text-white"
        />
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
