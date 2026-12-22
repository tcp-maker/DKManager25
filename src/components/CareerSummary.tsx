import React from 'react';
import type { GameState } from '../context/GameContext';
import { getCareerSummary, MAX_CAREER_SEASONS } from '../lib/career';
import { calculateClubSolvency, calculateSquadValue, formatCurrency } from '../lib/economy';
import ConfirmAction from './ConfirmAction';
import TeamBadge from './TeamBadge';
import SeasonAccountsTable from './SeasonAccountsTable';
import ManagerArchiveView from './ManagerArchiveView';

interface CareerSummaryProps {
  state: GameState;
  onRestart: () => string | null;
  onReset: () => string | null;
}

const CareerSummary: React.FC<CareerSummaryProps> = ({ state, onRestart, onReset }) => {
  const club = state.selectedClub;
  if (!club) return null;
  const summary = getCareerSummary(state);
  const squadValue = calculateSquadValue(state.squad.players);
  const solvency = calculateClubSolvency(state.budget, squadValue, state.economy.stadiumBookValue, state.economy.debt);
  const finalSeason = state.seasonHistory.find(entry => entry.season === state.season && entry.teamId === club.id);
  const metrics = [
    ['Afsluttede sæsoner', summary.completedSeasons],
    ['Registrerede ligakampe', summary.matches],
    ['Sejre / uafgjorte / nederlag', `${summary.wins} / ${summary.draws} / ${summary.losses}`],
    ['Sejrsprocent', summary.matches ? `${Math.round(100 * summary.wins / summary.matches)} %` : '–'],
    ['Danske mesterskaber', summary.championships],
    ['Pokaltitler', summary.cupTitles],
    ['Optjente oprykninger', summary.promotions],
    ['Kassebeholdning', formatCurrency(state.budget)],
    ['Trupværdi', formatCurrency(squadValue)],
    ['Klubværdi', formatCurrency(solvency.clubValue)],
    ['Egenkapital', formatCurrency(solvency.equity)],
  ];
  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <section aria-labelledby="career-title" className="rounded-2xl border border-blue-100 bg-white p-6 shadow-lg sm:p-8">
        <p className="text-sm font-semibold text-blue-700">Ansættelsen er afsluttet</p>
        <h1 id="career-title" className="mt-2 text-3xl font-bold text-gray-900">Din managerkarriere</h1>
        <p className="mt-3 text-gray-700">
          {state.season > MAX_CAREER_SEASONS
            ? `Dit tidligere gemte spil er allerede efter ansættelsesgrænsen på ${MAX_CAREER_SEASONS} sæsoner. Din historik er bevaret, men karrieren kan ikke fortsætte.`
            : `Din ansættelse på ${MAX_CAREER_SEASONS} sæsoner er udløbet efter sidste rundes økonomiske afregning.`}
        </p>
        <div className="mt-5 flex items-center gap-4 rounded-xl bg-blue-50 p-4">
          <TeamBadge team={club} size="lg" />
          <div>
            <p className="font-bold text-gray-900">{club.name}</p>
            <p className="text-sm text-gray-700">{club.league}{finalSeason?.finalPosition ? ` · ${finalSeason.finalPosition}. plads i sidste sæson` : ''}</p>
          </div>
        </div>
        <dl className="mt-6 grid grid-cols-2 gap-3">
          {metrics.map(([label, value]) => (
            <div key={label} className="rounded-lg border border-gray-200 p-3">
              <dt className="text-xs font-medium text-gray-600">{label}</dt>
              <dd className="mt-1 break-words text-base font-bold text-gray-900 sm:text-xl">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-gray-600">Sportslige resultater er baseret på den gemte kamp- og sæsonhistorik.</p>
        <SeasonAccountsTable state={state}/>
        <ManagerArchiveView entries={state.managerArchive} />
        <div className="mt-6 space-y-3">
          <ConfirmAction label="Ny karriere i samme klub" confirmLabel="Bekræft ny karriere" confirmMessage="Din afsluttede karriere gemmes i managerarkivet, og du starter fra sæson 1. Fortsæt?" onConfirm={onRestart} />
          <ConfirmAction label="Vælg en anden klub" confirmLabel="Bekræft klubvalg" confirmMessage="Din afsluttede karriere gemmes i managerarkivet, og du kan vælge en ny klub. Fortsæt?" onConfirm={onReset} buttonClassName="bg-gray-700 hover:bg-gray-800 text-white" />
        </div>
      </section>
    </main>
  );
};

export default CareerSummary;
