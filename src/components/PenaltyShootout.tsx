import React from 'react';
import { getShootoutScore, PENALTY_ZONES, type PenaltyKick, type PenaltyZone } from '../lib/penalties';

const zones = [
  {id:1,x:16,y:22},{id:2,x:84,y:22},
  {id:5,x:50,y:50},
  {id:3,x:16,y:78},{id:4,x:84,y:78},
] as const;

export const PenaltyShootout:React.FC<{
  clubName:string; opponentName:string; kicks:PenaltyKick[];
  onChoose:(zone:PenaltyZone,expectedTurn:number)=>void;
}> = ({clubName,opponentName,kicks,onChoose}) => {
  const score=getShootoutScore(kicks),shooting=kicks.length%2===0,last=kicks[kicks.length-1];
  const suddenDeath=kicks.length>=10&&!score.done;
  return (
    <section className="mb-6 rounded-xl border border-emerald-300 bg-white p-3 sm:p-5" aria-labelledby="penalty-title">
      <h3 id="penalty-title" tabIndex={-1} className="scroll-mt-3 text-xl font-bold focus:outline-none">Del 2 · Straffesparkskonkurrence</h3>
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 rounded-lg bg-slate-900 p-3 text-white">
        <p className="break-words text-center text-sm font-bold">{clubName}</p>
        <p className="text-3xl font-bold tabular-nums">{score.user} – {score.opponent}</p>
        <p className="break-words text-center text-sm font-bold">{opponentName}</p>
      </div>
      <div className="mt-3 flex flex-wrap justify-between gap-2 text-sm">
        {[true,false].map(side=><div key={String(side)} className="flex flex-wrap gap-1" aria-label={side?'Dine spark':'Modstanderens spark'}>
          {Array.from({length:Math.max(5,kicks.filter(k=>k.userShoots===side).length)},(_,i)=>{
            const kick=kicks.filter(k=>k.userShoots===side)[i];
            return <span key={i} title={kick?(kick.goal?'Mål':'Ikke mål'):'Afventer'} className={'flex h-6 w-6 items-center justify-center rounded-full border text-xs font-bold '+(kick?(kick.goal?'bg-emerald-100 text-emerald-800':'bg-red-100 text-red-800'):'bg-gray-100 text-gray-500')}>{kick?(kick.goal?'✓':'×'):'–'}</span>;
          })}
        </div>)}
      </div>
      <p role="status" aria-live="polite" className="mt-4 rounded-lg bg-emerald-50 p-3 text-lg font-bold text-emerald-950">{score.done?'Konkurrencen er afgjort':(suddenDeath?'Sudden death · ':'')+(shooting?'⚽ DIN TUR: Skyd på mål':'🧤 DIN TUR: Red skuddet')}</p>
      <p className="mt-2 text-sm text-slate-700">{score.done?'Kampen er afgjort.':shooting?'Du er skytten. Tryk på én af de fem zoner i målet for at vælge, hvor du skyder.':'Du styrer målmanden. Tryk på én af de fem zoner i målet for at vælge, hvor du forsøger at redde.'}</p>
      {!score.done&&<p className="mt-1 text-xs font-semibold text-slate-600">Zonerne er nummereret 1–5. Vælg én zone for at udføre turen.</p>}
      <div className="relative mt-3 overflow-hidden rounded-lg bg-emerald-700 px-5 pt-4 pb-6">
        <div className="relative mx-auto h-56 max-w-lg rounded-t-xl border-[5px] border-b-0 border-white bg-slate-800/80 sm:h-64" style={{backgroundImage:'linear-gradient(90deg, #ffffff26 1px, transparent 1px),linear-gradient(#ffffff26 1px,transparent 1px)',backgroundSize:'20px 20px'}}>
          {zones.map(({id,x,y})=><button type="button" key={id}
            className="absolute flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 touch-manipulation items-center justify-center rounded-full border-2 border-white bg-white/90 text-lg font-bold text-slate-900 shadow hover:bg-amber-300 focus-visible:outline focus-visible:outline-4 focus-visible:outline-amber-300 disabled:opacity-50 sm:h-14 sm:w-14"
            style={{left:x+'%',top:y+'%'}} aria-label={`${shooting?'Skyd mod':'Kast dig mod'} zone ${id}: ${PENALTY_ZONES[id-1]}`} disabled={score.done}
            onClick={()=>onChoose(id,kicks.length)}>{id}</button>)}
        </div>
      </div>
      {last&&<p role="status" aria-live="polite" className="mt-3 rounded bg-slate-100 p-3 text-sm font-medium">{last.userShoots?'Dit spark':'Modstanderens spark'}: {last.goal?'MÅL':last.shot===last.dive?'REDDING':'FORBI'} · Spark: {(last.shot>5?'Ældre zone '+last.shot:PENALTY_ZONES[last.shot-1])} · Målmand: {(last.dive>5?'Ældre zone '+last.dive:PENALTY_ZONES[last.dive-1])}.</p>}
    </section>
  );
};
