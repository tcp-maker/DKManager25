import React, { useState } from 'react';
import { useGame } from '../context/GameContext';
import { getAccountingEntries } from '../lib/economyHistory';
import { getWeekForecast } from '../lib/economyPreview';
import { getTrainingDevelopmentFactor } from '../lib/developmentRules';
import { calculateClubSolvency, calculateAttendanceEstimate, calculateSquadValue, formatCurrency, TICKET_PRICE } from '../lib/economy';
import {
  getFacilityUpgradeCost,
  getMedicalMatchBonus,
  getTrainingMatchBonus,
  MAX_FACILITY_LEVEL,
  MEDICAL_FACILITY_COSTS,
  TRAINING_FACILITY_COSTS,
} from '../lib/facilities';
import type { BoardStatusLevel } from '../types/economy';
import ConfirmAction from './ConfirmAction';
import TeamBadge from './TeamBadge';
import CoachPanel from './CoachPanel';
import { getSeasonFixtures } from '../data/leagues';
import { getCareerSummary } from '../lib/career';
import AcademyPanel from './AcademyPanel';

const boardToneClasses: Record<BoardStatusLevel, string> = {
  Stabil: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  Presset: 'border-amber-200 bg-amber-50 text-amber-900',
  Kritisk: 'border-orange-200 bg-orange-50 text-orange-900',
  Krise: 'border-red-200 bg-red-50 text-red-900',
};

