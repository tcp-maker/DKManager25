import { useState } from 'react';
import { canChangeTactics, getMatchTacticalSetup, useGame } from '../context/GameContext';
import type { ScheduledMatch } from '../data/leagues';
import { MENTALITIES, MENTALITY_DESCRIPTIONS, MENTALITY_LABELS, PLAY_STYLES, STYLE_DESCRIPTIONS, STYLE_LABELS, normalizeTacticalInstructions, type Mentality, type PlayStyle, type MatchTactics, type PressLevel, type CounterLevel, type CreativityLevel } from '../lib/tactics';
import { MIN_MATCH_SQUAD_SIZE } from '../types/squads';

export const RecordedTactics = ({ tactics }: { tactics?: MatchTactics }) => tactics ? (
  <p className="my-3 rounded bg-slate-50 px-3 py-2 text-sm text-slate-700">
    <span className="font-semibold">Taktik: </span>{MENTALITY_LABELS[tactics.mentality]} · {STYLE_LABELS[tactics.style]}
    {' · '}{tactics.styleRatingBonus>0?'+':''}{tactics.styleRatingBonus.toLocaleString('da-DK',{maximumFractionDigits:2})} ratingpoint
    {tactics.formation&&<> · Formation: {tactics.formation}{tactics.formationRatingBonus!==undefined&&` (${tactics.formationRatingBonus>0?'+':''}${tactics.formationRatingBonus.toLocaleString('da-DK',{maximumFractionDigits:2})} ratingpoint)`}</>}
  </p>
) : null;

