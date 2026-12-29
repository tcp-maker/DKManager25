import React, { useMemo, useState } from 'react';
import { useGame } from '../context/GameContext';
import {
  SEASON_INTEREST_RATE,
  LOAN_EQUITY_LIMIT,
  calculateLoanOffer,
  calculatePeriodSummary,
  calculateSeasonSummary,
  formatCurrency,
} from '../lib/economy';
import { getAccountingEntries } from '../lib/economyHistory';
import { getLoanPreview, getWeekForecast } from '../lib/economyPreview';
import { getRepaymentPlan, getMinimumLoanPayment, LOAN_MINIMUM_PRINCIPAL_RATE } from '../lib/loans';
import ConfirmAction from './ConfirmAction';
import { ECONOMY_CATEGORY_LABELS, type EconomyTransaction, type EconomyTransactionCategory } from '../types/economy';
import TeamBadge from './TeamBadge';

const resultToneClasses = (value: number) =>
  value > 0 ? 'text-emerald-600' : value < 0 ? 'text-red-600' : 'text-gray-700';

const sumByCategory = (
  transactions: EconomyTransaction[],
  type: EconomyTransaction['type'],
) => transactions.reduce((acc, transaction) => {
  if (transaction.type !== type) {
    return acc;
  }

  acc[transaction.category] = (acc[transaction.category] ?? 0) + transaction.amount;
  return acc;
}, {} as Partial<Record<EconomyTransactionCategory, number>>);

const renderCategoryList = (entries: Array<[EconomyTransactionCategory, number]>, emptyLabel: string) => {
  if (entries.length === 0) {
    return <p className="text-sm text-gray-500">{emptyLabel}</p>;
  }

  return (
    <div className="space-y-3">
      {entries.map(([category, amount]) => (
        <div key={category} className="flex items-center justify-between rounded-lg bg-gray-50 px-4 py-3">
          <span className="text-sm font-medium text-gray-700">{ECONOMY_CATEGORY_LABELS[category]}</span>
          <span className="text-sm font-semibold text-gray-900">{formatCurrency(amount)}</span>
        </div>
      ))}
    </div>
  );
};

const Metric = ({ label, value, signed = false, neutral = false }: { label: string; value: number; signed?: boolean; neutral?: boolean }) => (
  <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
    <p className="text-sm text-slate-600">{label}</p>
    <p className={`mt-1 break-words text-xl font-bold tabular-nums ${neutral ? 'text-slate-900' : resultToneClasses(value)}`}>{formatCurrency(value, signed)}</p>
  </div>
);

const SummaryAmounts = ({ summary }: { summary: { income: number; expenses: number; net: number } }) => (
  <dl className="mt-3 space-y-2 text-sm">
    <div className="flex justify-between gap-2"><dt>Indtægter</dt><dd className="font-semibold">{formatCurrency(summary.income)}</dd></div>
    <div className="flex justify-between gap-2"><dt>Udgifter</dt><dd className="font-semibold">{formatCurrency(summary.expenses)}</dd></div>
    <div className="flex justify-between gap-2 border-t pt-2 font-bold"><dt>Netto</dt><dd className={resultToneClasses(summary.net)}>{formatCurrency(summary.net, true)}</dd></div>
  </dl>
);