const ClubView: React.FC = () => {
  const { gameState, upgradeTrainingFacility, upgradeMedicalFacility } = useGame();
  const [facilityStatusMessage, setFacilityStatusMessage] = useState<string | null>(null);
  const selectedClub = gameState.selectedClub;
  const squadValue = calculateSquadValue(gameState.squad.players);
  const solvency = calculateClubSolvency(gameState.budget, squadValue, gameState.economy.stadiumBookValue, gameState.economy.debt);
  const attendance = calculateAttendanceEstimate(
    getAccountingEntries(gameState.economy,gameState.season), gameState.season, gameState.fanCount, gameState.stadiumCapacity,
    new Set(getSeasonFixtures(selectedClub,gameState.leagueMembership).filter(fixture=>fixture.isHome).map(fixture=>fixture.week)),
  );
  const formatAttendance = (value: number) => value.toLocaleString('da-DK', { maximumFractionDigits: 0 });
  const occupancyLabel = attendance.average === null ? 'Aktuel estimeret belægning' : 'Estimeret gennemsnitlig belægning';
  const trainingCost = getFacilityUpgradeCost(gameState.trainingFacilityLevel, TRAINING_FACILITY_COSTS);
  const medicalCost = getFacilityUpgradeCost(gameState.medicalFacilityLevel, MEDICAL_FACILITY_COSTS);
  const facilityForecast = getWeekForecast(gameState);
  const trainingAfter = trainingCost ? getWeekForecast(gameState, { cash: gameState.budget - trainingCost, trainingFacilityLevel: gameState.trainingFacilityLevel + 1 }) : null;
  const medicalAfter = medicalCost ? getWeekForecast(gameState, { cash: gameState.budget - medicalCost, medicalFacilityLevel: gameState.medicalFacilityLevel + 1 }) : null;

  const handleTrainingUpgrade = (): string | null => {
    const error = upgradeTrainingFacility();
    if (error) return error;
    setFacilityStatusMessage(`Træningsanlægget blev opgraderet til niveau ${Math.min(MAX_FACILITY_LEVEL, gameState.trainingFacilityLevel + 1)}.`);
    return null;
  };

  const handleMedicalUpgrade = (): string | null => {
    const error = upgradeMedicalFacility();
    if (error) return error;
    setFacilityStatusMessage(`Det medicinske anlæg blev opgraderet til niveau ${Math.min(MAX_FACILITY_LEVEL, gameState.medicalFacilityLevel + 1)}.`);
    return null;
  };

  return (
    <div className="p-4 max-w-6xl mx-auto">
      <div className="mb-6 flex items-center gap-3">
        {selectedClub && <TeamBadge team={selectedClub} size="lg" />}
        <div>
          <h1 className="text-3xl font-bold">Klub</h1>
          <p className="text-sm text-gray-600">
            {selectedClub?.name} • {selectedClub?.league} • Sæson {gameState.season} • Uge {gameState.week}
          </p>
          <p className="mt-2 text-sm font-semibold text-amber-800">Pokaltitler · Klub: {getCareerSummary(gameState).cupTitles} · Manager: {getCareerSummary(gameState).cupTitles}</p>
          <p className="mt-2 text-sm text-gray-600">Fans: {formatAttendance(gameState.fanCount)}</p>
        </div>
      </div>

      <section className={`mb-6 rounded-lg border p-6 ${boardToneClasses[gameState.economy.boardStatus.level]}`}>
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-2xl font-bold">Bestyrelse: {gameState.economy.boardStatus.level}</h2>
          <span className="rounded-full bg-white/70 px-3 py-1 text-xs font-semibold">
            Stadionværdi: {formatCurrency(gameState.economy.stadiumBookValue)}
          </span>
          <span className="rounded-full bg-white/70 px-3 py-1 text-xs font-semibold">
            Trupværdi: {formatCurrency(squadValue)}
          </span>
        </div>
        <p className="mt-3 text-sm">{gameState.economy.boardStatus.summary}</p>
        {(gameState.economy.consecutiveCrisisWeeks > 0 || gameState.economy.boardStatus.level === 'Krise') &&
          <p className="mt-2 text-sm font-semibold">{gameState.economy.consecutiveCrisisWeeks} afsluttede uger i træk i Krise.</p>}

        <p className="mt-2 text-sm">Egenkapital: {formatCurrency(solvency.equity)} · Klubværdi: {formatCurrency(solvency.clubValue)} · Konkursgrænse: {formatCurrency(solvency.bankruptcyThreshold)} (egenkapital på 0 kr. eller derunder).</p>
        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <div>
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide">Advarsler</h3>
            {gameState.economy.boardStatus.warnings.length > 0 ? (
              <ul className="space-y-2 text-sm">
                {gameState.economy.boardStatus.warnings.map(warning => (
                  <li key={warning}>• {warning}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm">Ingen akutte advarsler.</p>
            )}
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide">Anbefalinger</h3>
            <ul className="space-y-2 text-sm">
              {gameState.economy.boardStatus.recommendations.map(recommendation => (
                <li key={recommendation}>• {recommendation}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide">Begrænsninger</h3>
            {gameState.economy.boardStatus.restrictions.length > 0 ? (
              <ul className="space-y-2 text-sm">
                {gameState.economy.boardStatus.restrictions.map(restriction => (
                  <li key={restriction}>• {restriction}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm">Ingen ekstra begrænsninger.</p>
            )}
          </div>
        </div>
      </section>

      <CoachPanel />
      <AcademyPanel />

      <section aria-labelledby="club-facilities-title" className="mb-6 rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
        <h2 id="club-facilities-title" className="mb-4 text-2xl font-bold">Klubfaciliteter</h2>
        {facilityStatusMessage && (
          <div role="status" className="mb-4 rounded border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
            {facilityStatusMessage}
          </div>
        )}
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-lg border border-gray-200 p-6">
            <h3 className="mb-4 text-xl font-bold">🏋️ Træningsanlæg</h3>
            <p className="text-sm text-gray-600">Facilitetsstandard</p>
            <div className="mt-1 flex gap-1">
              {[1, 2, 3, 4, 5].map(level => (
                <div
                  key={level}
                  className={`h-6 w-6 rounded ${level <= gameState.trainingFacilityLevel ? 'bg-blue-500' : 'bg-gray-300'}`}
                />
              ))}
            </div>
            <p className="mt-2 text-sm font-semibold text-blue-700">
              Niveau {gameState.trainingFacilityLevel}/{MAX_FACILITY_LEVEL} • {getTrainingMatchBonus(gameState.trainingFacilityLevel).toFixed(1)} kampbonus
            </p>
            <p className="my-3 text-sm text-gray-700">Øger chance for sejr og stabiliserer holdets præstationer i kamp.</p>
            <p className="mb-3 text-sm font-semibold text-blue-700">Positiv spillerudvikling: +{Math.round((getTrainingDevelopmentFactor(gameState.trainingFacilityLevel) - 1) * 100)} %</p>
            <p className="mb-3 text-sm text-gray-700">Vedligeholdelse pr. uge: <strong>{formatCurrency(facilityForecast.trainingMaintenance)}</strong></p>
            {trainingCost && trainingAfter && (
              <div className="mb-3 rounded bg-slate-50 p-3 text-sm">
                <p>Ny vedligeholdelse pr. uge: <strong>{formatCurrency(trainingAfter.trainingMaintenance)}</strong> ({formatCurrency(trainingAfter.trainingMaintenance - facilityForecast.trainingMaintenance, true)})</p>
                <p>Kasse efter investering: <strong>{formatCurrency(gameState.budget - trainingCost)}</strong></p>
                <p>Forventet kasse efter næste afregning: <strong>{formatCurrency(trainingAfter.cashAfterSettlement)}</strong></p>
                <p className="mt-1 text-xs text-slate-600">Sportslig bonus indregnes ikke som garanteret indtægt.</p>
                {trainingAfter.cashAfterSettlement < 0 && <p className="mt-1 font-semibold text-red-800">Risiko for negativ kasse.</p>}
              </div>
            )}
            {trainingCost && trainingAfter ? (
              <ConfirmAction
                label={`Opgrader træningsanlæg (${trainingCost.toLocaleString('da-DK')} kr)`}
                confirmLabel="Bekræft opgradering"
                confirmMessage={`Opgrader træningsanlægget fra niveau ${gameState.trainingFacilityLevel} til ${gameState.trainingFacilityLevel + 1} for ${trainingCost.toLocaleString('da-DK')} kr? Ny ugentlig vedligeholdelse: ${formatCurrency(trainingAfter.trainingMaintenance)}.`}
                onConfirm={handleTrainingUpgrade}
                disabled={gameState.budget < trainingCost}
                disabledMessage={`Du mangler ${(trainingCost - gameState.budget).toLocaleString('da-DK')} kr.`}
                buttonClassName="bg-blue-600 hover:bg-blue-700 text-white"
                confirmButtonClassName="bg-blue-700 hover:bg-blue-800 text-white"
              />
            ) : (
              <button type="button" className="w-full cursor-not-allowed rounded bg-gray-300 px-4 py-3 font-bold text-gray-600" disabled>
                Maksimum niveau nået
              </button>
            )}
          </div>

          <div className="rounded-lg border border-gray-200 p-6">
            <h3 className="mb-4 text-xl font-bold">🏥 Medicinsk anlæg</h3>
            <p className="text-sm text-gray-600">Facilitetsstandard</p>
            <div className="mt-1 flex gap-1">
              {[1, 2, 3, 4, 5].map(level => (
                <div
                  key={level}
                  className={`h-6 w-6 rounded ${level <= gameState.medicalFacilityLevel ? 'bg-green-500' : 'bg-gray-300'}`}
                />
              ))}
            </div>
            <p className="mt-2 text-sm font-semibold text-green-700">
              Niveau {gameState.medicalFacilityLevel}/{MAX_FACILITY_LEVEL} • {getMedicalMatchBonus(gameState.medicalFacilityLevel).toFixed(1)} stabilitetsbonus
            </p>
            <p className="my-3 text-sm text-gray-700">Øger chance for uafgjort og begrænser sandsynligheden for en dårlig kamp.</p>
            <p className="mb-3 text-sm text-gray-700">Vedligeholdelse pr. uge: <strong>{formatCurrency(facilityForecast.medicalMaintenance)}</strong></p>
            {medicalCost && medicalAfter && (
              <div className="mb-3 rounded bg-slate-50 p-3 text-sm">
                <p>Ny vedligeholdelse pr. uge: <strong>{formatCurrency(medicalAfter.medicalMaintenance)}</strong> ({formatCurrency(medicalAfter.medicalMaintenance - facilityForecast.medicalMaintenance, true)})</p>
                <p>Kasse efter investering: <strong>{formatCurrency(gameState.budget - medicalCost)}</strong></p>
                <p>Forventet kasse efter næste afregning: <strong>{formatCurrency(medicalAfter.cashAfterSettlement)}</strong></p>
                <p className="mt-1 text-xs text-slate-600">Sportslig bonus indregnes ikke som garanteret indtægt.</p>
                {medicalAfter.cashAfterSettlement < 0 && <p className="mt-1 font-semibold text-red-800">Risiko for negativ kasse.</p>}
              </div>
            )}
            {medicalCost && medicalAfter ? (
              <ConfirmAction
                label={`Opgrader medicinsk anlæg (${medicalCost.toLocaleString('da-DK')} kr)`}
                confirmLabel="Bekræft opgradering"
                confirmMessage={`Opgrader det medicinske anlæg fra niveau ${gameState.medicalFacilityLevel} til ${gameState.medicalFacilityLevel + 1} for ${medicalCost.toLocaleString('da-DK')} kr? Ny ugentlig vedligeholdelse: ${formatCurrency(medicalAfter.medicalMaintenance)}.`}
                onConfirm={handleMedicalUpgrade}
                disabled={gameState.budget < medicalCost}
                disabledMessage={`Du mangler ${(medicalCost - gameState.budget).toLocaleString('da-DK')} kr.`}
                buttonClassName="bg-green-600 hover:bg-green-700 text-white"
                confirmButtonClassName="bg-green-700 hover:bg-green-800 text-white"
              />
            ) : (
              <button type="button" className="w-full cursor-not-allowed rounded bg-gray-300 px-4 py-3 font-bold text-gray-600" disabled>
                Maksimum niveau nået
              </button>
            )}
          </div>
        </div>
      </section>

      <section aria-labelledby="stadium-activity-title" className="mb-6 rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
        <h2 id="stadium-activity-title" className="text-2xl font-bold">Stadionaktivitet</h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div><dt className="text-sm text-gray-600">Stadionkapacitet</dt><dd className="text-xl font-bold">{formatAttendance(attendance.capacity)}</dd></div>
          <div>
            <dt className="text-sm text-gray-600">Estimeret gennemsnitligt tilskuertal</dt>
            <dd className="text-xl font-bold">{attendance.average === null ? 'Endnu ingen tilskuerhistorik' : formatAttendance(attendance.average)}</dd>
          </div>
          <div><dt className="text-sm text-gray-600">Aktuelt tilskuerestimat</dt><dd className="text-xl font-bold">{formatAttendance(attendance.current)}</dd></div>
          <div><dt className="text-sm text-gray-600">Fanhumør</dt><dd className="text-xl font-bold">{gameState.fanMood}/100</dd></div>
        </dl>
        <p className="mt-4 text-sm text-gray-600">
          {attendance.average === null
            ? `Ingen billetindtægter fra ligahjemmekampe bogført i sæson ${gameState.season}. Aktuelt estimat er min(fans, kapacitet).`
            : `Sæson ${gameState.season}, uge ${attendance.firstWeek}–${attendance.lastWeek}: ${attendance.periodCount} bevarede bogførte ligahjemmekampe. Billetsalg / ${TICKET_PRICE} kr pr. billet / ${attendance.periodCount} hjemmekampe = gennemsnit.`
          }
        </p>
        <p className="mt-2 text-xs text-gray-500">Tilskuertallet estimeres ud fra bogførte ligahjemmekampe; eventuelle historiske billetindtægter fra udekampe tæller ikke med. Ældre beløb er bevaret i ugearkivet.{gameState.season<=gameState.economy.historyIncompleteThroughSeason&&' Historikken fra før opdateringen kan være ufuldstændig.'} Belægning sammenholdes med nuværende kapacitet.</p>
        <label htmlFor="stadium-occupancy" className="mt-4 block text-sm font-semibold">
          {occupancyLabel}: {attendance.occupancy.toLocaleString('da-DK', { maximumFractionDigits: 1 })}% (0–100%)
        </label>
        <progress id="stadium-occupancy" max={100} value={attendance.occupancy} className="mt-2 h-4 w-full accent-blue-600">
          {attendance.occupancy}%
        </progress>
      </section>
    </div>
  );
};

export default ClubView;
