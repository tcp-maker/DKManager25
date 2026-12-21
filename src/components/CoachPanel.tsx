import React, { useEffect, useState } from 'react';
import { canChangeCoach, useGame } from '../context/GameContext';
import { COACH_LEVELS, getCoachBoostPercent, getCoachSalary, normalizeCoachLevel } from '../lib/coaches';
import { formatCurrency } from '../lib/economy';
import { getWeekForecast } from '../lib/economyPreview';
import ConfirmAction from './ConfirmAction';

const CoachPanel: React.FC = () => {
  const { gameState, setCoachLevel } = useGame();
  const current = gameState.coachLevel;
  const [selected, setSelected] = useState(current);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => { setSelected(current); }, [current]);
  const locked = !canChangeCoach(gameState);
  const unchanged = selected === current;
  const candidate = getWeekForecast(gameState, { coachLevel: selected });
  const salary = getCoachSalary(selected);
  const label = selected === 0 ? 'Afskedig cheftræner' : current === 0 ? 'Ansæt cheftræner' : 'Udskift cheftræner';

  return (
    <section aria-labelledby="coach-title" className="mb-6 rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
      <h2 id="coach-title" className="text-2xl font-bold">Træner</h2>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="rounded-lg border border-blue-100 bg-blue-50 p-4">
          <p className="text-sm font-semibold text-blue-900">Nuværende cheftræner</p>
          <p className="mt-1 text-xl font-bold text-slate-900">{current ? <span aria-label={`${current} af 5 stjerner`} className="text-amber-700">{'★'.repeat(current)}{'☆'.repeat(5 - current)}</span> : 'Ingen træner ansat'}</p>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-2"><dt>Kampboost</dt><dd className="font-bold">+{getCoachBoostPercent(current)}%</dd></div>
            <div className="flex justify-between gap-2"><dt>Løn pr. uge</dt><dd className="font-bold">{formatCurrency(getCoachSalary(current))}</dd></div>
          </dl>
          <p className="mt-3 text-xs text-slate-600">Kampboost på den aktive startopstilling (højst 11 spillere), ikke på ASI, reserver eller permanent spillerudvikling.</p>
        </div>
        <div>
          <label htmlFor="coach-level" className="block text-sm font-semibold">Vælg trænerniveau</label>
          <select id="coach-level" value={selected} disabled={locked} onChange={event => {
            setSelected(normalizeCoachLevel(Number(event.target.value)));
            setMessage(null);
          }} className="mt-1 block w-full rounded border border-slate-300 bg-white px-3 py-3 disabled:bg-slate-100">
            {COACH_LEVELS.map(level => <option value={level} key={level}>{level === 0 ? 'Ingen træner (0 kr/uge)' : `${'★'.repeat(level)} · +${getCoachBoostPercent(level)}% · ${formatCurrency(getCoachSalary(level))}/uge`}</option>)}
          </select>
          <div className="my-3 rounded bg-slate-50 p-3 text-sm">
            <p>Ny ugeløn: <strong>{formatCurrency(salary)}</strong> ({formatCurrency(salary - getCoachSalary(current), true)})</p>
            <p>Forventet kasse efter næste afregning: <strong>{formatCurrency(candidate.cashAfterSettlement)}</strong></p>
            {candidate.projectedSolvency.isBankrupt ? <p className="mt-1 font-semibold text-red-800">Prognose: risiko for konkurs.</p> : candidate.cashAfterSettlement < 0 && <p className="mt-1 font-semibold text-red-800">Prognose: risiko for negativ kasse.</p>}
            <p className="mt-1 text-xs text-slate-600">Ingen ansættelses- eller afskedigelsesgebyrer. Kampboost garanterer ikke sejr.</p>
          </div>
          <ConfirmAction
            label={unchanged ? 'Niveau uændret' : label}
            confirmLabel="Bekræft"
            confirmMessage={`${label}? Nyt kampboost: +${getCoachBoostPercent(selected)}%. Ugentlig løn: ${formatCurrency(salary)}. Træneren er låst fra kampstart til afregning.`}
            disabled={locked || unchanged}
            disabledMessage={locked ? 'Træneren kan ændres igen inden næste kamp, efter at ugen er afregnet.' : undefined}
            onConfirm={() => {
              const error = setCoachLevel(selected);
              if (!error) setMessage(selected === 0 ? 'Cheftræner afskediget.' : `Cheftræner med ${selected} stjerner er nu ansat.`);
              return error;
            }}
          />
          {message && <p role="status" className="mt-2 font-semibold text-green-700">{message}</p>}
        </div>
      </div>
    </section>
  );
};

export default CoachPanel;
