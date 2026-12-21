import type { GameState } from '../context/GameContext';
import { calculateSeasonSummary, formatCurrency } from '../lib/economy';
import { getAccountingEntries } from '../lib/economyHistory';

/** Read-only accounts remain accessible at the end of a career, including bankruptcy. */
export default function SeasonAccountsTable({state}:{state:GameState}){
  const entries=getAccountingEntries(state.economy);
  const seasons=[...new Set([...entries.map(t=>t.season),...state.seasonHistory.map(s=>s.season),state.season])].sort((a,b)=>a-b);
  return <details className="mt-6 rounded-xl border border-slate-200 bg-white p-3">
    <summary className="cursor-pointer font-bold text-slate-800">Sæsonregnskaber</summary>
    <p className="mt-2 text-xs text-slate-600">Bogført pengestrøm. Lån, afdrag, investeringer og transfers indgår.</p>
    <div className="mt-3 overflow-x-auto">
      <table className="w-full text-sm text-right tabular-nums">
        <thead className="border-b text-slate-600"><tr><th scope="col" className="p-2 text-left">Sæson</th><th scope="col" className="p-2">Indtægter</th><th scope="col" className="p-2">Udgifter</th><th scope="col" className="p-2">Netto</th></tr></thead>
        <tbody>{seasons.map(season=>{
          const account=calculateSeasonSummary(entries,season);
          return <tr key={season} className="border-b border-slate-100">
            <th scope="row" className="p-2 text-left font-medium">{season}{season<=state.economy.historyIncompleteThroughSeason&&' *'}</th>
            <td className="p-2">{formatCurrency(account.income)}</td><td className="p-2">{formatCurrency(account.expenses)}</td>
            <td className={'p-2 font-semibold '+(account.net<0?'text-red-700':'text-emerald-700')}>{formatCurrency(account.net,true)}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>
    {state.economy.historyIncompleteThroughSeason>0&&<p className="mt-2 text-xs text-amber-900">* Ufuldstændig historik fra tidligere versioner; tidligere slettede posteringer kan ikke genskabes.</p>}
  </details>;
}
