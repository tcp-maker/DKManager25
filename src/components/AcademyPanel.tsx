import { useState } from 'react';
import { canChangeAcademy, useGame } from '../context/GameContext';
import { ROLE_LABELS } from '../data/players';
import { ACADEMY_LEVELS, ACADEMY_RULES, ACADEMY_CYCLE_WEEKS, getCareerWeekIndex, type AcademyLevel } from '../lib/academyRules';
import { getEffectiveAcademyLevel } from '../lib/academy';
import { formatCurrency } from '../lib/economy';
import { getWeekForecast } from '../lib/economyPreview';
import { MAX_SQUAD_SIZE } from '../types/squads';
import ConfirmAction from './ConfirmAction';

const AcademyPanel=()=>{
  const {gameState,setAcademyLevel,signAcademyPlayer,releaseAcademyPlayer}=useGame();
  const academy=gameState.academy;
  const [selectedLevel,setSelectedLevel]=useState<AcademyLevel>(academy.level);
  const [status,setStatus]=useState<string|null>(null);
  const canEdit=canChangeAcademy(gameState);
  const currentRule=ACADEMY_RULES[academy.level],selectedRule=ACADEMY_RULES[selectedLevel];
  const elapsed=getCareerWeekIndex(gameState.season,gameState.week);
  const squadSize=Object.keys(gameState.squad.players).length;
  const effective=getEffectiveAcademyLevel(academy.paidWeeks,academy.levelSum);
  const projected=getWeekForecast(gameState,{academyLevel:selectedLevel});
  return (
    <section aria-labelledby="academy-heading" className="mb-6 rounded-lg border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="academy-heading" className="text-2xl font-bold text-gray-900">Ungdomsakademi</h2>
        <span className="text-sm font-bold text-blue-700">{academy.level>0?`Niveau ${academy.level} / 5`:'Ikke aktivt'}</span>
      </div>
      <p className="mt-2 text-sm text-gray-600">Udvikl 16–18-årige talenter uden transferbetaling. Først når de optages i seniortruppen, betales normal løn.</p>
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3">
        <div className="rounded border border-gray-200 bg-gray-50 p-3">
          <p className="text-xs text-gray-600">Ugentlig drift</p>
          <p className="mt-1 font-bold">{formatCurrency(currentRule.cost)}</p>
        </div>
        <div className="rounded border border-gray-200 bg-gray-50 p-3">
          <p className="text-xs text-gray-600">Talentoptag</p>
          <p className="mt-1 font-bold">{currentRule.talents} pr. 22 uger</p>
        </div>
        <div className="rounded border border-gray-200 bg-gray-50 p-3">
          <p className="text-xs text-gray-600">Start-ASI ved nuværende niveau</p>
          <p className="mt-1 font-bold">{academy.level>0?`${currentRule.minAsi}–${currentRule.maxAsi}`:'–'}</p>
        </div>
      </div>

      <div className="mt-4 rounded-lg border border-gray-200 p-3">
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <p className="font-semibold">Næste talentoptag</p>
          <p className="font-semibold tabular-nums">{academy.paidWeeks}/{ACADEMY_CYCLE_WEEKS} betalte uger</p>
        </div>
        <progress aria-label="Betalte akademiuger" value={academy.paidWeeks} max={ACADEMY_CYCLE_WEEKS} className="mt-2 h-3 w-full accent-blue-600" />
        <p className="mt-2 text-xs text-gray-600">{academy.level===0?'Sat på pause. Betalte uger bevares.':'Kvalitet og antal afgøres af gennemsnittet af de betalte niveauer (afrundet ned).'} {academy.paidWeeks>0?`Niveau indtil nu: ${effective}.`:''}</p>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <div>
          <label className="block text-sm font-semibold text-gray-700">
            Vælg akademiniveau
            <select value={selectedLevel} disabled={!canEdit} onChange={event=>setSelectedLevel(Number(event.target.value) as AcademyLevel)}
              className="mt-1 block w-full rounded border border-gray-300 bg-white p-2 text-sm">
              {ACADEMY_LEVELS.map(level=><option key={level} value={level}>{level===0?'0 · Pause (ingen drift)':`${level} · ${'★'.repeat(level)} · ${formatCurrency(ACADEMY_RULES[level].cost)}/uge`}</option>)}
            </select>
          </label>
          {!canEdit && <p className="mt-2 text-xs text-gray-600">Ændringer er låst fra kampstart til ugeafregning.</p>}
        </div>
        <div className="rounded-lg bg-slate-50 p-3 text-sm">
          <p className="font-semibold">{formatCurrency(selectedRule.cost*ACADEMY_CYCLE_WEEKS)} pr. 22 uger</p>
          <p className="mt-1">Forventet kasse efter næste afregning: <strong>{formatCurrency(projected.cashAfterSettlement)}</strong></p>
          {projected.cashAfterSettlement<0 && <p className="mt-1 font-semibold text-red-700">Risiko for negativ kasse.</p>}
        </div>
      </div>
      <div className="mt-2">
        <ConfirmAction label="Bekræft akademiniveau" confirmLabel="Gem niveau" confirmMessage={`Vælg niveau ${selectedLevel} med ${formatCurrency(selectedRule.cost)} i ugentlig drift? Ændringen gælder de kommende afregninger.`}
          disabled={!canEdit||selectedLevel===academy.level} onConfirm={()=>{const error=setAcademyLevel(selectedLevel);if(!error)setStatus(`Akademiniveau ${selectedLevel} er valgt.`);return error;}} />
      </div>

      <div className="mt-6 border-t border-gray-200 pt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-lg font-bold">Talenter klar til seniortruppen</h3>
          <p className="text-sm text-gray-600">Trup: {squadSize}/{MAX_SQUAD_SIZE}</p>
        </div>
        {status&&<p role="status" className="mt-2 rounded bg-blue-50 p-2 text-sm text-blue-800">{status}</p>}
        {academy.candidates.length===0?<p className="mt-3 text-sm text-gray-600">Ingen talenter er klar endnu.</p>:
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {academy.candidates.map(({player,intakeWeek})=>(
              <div key={player.id} className="rounded-lg border border-gray-200 p-3">
                <p className="font-bold">{player.name}</p>
                <p className="text-sm text-gray-600">{ROLE_LABELS[player.primaryRole]} · {player.age} år</p>
                <dl className="mt-3 space-y-1 text-sm">
                  <div className="flex justify-between gap-1"><dt>ASI</dt><dd className="font-semibold">{player.asi}</dd></div>
                  <div className="flex justify-between gap-1"><dt>Værdi</dt><dd className="font-semibold">{formatCurrency(player.value)}</dd></div>
                  <div className="flex justify-between gap-1"><dt>Løn pr. uge</dt><dd className="font-semibold">{formatCurrency(player.salary)}</dd></div>
                  <div className="flex justify-between gap-1"><dt>Tilgængelig</dt><dd className="font-semibold">{Math.max(0,intakeWeek+ACADEMY_CYCLE_WEEKS-elapsed)} uger</dd></div>
                </dl>
                <div className="mt-3 space-y-2">
                  <ConfirmAction label="Optag i seniortruppen" confirmLabel="Bekræft optagelse" confirmMessage={`Optag ${player.name} uden transferbetaling, med ${formatCurrency(player.salary)} i ugentlig løn og 22 ugers salgsbinding?`}
                    disabled={!canEdit||squadSize>=MAX_SQUAD_SIZE} disabledMessage={squadSize>=MAX_SQUAD_SIZE?'Seniortruppen er fuld.':undefined}
                    onConfirm={()=>{const error=signAcademyPlayer(player.id);if(!error)setStatus(`${player.name} er optaget i seniortruppen.`);return error;}} />
                  <ConfirmAction label="Frigiv talent" confirmLabel="Bekræft frigivelse" confirmMessage={`Frigiv ${player.name} uden betaling? Talentet forlader akademiet permanent.`}
                    disabled={!canEdit} buttonClassName="bg-gray-600 hover:bg-gray-700 text-white"
                    onConfirm={()=>{const error=releaseAcademyPlayer(player.id);if(!error)setStatus(`${player.name} er frigivet.`);return error;}} />
                </div>
              </div>
            ))}
          </div>}
      </div>
      {academy.lastRetirement&&(
        <div className="mt-5 border-t border-gray-200 pt-4">
          <h3 className="font-bold">Generationsskifte efter sæson {academy.lastRetirement.season}</h3>
          {academy.lastRetirement.retiredPlayers.length>0?<p className="mt-1 text-sm text-gray-700">Efter endt karriere (40+ år): {academy.lastRetirement.retiredPlayers.map(p=>`${p.name} (${p.age} år)`).join(', ')}.</p>:<p className="mt-1 text-sm text-gray-600">Ingen pensionerede spillere i din trup.</p>}
          <p className="mt-1 text-sm text-gray-600">Nye spillere på transfermarkedet: {academy.lastRetirement.marketReplacements}</p>
        </div>
      )}
    </section>
  );
};
export default AcademyPanel;