const EconomyView: React.FC = () => {
  const { gameState, takeLoan, setWeeklyRepayment } = useGame();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [loanInput, setLoanInput] = useState('');
  const [selectedHistorySeason,setSelectedHistorySeason] = useState<number | null>(null);
  const historySeason = selectedHistorySeason ?? gameState.season;
  const selectedClub = gameState.selectedClub;
  const forecast = getWeekForecast(gameState);
  const wageRatio = forecast.totalWageBill / Math.max(forecast.averageWeekIncome, 1);
  const currentTransactions = getAccountingEntries(gameState.economy,gameState.season,gameState.week);
  const currentSummary = calculatePeriodSummary(currentTransactions, gameState.season, gameState.week);
  const lastWeekSummary = gameState.economy.lastWeekSummary;
  const seasonSummary = useMemo(
    () => calculateSeasonSummary(getAccountingEntries(gameState.economy,gameState.season), gameState.season),
    [gameState.economy, gameState.season],
  );
  const seasonTransactions = useMemo(
    () => getAccountingEntries(gameState.economy,historySeason),
    [gameState.economy, historySeason],
  );
  const historySummary = calculateSeasonSummary(seasonTransactions,historySeason);
  const incomeByCategory = Object.entries(sumByCategory(seasonTransactions, 'income'))
    .sort(([, leftAmount], [, rightAmount]) => (rightAmount ?? 0) - (leftAmount ?? 0)) as Array<[EconomyTransactionCategory, number]>;
  const expenseByCategory = Object.entries(sumByCategory(seasonTransactions, 'expense'))
    .sort(([, leftAmount], [, rightAmount]) => (rightAmount ?? 0) - (leftAmount ?? 0)) as Array<[EconomyTransactionCategory, number]>;
  const recentTransactions = gameState.economy.transactions.filter(t=>t.season===historySeason).slice(-10).reverse();
  const loanOffer = calculateLoanOffer({
    cash: gameState.budget,
    debt: gameState.economy.debt,
    stadiumBookValue: gameState.economy.stadiumBookValue,
    squadValue: forecast.squadValue,
  });
  const currentWeekKey = `${gameState.season}-${gameState.week}`;
  const loanBlockedThisWeek = gameState.economy.lastLoanWeekKey === currentWeekKey;
  const isWeekProcessed = gameState.economy.lastProcessedWeekKey === currentWeekKey;
  const repayment = getRepaymentPlan(gameState.economy);
  const requestedLoan = Number(loanInput);
  const validLoan = Number.isSafeInteger(requestedLoan) && requestedLoan > 0 && requestedLoan <= loanOffer.amount;
  const loanPreview = getLoanPreview(gameState, validLoan ? requestedLoan : 0);
  const boardStatus = gameState.economy.boardStatus;
  const crisisWeeks = gameState.economy.consecutiveCrisisWeeks;
  const canBorrow = Boolean(selectedClub && !gameState.economy.isBankrupt && loanOffer.available && !loanBlockedThisWeek);
  const rows = [
    [forecast.isHome?'Billetsalg · ligahjemmekamp':'Billetsalg · udekamp (0 kr)', forecast.ticketRevenue], ['Sponsorindtægter', forecast.sponsorIncome], ['Medie- og TV-indtægter', forecast.mediaIncome],
    ['Billetsalg · pokal (afsluttet kamp)', forecast.cupTicketRevenue], ['Pokalpræmie (afsluttet kamp)', forecast.cupPrizeIncome],
    ['Spillerlønninger', -forecast.wageBill], ['Trænerløn', -forecast.coachSalary], ['Klub- og stadiondrift', -forecast.operationsCost], ['Pokaldrift', -forecast.cupOperationsCost], ['Vedligeholdelse · træningsanlæg', -forecast.trainingMaintenance], ['Vedligeholdelse · medicinsk anlæg', -forecast.medicalMaintenance], ['Ungdomsakademi', -forecast.academyCost],
    ['Renter · almindelige lån', -forecast.ordinaryInterestCost], ['Renter · kassekredit', -forecast.overdraftInterestCost],
    ['Afdrag på gæld', -forecast.principalRepayment],
  ] as const;


  return (
    <div className="max-w-6xl mx-auto sm:p-4">
      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="flex items-center gap-3">
          {selectedClub && <TeamBadge team={selectedClub} size="lg" />}
          <div>
            <h1 className="text-3xl font-bold">Økonomi</h1>
            <p className="text-sm text-gray-600">
              {selectedClub?.name} • {selectedClub?.league} • Sæson {gameState.season} • Uge {gameState.week}
            </p>
          </div>
        </div>
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
          <p className="font-semibold">Lønmasse pr. uge: {formatCurrency(forecast.totalWageBill)}</p>
          <p>Heraf trænerløn: {formatCurrency(forecast.coachSalary)}</p>
          <p>Lønandel af gennemsnitlig uge: {(wageRatio * 100).toFixed(0)}%</p>
        </div>
      </div>

      {statusMessage && (
        <div role="status" className="mb-6 rounded border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
          {statusMessage}
        </div>
      )}

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-5">
        <Metric label="Kassebeholdning" value={gameState.budget} />
        <Metric label="Samlet bankgæld" value={forecast.bankCredit.totalBankDebt} neutral />
        <Metric label="Klubværdi" value={forecast.solvency.clubValue} neutral />
        <Metric label="Egenkapital" value={forecast.equity} />
        <Metric label="Sæsonbalance (bogført)" value={seasonSummary.net} signed />
      </div>

      <section aria-label="Konkursgrænse" className="mb-6 rounded-lg border border-slate-200 bg-white p-3 text-sm">
        <p>Egenkapital i procent af klubværdi (ca.): <strong>{(forecast.solvency.equityRatio * 100).toLocaleString('da-DK', { maximumFractionDigits: 2 })}%</strong></p>
        <p>Konkursgrænse: <strong>{formatCurrency(forecast.solvency.bankruptcyThreshold)} (egenkapital)</strong>. Klubben lukker straks, hvis grænsen nås eller overskrides nedad.</p>
        <p>Afstand til konkursgrænsen: <strong>{formatCurrency(Math.max(0, forecast.equity - forecast.solvency.bankruptcyThreshold))}</strong></p>
        <p className="text-xs text-slate-600">Egenkapital = kasse + trupværdi + stadionværdi − restgæld på almindelige lån. Negativ kasse er allerede en forpligtelse.</p>
        {!isWeekProcessed && forecast.projectedSolvency.isBankrupt && <p role="alert" className="mt-2 font-semibold text-red-800">Prognose: klubben går konkurs ved næste afregning, hvis økonomien udvikler sig som forventet.</p>}
      </section>
      <section aria-label="Kassekredit" className="mb-6 rounded-lg border border-slate-200 bg-white p-4 text-sm">
        <h2 className="text-xl font-bold">Kassekredit</h2>
        <dl className="mt-2 space-y-1">
          <div className="flex justify-between gap-2"><dt>Kreditramme (10% af egenkapital før træk)</dt><dd className="font-semibold">{formatCurrency(forecast.bankCredit.creditLimit)}</dd></div>
          <div className="flex justify-between gap-2"><dt>Trukket på kredit</dt><dd>{formatCurrency(forecast.bankCredit.used)}</dd></div>
          <div className="flex justify-between gap-2"><dt>Ledig kredit</dt><dd>{formatCurrency(forecast.bankCredit.availableCredit)}</dd></div>
          <div className="flex justify-between gap-2"><dt>Over kreditrammen</dt><dd>{formatCurrency(forecast.bankCredit.excess)}</dd></div>
          <div className="flex justify-between gap-2"><dt>Ugentlig rente på kredit</dt><dd>{formatCurrency(forecast.overdraftInterestCost)}</dd></div>
        </dl>
        <p className="mt-2">Samme ugentlige rentesats som almindelige lån. Renter opkræves kun på den anvendte kredit ved ugens start.</p>
        <p role={forecast.bankCredit.warning > 0 ? "alert" : undefined} className={forecast.bankCredit.warning > 0 ? "mt-2 font-semibold text-amber-800" : "mt-2"}>
          {forecast.bankCredit.warning === 0 ? "Ingen bankadvarsler" : forecast.bankCredit.warning === 6 ? "Konkursindstilling: egenkapitalen er opbrugt" : `Bankadvarsel ${forecast.bankCredit.warning} af 5`}
        </p>
        <p className="text-xs text-slate-600">1: Kredit i brug · 2: 10% · 3: 25% · 4: 50% · 5: 75% · Konkurs: egenkapital 0 kr. eller derunder.</p>
        {!isWeekProcessed && forecast.projectedBankCredit.warning > forecast.bankCredit.warning && <p className="mt-2 font-semibold text-amber-800">Næste afregning: {forecast.projectedBankCredit.warning === 6 ? "konkursindstilling" : `bankadvarsel ${forecast.projectedBankCredit.warning} af 5`} forventes.</p>}
        {(gameState.economy.bankWarningHistory?.length ?? 0) > 0 && <details className="mt-3"><summary>Bankens advarselshistorik</summary><ul className="mt-2 space-y-1">{[...(gameState.economy.bankWarningHistory ?? [])].reverse().map((event,i)=><li key={i}>S{event.season} U{event.week}: niveau {event.from} → {event.to} · {formatCurrency(event.used)}</li>)}</ul></details>}
      </section>
      {(boardStatus.level !== 'Stabil' || crisisWeeks > 0 || (!isWeekProcessed && forecast.cashAfterSettlement < 0)) && (
        <section aria-label="Økonomisk risiko" className={`mb-6 rounded-lg border p-4 ${boardStatus.level === 'Krise' ? 'border-red-300 bg-red-50 text-red-900' : 'border-amber-300 bg-amber-50 text-amber-900'}`}>
          <p className="font-bold">Økonomisk risiko: {boardStatus.level}</p>
          <p className="mt-1 text-sm">{boardStatus.summary}</p>
          {boardStatus.warnings.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
            {boardStatus.warnings.map(warning => <li key={warning}>{warning}</li>)}
          </ul>}
          {!isWeekProcessed && forecast.cashAfterSettlement < 0 && <p className="mt-2 text-sm font-semibold">Prognosen viser negativ kassebeholdning ved næste afregning.</p>}
          <p className="mt-2 text-sm font-semibold">{crisisWeeks} afsluttede uger i træk i Krise. Konkurs afgøres af egenkapitalen, ikke antal kriseuger.</p>
          <p className="text-xs">Tælleren ændres først, når ugen afsluttes.</p>
        </section>
      )}

      <section className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <h2 className="text-xl font-bold">Ugeprognose</h2>
        <p className="mt-1 text-sm text-slate-600">Sæson {gameState.season}, uge {gameState.week} · {forecast.isHome?'Ligahjemmekamp':'Ligaudekamp'} · næste afregning</p>
        {isWeekProcessed ? <p className="mt-3 text-sm text-slate-600">Denne uge er allerede afregnet. Der vises ikke en ny prognose for samme uge.</p> : (
          <>
            <p className="mt-2 text-sm text-slate-600">{forecast.matchResult === 'none'
              ? 'Estimat med nuværende fans, humør og trup, uden kampbonus. Kampens resultat kan ændre tallene.'
              : 'Beregnet ud fra det registrerede kampresultat og nuværende økonomi. Ændringer inden afregning påvirker tallene.'}</p>
            <dl className="mt-4 divide-y divide-slate-100">
              {rows.map(([label, amount]) => <div key={label} className="flex items-center justify-between gap-3 py-2 text-sm"><dt>{label}</dt><dd className={`font-semibold tabular-nums ${resultToneClasses(amount)}`}>{formatCurrency(amount, true)}</dd></div>)}
              <div className="flex justify-between gap-3 py-2 font-semibold"><dt>Forventede indtægter</dt><dd>{formatCurrency(forecast.income)}</dd></div>
              <div className="flex justify-between gap-3 py-2 font-semibold"><dt>Forventede udgifter</dt><dd>{formatCurrency(forecast.expenses)}</dd></div>
              <div className="flex justify-between gap-3 py-3 font-bold"><dt>Forventet netto</dt><dd className={resultToneClasses(forecast.net)}>{formatCurrency(forecast.net, true)}</dd></div>
            </dl>
            <div className="mt-2 rounded-lg bg-slate-50 p-3">
              <p className="text-sm text-slate-600">Forventet kasse efter afregning</p>
              <p className={`mt-1 text-2xl font-bold tabular-nums ${resultToneClasses(forecast.cashAfterSettlement)}`}>{formatCurrency(forecast.cashAfterSettlement)}</p>
              <p className="mt-1 text-xs text-slate-500">Bestyrelsen vurderer den gennemsnitlige pengestrøm over 11 hjemme- og 11 udekampe. Kasseprognosen viser den konkrete uge, inklusive indtægter fra afsluttede pokalkampe. Pokalindtægter indgår ikke i den gennemsnitlige drift.</p>
              <p className="mt-1 text-xs text-slate-500">Allerede bogførte køb, salg og lån er indregnet i den aktuelle kasse og trækkes ikke fra igen.</p>
            </div>
          </>
        )}
      </section>
      <section className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <h2 className="text-xl font-bold">Ugeregnskab</h2>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-slate-200 p-3">
            <h3 className="font-bold">Aktuel uge · bogført</h3>
            <p className="text-sm text-slate-600">Sæson {gameState.season}, uge {gameState.week}</p>
            {currentTransactions.length ? <SummaryAmounts summary={currentSummary} /> : <p className="mt-3 text-sm text-slate-500">Ingen bogføringer i denne uge endnu.</p>}
          </div>
          <div className="rounded-lg border border-slate-200 p-3">
            <h3 className="font-bold">Senest afsluttede uge</h3>
            {lastWeekSummary ? <>
              <p className="text-sm text-slate-600">Sæson {lastWeekSummary.season}, uge {lastWeekSummary.week}</p>
              <SummaryAmounts summary={lastWeekSummary} />
            </> : <p className="mt-3 text-sm text-slate-500">Ingen afsluttet uge registreret endnu.</p>}
          </div>
        </div>
      </section>

      <section className="mb-6 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
        <h2 className="text-xl font-bold">Finansiering</h2>
        <p className="mt-1 text-sm text-gray-600">Ved optagelse af almindeligt lån må den samlede bankgæld højst være {LOAN_EQUITY_LIMIT * 100}% af klubbens egenkapital. Vælg et beløb op til den ledige ramme. Ét nyt lån pr. uge.</p>
        <dl className="mt-4 divide-y divide-slate-100 text-sm">
          {[
            ['Restgæld på almindelige lån', formatCurrency(gameState.economy.debt)],
            ['Rente pr. sæson (22 uger)', `${SEASON_INTEREST_RATE * 100}%`],
            ['Rente pr. uge', `${(forecast.interestRate * 100).toLocaleString('da-DK', { maximumFractionDigits: 4 })}%`],
            ['Forventet renteudgift pr. uge', formatCurrency(forecast.interestCost)],
            ['Gældsramme (50% af egenkapital)', formatCurrency(loanOffer.maxDebt)],
            ['Ledig låneramme', formatCurrency(loanOffer.amount)],
          ].map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-2 py-2"><dt>{label}</dt><dd className="font-semibold tabular-nums">{value}</dd></div>)}
        </dl>
        {forecast.bankCredit.totalBankDebt > loanOffer.maxDebt && <p className="mt-2 text-sm font-semibold text-amber-800">Gælden ligger over den aktuelle ramme. Nye lån er blokeret; den eksisterende afdragsplan fortsætter.</p>}
        {repayment.max > 0 ? (
          <section aria-labelledby="repayment-heading" className="my-4 rounded-lg border border-blue-200 bg-blue-50 p-4">
            <h3 id="repayment-heading" className="text-lg font-bold text-slate-900">Ugentligt afdrag</h3>
            <p className="mt-1 text-sm text-blue-900">Minimum {LOAN_MINIMUM_PRINCIPAL_RATE * 100}% af hvert låns oprindelige hovedstol pr. uge, højst restgælden. Ugens renter er obligatoriske og betales oveni.</p>
            <label htmlFor="weekly-repayment" className="mt-4 block text-sm font-semibold">Valgt afdrag: <span className="text-lg text-blue-800">{formatCurrency(repayment.amount)}</span></label>
            <input id="weekly-repayment" type="range" min={repayment.minimum} max={repayment.max} step={1}
              value={repayment.amount} aria-valuetext={formatCurrency(repayment.amount)}
              disabled={repayment.minimum === repayment.max || gameState.economy.isBankrupt}
              onChange={event => setWeeklyRepayment(Number(event.target.value))}
              className="mt-3 h-3 w-full cursor-pointer accent-blue-700 disabled:cursor-not-allowed" />
            <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs font-semibold text-slate-600">
              <span>Min. {formatCurrency(repayment.minimum)}</span><span>Max. {formatCurrency(repayment.max)}</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="rounded border border-blue-200 bg-white px-3 py-2 text-sm font-semibold text-blue-800" disabled={repayment.amount === repayment.minimum} onClick={() => setWeeklyRepayment(repayment.minimum)}>Minimumsafdrag</button>
              <button type="button" className="rounded border border-blue-200 bg-white px-3 py-2 text-sm font-semibold text-blue-800" disabled={repayment.amount === repayment.max} onClick={() => setWeeklyRepayment(repayment.max)}>Indfri hele gælden</button>
            </div>
            <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
              <div><dt className="text-slate-600">Ugens minimumsbetaling (afdrag + renter)</dt><dd className="font-bold">{formatCurrency(repayment.minimum + forecast.ordinaryInterestCost)}</dd></div>
              <div><dt className="text-slate-600">Afdrag + renter ved næste afregning</dt><dd className="font-bold">{formatCurrency(repayment.amount + forecast.ordinaryInterestCost)}</dd></div>
              <div><dt className="text-slate-600">Restgæld efter næste afregning</dt><dd className="font-bold">{formatCurrency(repayment.max - repayment.amount)}</dd></div>
              <div><dt className="text-slate-600">Aktive lån</dt><dd className="font-bold">{repayment.loans.length}</dd></div>
              <div><dt className="text-slate-600">Resterende uger ved minimum</dt><dd className="font-bold">{repayment.remainingAtMinimum}</dd></div>
            </dl>
            <details className="mt-3 text-sm text-slate-700">
              <summary className="cursor-pointer font-semibold">Se aktive lån og minimumsafdrag</summary>
              <ol className="mt-2 divide-y divide-blue-200">
                {repayment.loans.map((loan, index) => <li key={loan.id} className="py-2">
                  <p className="font-semibold">{loan.id === 'legacy-debt' ? 'Tidligere gæld' : `Lån ${index + 1}`}</p>
                  <p>Hovedstol: {formatCurrency(loan.principal)} · restgæld: {formatCurrency(loan.remaining)} · minimum: {formatCurrency(getMinimumLoanPayment(loan))}</p>
                </li>)}
              </ol>
            </details>
            <p className="mt-3 text-xs text-slate-600">Dit valg gemmes og anvendes ved ugeafregning, ikke med det samme. Nye lån ændrer minimum. Ekstra afdrag går først til ældste lån. Uden nye lån afdrages hvert lån på højst 20 uger med minimumsbetaling.</p>
            {forecast.cashAfterSettlement < 0 && <p className="mt-2 text-sm font-semibold text-red-800">Det valgte afdrag risikerer at gøre kassen negativ efter afregning.</p>}
          </section>
        ) : <p className="my-3 text-sm text-slate-600">Klubben har ingen gæld at afdrage.</p>}
        {canBorrow && (
          <div className="mb-4">
            <label htmlFor="loan-amount" className="block text-sm font-semibold">Ønsket lånebeløb (kr.)</label>
            <div className="mt-2 flex flex-wrap gap-2">
              <input id="loan-amount" type="number" inputMode="numeric" min={1} max={loanOffer.amount} step={1} value={loanInput}
                placeholder="Indtast beløb" onChange={event => setLoanInput(event.target.value)}
                className="min-w-0 flex-1 rounded border border-slate-300 px-3 py-2" />
              <button type="button" className="rounded border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-800"
                onClick={() => setLoanInput(String(loanOffer.amount))}>Hele ledige ramme</button>
            </div>
            {loanInput !== '' && !validLoan && <p className="mt-2 text-sm text-red-700">Vælg mellem 1 kr. og {formatCurrency(loanOffer.amount)}.</p>}
          </div>
        )}
        {canBorrow && validLoan && (
          <div className="mb-4 rounded-lg bg-blue-50 p-3 text-sm text-blue-900">
            <p className="font-semibold">Hvis du optager lånet</p>
            <p>Ny kasse: {formatCurrency(loanPreview.cash)} · ny gæld: {formatCurrency(loanPreview.debt)}</p>
            <p>Ny ugentlig renteudgift: {formatCurrency(loanPreview.forecast.interestCost)} ({formatCurrency(loanPreview.forecast.interestCost - forecast.interestCost, true)})</p>
            <p>Nyt minimumsafdrag: {formatCurrency(loanPreview.repayment.minimum)} · samlet valgt afdrag: {formatCurrency(loanPreview.repayment.amount)}</p>
            <p>Ny minimumsbetaling inkl. renter: {formatCurrency(loanPreview.repayment.minimum + loanPreview.forecast.ordinaryInterestCost)}</p>
            <p>Forventet kasse efter afregning: {formatCurrency(loanPreview.forecast.cashAfterSettlement)}</p>
            {loanPreview.forecast.cashAfterSettlement < 0 && <p className="font-semibold text-red-800">Prognose: risiko for negativ kasse.</p>}
          </div>
        )}
        <ConfirmAction
          label={loanBlockedThisWeek ? 'Lån allerede optaget denne uge' : validLoan ? `Optag lån på ${formatCurrency(requestedLoan)}` : 'Vælg lånebeløb'}
          confirmLabel="Bekræft lån"
          confirmMessage={`Optag ${formatCurrency(requestedLoan)}? Restgæld: ${formatCurrency(loanPreview.debt)}. Minimumsafdrag pr. uge: ${formatCurrency(loanPreview.repayment.minimum)}. Estimeret rente pr. uge: ${formatCurrency(loanPreview.forecast.interestCost)}.`}
          disabled={!canBorrow || !validLoan}
          disabledMessage={loanBlockedThisWeek ? 'Vent til næste uge.' : !loanOffer.available ? 'Gældsrammen er nået.' : undefined}
          onConfirm={() => {
            const error = takeLoan(requestedLoan);
            if (error) return error;
            setStatusMessage(`Lånet blev optaget, og kassen er styrket med ${formatCurrency(requestedLoan)}.`);
            setLoanInput('');
            return null;
          }}
        />
      </section>

      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl font-bold">Økonomi / sæsonbalance</h2>
        <label className="text-sm font-semibold">Regnskabssæson <select className="rounded border p-2" value={historySeason}
          onChange={event=>setSelectedHistorySeason(Number(event.target.value))}>
          {Array.from({length:Math.min(gameState.season,20)},(_,i)=>i+1).reverse().map(season=><option key={season} value={season}>Sæson {season}</option>)}
          {gameState.season>20&&<option value={gameState.season}>Sæson {gameState.season}</option>}
        </select></label>
      </div>
      <p className="mb-4 text-sm text-gray-600">
        Sæson {historySeason}: indtægter minus udgifter, inklusive lån, afdrag, transfers og stadionkøb.
        Dette er pengestrøm, ikke et revideret overskud. Ældre posteringer er samlet pr. uge og kategori; de seneste 180 bevares som detaljerede bilag.
      </p>
      {historySeason<=gameState.economy.historyIncompleteThroughSeason&&<p role="status" className="mb-4 rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">Ufuldstændigt historisk regnskab: tidligere versioner har slettet enkelte posteringer. Beløbene kan ikke genskabes.</p>}
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <Metric label="Sæsonindtægter" value={historySummary.income} />
        <Metric label="Sæsonudgifter" value={historySummary.expenses} />
        <Metric label="Sæsonbalance" value={historySummary.net} signed />
      </div>

      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-2xl font-bold">Indtægter efter kategori</h2>
          {renderCategoryList(incomeByCategory, 'Ingen indtægter bogført endnu i denne sæson.')}
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-2xl font-bold">Udgifter efter kategori</h2>
          {renderCategoryList(expenseByCategory, 'Ingen udgifter bogført endnu i denne sæson.')}
        </div>
      </div>

      <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-2xl font-bold">Seneste transaktioner</h2>
        {recentTransactions.length === 0 ? (
          <p className="text-sm text-gray-500">Der er ingen detaljerede bilag tilbage for denne sæson. Arkiverede beløb indgår i sæsonregnskabet.</p>
        ) : (
          <div className="space-y-3">
            {recentTransactions.map(transaction => (
              <div key={transaction.id} className="flex flex-col gap-2 rounded-lg border border-gray-100 bg-gray-50 px-4 py-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <p className="font-semibold text-gray-900">{transaction.description}</p>
                  <p className="text-sm text-gray-500">
                    {ECONOMY_CATEGORY_LABELS[transaction.category]} • Sæson {transaction.season}, uge {transaction.week}
                  </p>
                </div>
                <p className={`text-lg font-bold ${transaction.type === 'income' ? 'text-emerald-600' : 'text-red-600'}`}>
                  {formatCurrency(transaction.type === 'income' ? transaction.amount : -transaction.amount, true)}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default EconomyView;
