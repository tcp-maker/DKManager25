import React, { useState } from 'react';
import ConfirmAction from './ConfirmAction';
import { useGame } from '../context/GameContext';
import {
  getFacilityUpgradeCost,
  getMedicalMatchBonus,
  getTrainingMatchBonus,
  MAX_FACILITY_LEVEL,
  MEDICAL_FACILITY_COSTS,
  TRAINING_FACILITY_COSTS,
} from '../lib/facilities';

const StadiumView: React.FC = () => {
  const { gameState, upgradeStadium, upgradeTrainingFacility, upgradeMedicalFacility } = useGame();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const weeklyRevenue = Math.min(gameState.fanCount, gameState.stadiumCapacity) * 150;
  const capacityUsage = gameState.stadiumCapacity > 0
    ? Math.max(0, Math.min(100, gameState.fanCount / gameState.stadiumCapacity * 100))
    : 0;
  const upgrades = Math.max(0, (gameState.stadiumCapacity - 3000) / 2500);

  // Stadium name based on team
  const stadiumName = gameState.selectedClub ? `${gameState.selectedClub.name} Stadion` : 'Dit Stadion';

  const handleUpgrade = (): string | null => {
    if (gameState.budget < 500000) {
      return `Du mangler ${(500000 - gameState.budget).toLocaleString('da-DK')} kr for at udvide stadion.`;
    }

    upgradeStadium();
    setStatusMessage('Stadionet blev udvidet med 2.500 pladser.');
    return null;
  };

  const trainingCost = getFacilityUpgradeCost(gameState.trainingFacilityLevel, TRAINING_FACILITY_COSTS);
  const medicalCost = getFacilityUpgradeCost(gameState.medicalFacilityLevel, MEDICAL_FACILITY_COSTS);

  const handleTrainingUpgrade = (): string | null => {
    const error = upgradeTrainingFacility();
    if (error) return error;
    setStatusMessage(`Træningsanlægget blev opgraderet til niveau ${Math.min(MAX_FACILITY_LEVEL, gameState.trainingFacilityLevel + 1)}.`);
    return null;
  };

  const handleMedicalUpgrade = (): string | null => {
    const error = upgradeMedicalFacility();
    if (error) return error;
    setStatusMessage(`Det medicinske anlæg blev opgraderet til niveau ${Math.min(MAX_FACILITY_LEVEL, gameState.medicalFacilityLevel + 1)}.`);
    return null;
  };

  return (
    <div className="p-4 max-w-3xl mx-auto">
      <h1 className="text-3xl font-bold mb-6">Stadion Management</h1>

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
            <p className="text-sm text-gray-600">Ugentlig Billetindtægt</p>
            <p className="text-2xl font-bold text-green-600">{weeklyRevenue.toLocaleString('da-DK')} kr</p>
            <p className="text-xs text-gray-500 mt-1">fra billetsalg</p>
          </div>
          <div>
            <p className="text-sm text-gray-600">Fan Mood</p>
            <p className="text-2xl font-bold text-purple-600">{gameState.fanMood}/100</p>
            <p className="text-xs text-gray-500 mt-1">tilfredshed</p>
          </div>
        </div>

        {/* Capacity Usage Bar */}
        <div className="mt-4">
          <p className="text-sm font-semibold text-gray-700 mb-2">Kapacitet Utnyttelse</p>
          <progress aria-label="Stadionets belægning" max={100} value={capacityUsage} className="h-3 w-full accent-blue-600">
            {capacityUsage}%
          </progress>
        </div>

        {/* Fan Mood Bar */}
        <div className="mt-4">
          <p className="text-sm font-semibold text-gray-700 mb-2">Fan Mood</p>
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
        
        <div className="bg-blue-50 border-l-4 border-blue-500 p-4 mb-4 rounded">
          <p className="text-sm text-gray-700 mb-2">
            Udvid stadion for at øge indtægterne fra billetsalg. Hver udvidelse koster <span className="font-bold">500.000 kr</span> og tilføjer <span className="font-bold">2.500 pladser</span>.
          </p>
          <p className="text-xs text-gray-600">Du har gennemført {upgrades} udvidelser hidtil.</p>
        </div>

        <div className="grid grid-cols-3 gap-4 mb-4">
          <div className="text-center">
            <p className="text-sm text-gray-600">Omkostning</p>
            <p className="text-xl font-bold text-red-600">500.000 kr</p>
          </div>
          <div className="text-center">
            <p className="text-sm text-gray-600">Nye Pladser</p>
            <p className="text-xl font-bold text-green-600">+2.500</p>
          </div>
          <div className="text-center">
            <p className="text-sm text-gray-600">Ekstra Indtægt</p>
            <p className="text-xl font-bold text-blue-600">Op til +375.000 kr/uge</p>
            <p className="text-xs text-gray-500">ved fuldt fremmøde og ledig kapacitet</p>
          </div>
        </div>

        <ConfirmAction
          label={gameState.budget >= 500000 ? '🏗️ Udvid Stadion (500.000 kr)' : '❌ Ikke råd'}
          confirmLabel="Bekræft udvidelse"
          confirmMessage={`Bekræft stadionudvidelse for 500.000 kr. Du går fra ${gameState.stadiumCapacity.toLocaleString('da-DK')} til ${(gameState.stadiumCapacity + 2500).toLocaleString('da-DK')} pladser.`}
          onConfirm={handleUpgrade}
          disabled={gameState.budget < 500000}
          disabledMessage={gameState.budget < 500000 ? `Du mangler ${(500000 - gameState.budget).toLocaleString('da-DK')} kr.` : undefined}
          buttonClassName="bg-blue-600 hover:bg-blue-700 text-white"
          confirmButtonClassName="bg-blue-700 hover:bg-blue-800 text-white"
        />
      </div>

      {/* Facilities */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        {/* Training Facility */}
        <div className="bg-white border border-gray-200 rounded-lg p-6">
          <h3 className="text-xl font-bold mb-4">🏋️ Træningsanlæg</h3>
          <div className="space-y-3">
            <div>
              <p className="text-sm text-gray-600">Facilitets Standard</p>
              <div className="flex gap-1 mt-1">
                {[1, 2, 3, 4, 5].map(i => (
                  <div
                    key={i}
                    className={`w-6 h-6 rounded ${i <= gameState.trainingFacilityLevel ? 'bg-blue-500' : 'bg-gray-300'}`}
                  />
                ))}
              </div>
              <p className="mt-2 text-sm font-semibold text-blue-700">
                Niveau {gameState.trainingFacilityLevel}/{MAX_FACILITY_LEVEL} • {getTrainingMatchBonus(gameState.trainingFacilityLevel).toFixed(1)} kampbonus
              </p>
            </div>
            <p className="text-sm text-gray-700">Øger chance for sejr og stabiliserer holdets præstationer i kamp.</p>
            {trainingCost ? (
              <ConfirmAction
                label={`Opgrader anlæg (${trainingCost.toLocaleString('da-DK')} kr)`}
                confirmLabel="Bekræft opgradering"
                confirmMessage={`Opgrader træningsanlægget fra niveau ${gameState.trainingFacilityLevel} til ${gameState.trainingFacilityLevel + 1} for ${trainingCost.toLocaleString('da-DK')} kr?`}
                onConfirm={handleTrainingUpgrade}
                disabled={gameState.budget < trainingCost}
                disabledMessage={`Du mangler ${(trainingCost - gameState.budget).toLocaleString('da-DK')} kr.`}
                buttonClassName="bg-blue-600 hover:bg-blue-700 text-white"
                confirmButtonClassName="bg-blue-700 hover:bg-blue-800 text-white"
              />
            ) : (
              <button type="button" className="w-full bg-gray-300 text-gray-600 font-bold py-2 px-4 rounded cursor-not-allowed" disabled>
                Maksimum niveau nået
              </button>
            )}
          </div>
        </div>

        {/* Medical Facility */}
        <div className="bg-white border border-gray-200 rounded-lg p-6">
          <h3 className="text-xl font-bold mb-4">🏥 Medicinsk Facility</h3>
          <div className="space-y-3">
            <div>
              <p className="text-sm text-gray-600">Facilitets Standard</p>
              <div className="flex gap-1 mt-1">
                {[1, 2, 3, 4, 5].map(i => (
                  <div
                    key={i}
                    className={`w-6 h-6 rounded ${i <= gameState.medicalFacilityLevel ? 'bg-green-500' : 'bg-gray-300'}`}
                  />
                ))}
              </div>
              <p className="mt-2 text-sm font-semibold text-green-700">
                Niveau {gameState.medicalFacilityLevel}/{MAX_FACILITY_LEVEL} • {getMedicalMatchBonus(gameState.medicalFacilityLevel).toFixed(1)} stabilitetsbonus
              </p>
            </div>
            <p className="text-sm text-gray-700">Øger chance for uafgjort og begrænser sandsynligheden for en dårlig kamp.</p>
            {medicalCost ? (
              <ConfirmAction
                label={`Opgrader anlæg (${medicalCost.toLocaleString('da-DK')} kr)`}
                confirmLabel="Bekræft opgradering"
                confirmMessage={`Opgrader det medicinske anlæg fra niveau ${gameState.medicalFacilityLevel} til ${gameState.medicalFacilityLevel + 1} for ${medicalCost.toLocaleString('da-DK')} kr?`}
                onConfirm={handleMedicalUpgrade}
                disabled={gameState.budget < medicalCost}
                disabledMessage={`Du mangler ${(medicalCost - gameState.budget).toLocaleString('da-DK')} kr.`}
                buttonClassName="bg-green-600 hover:bg-green-700 text-white"
                confirmButtonClassName="bg-green-700 hover:bg-green-800 text-white"
              />
            ) : (
              <button type="button" className="w-full bg-gray-300 text-gray-600 font-bold py-2 px-4 rounded cursor-not-allowed" disabled>
                Maksimum niveau nået
              </button>
            )}
          </div>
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
            <h3 className="font-bold mb-2">Fan Mood Påvirker Performance</h3>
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
              <li>💰 Hold billetter billige</li>
              <li>🤝 Køb dygtige spillere</li>
              <li>🎉 Opgrader stadion</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StadiumView;