const TacticsPanel = ({ fixture, lineupSize }: { fixture:ScheduledMatch; lineupSize:number }) => {
  const {gameState,setTactics}=useGame();
  const [error,setError]=useState<string|null>(null);
  const tactics=gameState.tactics;
  const instructions=normalizeTacticalInstructions(tactics);
  const attackDirection=tactics.style==='press'||tactics.style==='counter'?'varied':tactics.style;
  const setup=getMatchTacticalSetup(gameState,fixture);
  const enabled=canChangeTactics(gameState);
  const bonus=setup?.snapshot.styleRatingBonus??0;
  const formationBonus=setup?.snapshot.formationRatingBonus??0;
  const showPreview=setup && lineupSize>=MIN_MATCH_SQUAD_SIZE;
  const win=setup?Math.round(setup.probabilities.win*100):0;
  const draw=setup?Math.min(100-win,Math.round(setup.probabilities.draw*100)):0;
  const loss=100-win-draw;
  return (
    <section aria-labelledby="tactics-heading" className="mb-6 rounded-lg border border-gray-200 bg-white p-4">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h3 id="tactics-heading" tabIndex={-1} className="scroll-mt-3 text-xl font-bold focus:outline-none">Taktik</h3>
        <span className="text-sm text-gray-600">Låses ved kampstart</span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="min-w-0 text-sm font-semibold text-gray-700">
          Mentalitet
          <select value={tactics.mentality} onChange={event=>setError(setTactics({...tactics,mentality:event.target.value as Mentality}))}
            disabled={!enabled} className="mt-1 block min-h-11 w-full min-w-0 rounded border border-gray-300 bg-white px-3 py-2 text-base">
            {MENTALITIES.map(mentality=><option key={mentality} value={mentality}>{MENTALITY_LABELS[mentality]}</option>)}
          </select>
          <span className="mt-2 block text-sm font-normal text-gray-600">{MENTALITY_DESCRIPTIONS[tactics.mentality]}</span>
        </label>
        <label className="min-w-0 text-sm font-semibold text-gray-700">
          Angrebsretning
          <select value={attackDirection} onChange={event=>setError(setTactics({...tactics,...instructions,style:event.target.value as PlayStyle}))}
            disabled={!enabled} className="mt-1 block min-h-11 w-full min-w-0 rounded border border-gray-300 bg-white px-3 py-2 text-base">
            {PLAY_STYLES.filter(style=>style!=='press'&&style!=='counter').map(style=><option key={style} value={style}>{STYLE_LABELS[style]}</option>)}
          </select>
          <span className="mt-2 block text-sm font-normal text-gray-600">{STYLE_DESCRIPTIONS[attackDirection]}</span>
        </label>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <label className="text-sm font-semibold text-gray-700">Presspil
          <select value={instructions.press} disabled={!enabled} onChange={event=>setError(setTactics({...tactics,...instructions,style:attackDirection,press:event.target.value as PressLevel}))} className="mt-1 block min-h-11 w-full rounded border border-gray-300 bg-white px-3 py-2 text-base">
            <option value="low">Lavt</option><option value="normal">Normalt</option><option value="high">Højt</option>
          </select>
        </label>
        <label className="text-sm font-semibold text-gray-700">Kontraspil
          <select value={instructions.counter} disabled={!enabled} onChange={event=>setError(setTactics({...tactics,...instructions,style:attackDirection,counter:event.target.value as CounterLevel}))} className="mt-1 block min-h-11 w-full rounded border border-gray-300 bg-white px-3 py-2 text-base">
            <option value="off">Fra</option><option value="balanced">Balanceret</option><option value="active">Aktivt</option>
          </select>
        </label>
        <label className="text-sm font-semibold text-gray-700">Kreativitet
          <select value={instructions.creativity} disabled={!enabled} onChange={event=>setError(setTactics({...tactics,...instructions,style:attackDirection,creativity:event.target.value as CreativityLevel}))} className="mt-1 block min-h-11 w-full rounded border border-gray-300 bg-white px-3 py-2 text-base">
            <option value="disciplined">Disciplineret</option><option value="normal">Normalt</option><option value="creative">Spil kreativt</option>
          </select>
        </label>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
      {showPreview ? (
        <div className="mt-4 rounded-lg bg-slate-50 p-3" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <p className="font-semibold text-sm text-gray-800">Spillestilens ratingeffekt</p>
            <p className={`font-bold text-sm ${bonus>0?'text-green-700':bonus<0?'text-red-700':'text-gray-700'}`}>
              {bonus>0?'+':''}{bonus.toLocaleString('da-DK',{maximumFractionDigits:2})} ratingpoint
            </p>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1">
            <p className="font-semibold text-sm text-gray-800">Formationens ratingeffekt</p>
            <p className={`font-bold text-sm ${formationBonus>0?'text-green-700':formationBonus<0?'text-red-700':'text-gray-700'}`}>
              {formationBonus>0?'+':''}{formationBonus.toLocaleString('da-DK',{maximumFractionDigits:2})} ratingpoint
            </p>
          </div>
          <p className="mt-1 text-xs text-gray-600">Beregnet ud fra de valgte spillere på deres pladser og modstanderens styrke.</p>
          <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
            {[['Sejr',win,'text-green-800'],['Uafgjort',draw,'text-gray-700'],['Nederlag',loss,'text-red-800']].map(([label,value,color])=>(
              <div key={label} className="rounded border border-gray-200 bg-white p-2">
                <dt className="text-xs text-gray-600">{label}</dt>
                <dd className={`text-lg font-bold ${color}`}>{value} %</dd>
              </div>
            ))}
          </dl>
          <div aria-hidden="true" className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-gray-200">
            <span className="bg-green-600" style={{width:`${win}%`}} />
            <span className="bg-gray-400" style={{width:`${draw}%`}} />
            <span className="bg-red-500" style={{width:`${loss}%`}} />
          </div>
          <p className="mt-2 text-xs text-gray-600">Kampmotorens sandsynligheder, ikke en garanti for kampresultatet.</p>
        </div>
      ):<p className="mt-3 text-sm text-gray-600">Vælg mindst {MIN_MATCH_SQUAD_SIZE} spillere for at se taktikkens effekt.</p>}
    </section>
  );
};
export default TacticsPanel;
