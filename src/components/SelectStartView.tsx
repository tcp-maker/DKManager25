import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createNewClubGameState } from '../context/GameContext';
import { formatCurrency } from '../lib/economy';
import { summarizeOpening, type StartMode } from '../lib/startChoice';
import type { Club } from '../types/clubs';
import TeamBadge from './TeamBadge';

interface Props {
  club: Club;
  restart: boolean;
  onCancel: () => void;
  onConfirm: (mode: StartMode) => string | null;
}

const SelectStartView: React.FC<Props> = ({ club, restart, onCancel, onConfirm }) => {
  const [mode, setMode] = useState<StartMode | null>(null);
  const [error,setError] = useState<string | null>(null);
  const submitting = useRef(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {titleRef.current?.focus({preventScroll:true}); window.scrollTo({top:0,behavior:'instant'});}, []);
  const preview = useMemo(() => {
    try {
      const a = createNewClubGameState(club,'A'), b = createNewClubGameState(club,'B');
      return {club:a.selectedClub ?? club, A:summarizeOpening(a), B:summarizeOpening(b), error:null};
    } catch {
      return {club, A:null, B:null, error:'Startdata kunne ikke klargøres. Gå tilbage og prøv igen.'};
    }
  },[club]);

  const confirm = () => {
    if (!mode || preview.error || submitting.current) return;
    submitting.current = true;
    setError(null);
    try {
      const result = onConfirm(mode);
      if (result) {setError(result);submitting.current=false;}
    } catch {
      setError('Spillet kunne ikke oprettes. Dine tidligere data er bevaret.');
      submitting.current=false;
    }
  };
  return (
    <main className="mx-auto max-w-3xl px-4 py-8" onKeyDown={event => {
      if (event.key === 'Escape' && !submitting.current) {event.preventDefault();onCancel();}
    }}>
      <div className="rounded-2xl bg-white p-5 shadow-sm sm:p-8">
        <div className="flex items-center gap-3">
          <TeamBadge team={preview.club} size="lg" />
          <div>
            <p className="font-semibold text-blue-700">{preview.club.name} · {preview.club.league}</p>
            <h1 ref={titleRef} tabIndex={-1} className="text-2xl font-bold text-gray-900 outline-none sm:text-3xl">Vælg startform</h1>
          </div>
        </div>
        {restart && <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Ved bekræftelse starter klubben forfra. En afsluttet karriere bevares i managerarkivet.</p>}
        {preview.error ? <p role="alert" className="mt-5 text-red-700">{preview.error}</p> : (
          <fieldset className="mt-6">
            <legend className="sr-only">Startform</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {(['A','B'] as const).map(option => {
                const details = preview[option]!;
                return (
                  <label key={option} className={`cursor-pointer rounded-xl border-2 p-4 transition focus-within:ring-2 focus-within:ring-blue-500 ${mode === option ? 'border-blue-600 bg-blue-50' : 'border-gray-200 bg-white'}`}>
                    <div className="flex items-start gap-3">
                      <input type="radio" name="start-mode" value={option} checked={mode===option} onChange={()=>{setMode(option);setError(null);}} className="mt-1 h-5 w-5 shrink-0 accent-blue-600"/>
                      <div>
                        <span className="block text-lg font-bold text-gray-900">{option==='A'?'Køb selv spillere':'Få tildelt en trup'}</span>
                        <span className="mt-1 block text-sm text-gray-600">{option==='A'?'Start med hele budgettet og opbyg dit eget hold.':'Start med spillere til alle kæder og et restbudget.'}</span>
                      </div>
                    </div>
                    <dl className="mt-5 space-y-3 text-sm">
                      {[
                        ['Spillere',details.count],
                        ['Kasse',formatCurrency(details.cash)],
                        ['Trupværdi',formatCurrency(details.squadValue)],
                        ['Spillerløn / uge',formatCurrency(details.wages)],
                        ['Egenkapital',formatCurrency(details.equity)],
                      ].map(([label,value])=><div key={label} className="flex justify-between gap-2"><dt className="text-gray-600">{label}</dt><dd className="font-semibold text-right text-gray-900">{value}</dd></div>)}
                    </dl>
                  </label>
                );
              })}
            </div>
            <p className="mt-3 text-sm text-gray-600">Begge startformer har samme egenkapital. Brug kassen til den løbende drift og eventuelle spillerkøb.</p>
          </fieldset>
        )}
        {error && <p className="mt-4 text-sm text-red-700" role="alert">{error}</p>}
        <div className="mt-6 grid gap-2 sm:grid-cols-2">
          <button type="button" className="min-h-12 rounded-lg border border-gray-300 bg-white px-4 py-3 font-semibold text-gray-700 hover:bg-gray-50" onClick={()=>{if(!submitting.current)onCancel();}}>{restart?'Annuller':'Tilbage til klubvalg'}</button>
          <button type="button" disabled={!mode || !!preview.error} className="min-h-12 rounded-lg bg-blue-600 px-4 py-3 font-bold text-white hover:bg-blue-700 disabled:bg-gray-300 disabled:text-gray-600" onClick={confirm}>Bekræft og start</button>
        </div>
      </div>
    </main>
  );
};
export default SelectStartView;
