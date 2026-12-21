import { PENALTY_ZONES, penaltyKey, replayShootout } from '../lib/penalties';
import { useState } from 'react';
import { CUP_ROUND_NAMES, CUP_ROUND_WEEKS, getCupChampion, getCupRoundFixtures, type CupRecord, type CupSeason } from '../data/cup';
import { getTeamById } from '../data/leagues';
import MatchScoreboard from './MatchScoreboard';
import { RecordedTactics } from './TacticsPanel';

export const CupResult = ({record,clubId}:{record:CupRecord;clubId:string}) => (
  <div className="rounded-lg border border-slate-200 bg-white p-3">
    <MatchScoreboard match={record} selectedTeamId={clubId} score={record} status="Slut" compact />
    {record.penalties&&<p className="mt-2 text-center text-sm font-bold text-slate-700">Straffespark: {record.penalties.home} – {record.penalties.away} (hjemme – ude)</p>}
    <p className={'mt-2 text-center text-sm font-bold '+(record.isUserMatch?(record.winnerId===clubId?'text-emerald-700':'text-rose-700'):'text-slate-700')}>
      {record.isUserMatch?(record.winnerId===clubId?(record.round===5?'Pokalmester!':'Videre til næste runde'):'Slået ud af pokalen'):`${getTeamById(record.winnerId)?.name} vinder`}
    </p>
    {record.penaltyReport&&<details className="mt-2 text-sm text-slate-700">
      <summary className="cursor-pointer font-semibold">Straffesparksforløb</summary>
      <ol className="mt-2 space-y-1">
        {replayShootout(penaltyKey(record.fixtureId,record.penaltyReport.startedAt),record.penaltyReport.choices).map((kick,index)=><li className="rounded bg-slate-50 p-2" key={index}>
          {index+1}. {kick.userShoots?'Dit spark':'Modstanderens spark'} · <strong>{kick.goal?'Mål':kick.shot===kick.dive?'Reddet':'Forbi'}</strong>
          <span className="block text-xs">Spark: {PENALTY_ZONES[kick.shot-1]} · Målmand: {PENALTY_ZONES[kick.dive-1]}</span>
        </li>)}
      </ol>
    </details>}
    <RecordedTactics tactics={record.tactics} />
  </div>
);

export default function CupOverview({cups,season,clubId}:{cups:CupSeason[];season:number;clubId:string}){
  const [selected,setSelected]=useState(season);
  const cup=cups.find(entry=>entry.season===selected);
  const champion=cup&&getCupChampion(cup);
  const userMatches=cup?.matches.filter(match=>match.isUserMatch)??[];
  const last=userMatches[userMatches.length-1];
  return <section className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-2xl font-bold">Pokalturnering</h2>
      <label className="text-sm">Sæson <select className="ml-1 rounded border p-2" value={selected} onChange={event=>setSelected(Number(event.target.value))}>
        {[...new Set([season,...cups.map(entry=>entry.season)])].sort((a,b)=>b-a).map(value=><option key={value} value={value}>{value}</option>)}
      </select></label>
    </div>
    {!cup?<p className="rounded bg-slate-50 p-4 text-slate-700">Ingen pokalturnering i denne sæson. Eksisterende karrierer, som allerede er i gang, deltager fra næste sæson.</p>:<>
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
        <p className="font-bold">{champion?`Pokalmester: ${getTeamById(champion)?.name}`:'48 klubber · 47 kampe · 6 runder'}</p>
        <p className="mt-1 text-sm">{last?.winnerId!==clubId&&last?'Din klub er slået ud.':champion===clubId?'Din klub har vundet pokalen.':cup.seededTeamIds.includes(clubId)&&!last?'Din klub er seedet og træder ind i 2. runde.':'Din klub er med i turneringen.'}</p>
        <p className="mt-1 text-xs text-slate-600">Én kamp pr. runde. Ved uafgjort afgøres kampen på straffespark.</p>
      </div>
      {CUP_ROUND_NAMES.map((name,round)=>{
        const records=cup.matches.filter(match=>match.round===round);
        const fixtures=getCupRoundFixtures(cup,round);
        const complete=records.length>0;
        return <details key={round} className="rounded-lg border border-slate-200 bg-slate-50 p-3" open={round===5&&!!champion||records.some(m=>m.isUserMatch)||(!complete&&fixtures.length>0)}>
          <summary className="cursor-pointer font-semibold">{name} · uge {CUP_ROUND_WEEKS[round]} <span className="ml-2 text-xs text-slate-500">{complete?`${records.length} resultater`:fixtures.length?'Lodtrækning klar':'Afventer'}</span></summary>
          <div className="mt-3 space-y-2">
            {complete?[...records].sort((a,b)=>Number(b.isUserMatch)-Number(a.isUserMatch)).map(record=><CupResult key={record.fixtureId} record={record} clubId={clubId}/>):
              fixtures.length?fixtures.map(fixture=><MatchScoreboard key={fixture.id} match={fixture} selectedTeamId={clubId} status="Kommende" compact/>):
                <p className="text-sm text-slate-600">Lodtrækningen sker, når den foregående runde er afsluttet.</p>}
          </div>
        </details>;
      })}
    </>}
  </section>;
}
