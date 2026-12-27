import MatchSpeedControl from './MatchSpeedControl';
import { getLiveMatchTick, MATCH_CLOCK_POLL_MS } from '../lib/matchClock';
import TacticsPanel, { RecordedTactics } from './TacticsPanel';
import { FORMATIONS, FORMATION_DEFINITIONS, FIT_LABELS, getFormationSlots, getPositionFit, recommendLineup, type Formation } from '../lib/formations';
import { MAX_CAREER_SEASONS } from '../lib/career';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { canChangeTactics, getActiveMatchPlayers, hasPlayableStartingLineup, getCurrentWeekMatch, getCurrentCupRecord, getUpcomingCupFixture, getPendingPenaltyKicks, useGame } from '../context/GameContext';
import { CUP_WIN_PRIZES, CUP_FINALIST_PRIZE } from '../lib/cupEconomy';
import { CUP_ROUND_NAMES, roundForWeek } from '../data/cup';
import CupOverview, { CupResult } from './CupOverview';
import { PenaltyShootout } from './PenaltyShootout';
import { MIN_MATCH_SQUAD_SIZE } from '../types/squads';
import {
  calculateSquadStrength,
  getMatchPerformanceRating,
  ROLE_LABELS,
} from '../data/players';
import {
  MATCH_TIMELINE,
  getAvailableSeasons,
  getLivePhase,
  getSeasonFixtures,
  getSeasonMatches,
  type LeagueMatchRecord,
  type MatchDetails,
  type MatchEvent,
  type LiveMatchPhase,
} from '../data/leagues';
import MatchScoreboard from './MatchScoreboard';
import RoundOverview, { RoundResultsList } from './RoundOverview';
import { formatCurrency } from '../lib/economy';
import { getCoachBoostPercent, getCoachMatchBonus } from '../lib/coaches';
import { getWeekForecast } from '../lib/economyPreview';
import { getMatchDayStage } from '../lib/matchDay';


interface PlayedMatchSummary {
  id: string;
  result: 'WIN' | 'DRAW' | 'LOSS';
  userGoals: number;
  opponentGoals: number;
  week: number;
  record: LeagueMatchRecord;
  details?: MatchDetails;
}

// Keep the stored score, statistics and report in home/away order; use the
// manager's perspective only to calculate win/draw/loss and totals.
export const summarizeUserMatch = (record: LeagueMatchRecord, selectedTeamId: string): PlayedMatchSummary => {
  const isHome = record.homeTeamId === selectedTeamId;
  const userGoals = isHome ? record.homeGoals : record.awayGoals;
  const opponentGoals = isHome ? record.awayGoals : record.homeGoals;
  return {
    id: record.fixtureId, week: record.week, record, details: record.details,
    userGoals, opponentGoals,
    result: userGoals > opponentGoals ? 'WIN' : userGoals < opponentGoals ? 'LOSS' : 'DRAW',
  };
};

export const getRecommendedLineup = recommendLineup;

const getPhaseLabel = (phase: LiveMatchPhase, pauseMinute: number, halftimeMinutes: number) => {
  switch (phase) {
    case 'PRE_MATCH':
      return 'Før kamp';
    case 'FIRST_HALF':
      return '1. halvleg';
    case 'HALFTIME':
      return `Pause ${pauseMinute}/${halftimeMinutes} min`;
    case 'SECOND_HALF':
      return '2. halvleg';
    case 'FULL_TIME':
      return 'Kampen er slut';
    default:
      return '';
  }
};

const getVisibleEvents = (
  events: MatchEvent[],
  phase: LiveMatchPhase,
  minute: number,
): MatchEvent[] =>
  events.filter(event => {
    if (phase === 'PRE_MATCH') {
      return false;
    }

    if (phase === 'FIRST_HALF') {
      return event.phase === 'FIRST_HALF' && event.minute <= minute;
    }

    if (phase === 'HALFTIME') {
      return event.phase === 'FIRST_HALF' || event.phase === 'HALFTIME';
    }

    if (phase === 'SECOND_HALF') {
      return event.phase === 'FIRST_HALF' || event.phase === 'HALFTIME' || (event.phase === 'SECOND_HALF' && event.minute <= minute);
    }

    return true;
  });

const getCurrentScore = (visibleEvents: MatchEvent[]) => {
  const latestEvent = visibleEvents[visibleEvents.length - 1];
  return {
    homeGoals: latestEvent?.homeGoals ?? 0,
    awayGoals: latestEvent?.awayGoals ?? 0,
  };
};

const countEvents = (
  events: MatchEvent[],
  type: 'chance' | 'goal' | 'yellow_card' | 'red_card',
  team: 'home' | 'away',
) => events.filter(event => event.team === team && event.type === type).length;

const StatCard = ({ label, homeValue, awayValue }: { label: string; homeValue: string | number; awayValue: string | number }) => (
  <div aria-label={`${label}: hjemme ${homeValue}, ude ${awayValue}`} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-center">
    <p className="text-xs uppercase tracking-wide text-gray-500">{label}</p>
    <div className="mt-1 flex items-center justify-between gap-4">
      <span className="text-lg font-bold text-blue-700">{homeValue}</span>
      <span className="text-sm font-semibold text-gray-400">vs</span>
      <span className="text-lg font-bold text-green-700">{awayValue}</span>
    </div>
  </div>
);

export const MatchDetailsPanel = ({
  details,
  homeLabel,
  awayLabel,
  compact = false,
}: {
  details?: MatchDetails;
  homeLabel: string;
  awayLabel: string;
  compact?: boolean;
}) => {
  if (!details) {
    return (
      <div className="mt-4 rounded-lg border border-dashed border-gray-300 bg-gray-50 p-4 text-sm text-gray-600">
        Kampen blev spillet før den udvidede live-afvikling og har derfor ikke et detaljeret referat.
      </div>
    );
  }

  return (
    <div className={`mt-4 space-y-4 ${compact ? '' : 'rounded-xl border border-gray-200 bg-gray-50 p-4'}`}>
      <div>
        <h4 className="text-lg font-bold text-gray-900">Kampreferat</h4>
        <p className="mt-1 text-sm text-gray-700">{details.report.summary}</p>
      </div>

      <div className="flex items-start justify-between gap-4 text-xs font-semibold text-slate-600">
        <span>Hjemme: {homeLabel}</span><span className="text-right">Ude: {awayLabel}</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <StatCard label="Chancer" homeValue={details.stats.chancesHome} awayValue={details.stats.chancesAway} />
        <StatCard
          label="Boldbesiddelse"
          homeValue={`${details.stats.possessionHome}%`}
          awayValue={`${details.stats.possessionAway}%`}
        />
        <StatCard label="Gule kort" homeValue={details.stats.yellowCardsHome} awayValue={details.stats.yellowCardsAway} />
        <StatCard label="Røde kort" homeValue={details.stats.redCardsHome} awayValue={details.stats.redCardsAway} />
      </div>

      <details>
        <summary className="cursor-pointer rounded py-1 font-semibold text-purple-700 focus-visible:ring-2 focus-visible:ring-purple-500">Vis kronologi</summary>
        <ol className="mt-2 space-y-2 text-sm text-gray-700">
          {details.report.highlights.map((entry, index) => (
            <li key={`${entry}-${index}`} className="rounded border border-gray-200 bg-white px-3 py-2">
              {entry}
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
};

const MatchView: React.FC = () => {
  const { gameState, handleNextWeek, startMatch, setStartingLineup, setFormation, choosePenaltyZone } = useGame();
  const [activeTab, setActiveTab] = useState<'upcoming' | 'history' | 'cup'>('upcoming');
  const [historySeason, setHistorySeason] = useState(gameState.season);
  const [historyScope, setHistoryScope] = useState<'mine' | 'all' | 'timeline'>('timeline');
  const [clock, setClock] = useState(() => Date.now());
  const [expandedHistoryMatchId, setExpandedHistoryMatchId] = useState<string | null>(null);
  const selectedClub = gameState.selectedClub;
  const fixtures = useMemo(() => getSeasonFixtures(selectedClub, gameState.leagueMembership), [selectedClub, gameState.leagueMembership]);
  const seasonMatches = useMemo(
    () => getSeasonMatches(gameState.leagueMatches, gameState.season),
    [gameState.leagueMatches, gameState.season],
  );
  const availableSeasons = useMemo(
    () => getAvailableSeasons(gameState.season, gameState.seasonHistory),
    [gameState.season, gameState.seasonHistory],
  );
  const historyMatches = useMemo(
    () => getSeasonMatches(gameState.leagueMatches, historySeason),
    [gameState.leagueMatches, historySeason],
  );
  const chronologicalMatches = useMemo(() => {
    const league = historyMatches.filter(match => match.isUserMatch).map(match => ({...match, competition: 'Liga' as const, roundName: ''}));
    const cup = gameState.cupSeasons.filter(entry => entry.season === historySeason)
      .flatMap(entry => entry.matches.filter(match => match.isUserMatch)
        .map(match => ({...match, competition: 'Pokal' as const, roundName: CUP_ROUND_NAMES[match.round] ?? 'Pokalrunde'})));
    return [...league, ...cup].sort((a,b) => a.week-b.week || (a.competition===b.competition?0:a.competition==='Liga'?-1:1) || a.fixtureId.localeCompare(b.fixtureId));
  }, [historyMatches, historySeason, gameState.cupSeasons]);
  const historyArchive = gameState.seasonHistory.find(entry => entry.season === historySeason) ?? null;
  const currentSeasonPlayedCount = useMemo(
    () => seasonMatches.filter(match => match.isUserMatch).length,
    [seasonMatches],
  );

  useEffect(() => {
    setHistorySeason(gameState.season);
  }, [gameState.season]);

  useEffect(() => {
    setExpandedHistoryMatchId(null);
  }, [historySeason]);
  const playedFixtureIds = useMemo(
    () => new Set(seasonMatches.filter(match => match.isUserMatch).map(match => match.fixtureId)),
    [seasonMatches],
  );
  const pending = gameState.pendingMatch;
  const currentWeekRecord = getCurrentWeekMatch(gameState);
  const currentMatch = fixtures.find(fixture => fixture.week === gameState.week) ?? null;
  const pendingRecord = pending?.records.find(record => record.isUserMatch);
  const liveMatch = pendingRecord?.details ? { ...pendingRecord, details: pendingRecord.details } : null;
  const isMatchPlaying = Boolean(pending);
  const weekProcessed = gameState.economy.lastProcessedWeekKey === `${gameState.season}-${gameState.week}`;
  const matchResult = currentWeekRecord && currentMatch && selectedClub && !weekProcessed
    ? summarizeUserMatch(currentWeekRecord, selectedClub.id)
    : null;
  const cupFixture=getUpcomingCupFixture(gameState);
  const cupRecord=getCurrentCupRecord(gameState);
  const cupReady=!!matchResult&&!!cupFixture&&!isMatchPlaying;
  const setupFixture=cupReady?cupFixture:currentMatch;
  const canPrepareMatch=canChangeTactics(gameState);
  const weekForecast = matchResult && !isMatchPlaying ? getWeekForecast(gameState) : null;
  const upcomingMatches = currentMatch && !playedFixtureIds.has(currentMatch.id) && !weekProcessed
    ? [currentMatch] : [];

  const playedMatches = useMemo<PlayedMatchSummary[]>(
    () => selectedClub ? historyMatches
      .filter(match => match.isUserMatch)
      .map(match => summarizeUserMatch(match, selectedClub.id))
      .sort((a, b) => b.week - a.week) : [],
    [historyMatches, selectedClub],
  );
  const historyRecord = useMemo(
    () => playedMatches.reduce(
      (acc, match) => ({
        won: acc.won + (match.result === 'WIN' ? 1 : 0),
        drawn: acc.drawn + (match.result === 'DRAW' ? 1 : 0),
        lost: acc.lost + (match.result === 'LOSS' ? 1 : 0),
        goalsFor: acc.goalsFor + match.userGoals,
        goalsAgainst: acc.goalsAgainst + match.opponentGoals,
      }),
      { won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0 },
    ),
    [playedMatches],
  );
  const historyRounds = useMemo(() => {
    const rounds = new Map<number, LeagueMatchRecord[]>();
    historyMatches.forEach(match => {
      rounds.set(match.week, [...(rounds.get(match.week) ?? []), match]);
    });
    return Array.from(rounds.entries())
      .sort(([weekA], [weekB]) => weekB - weekA)
      .map(([week, matches]) => ({
        week,
        matches: [...matches].sort((a, b) => Number(b.isUserMatch) - Number(a.isUserMatch)),
      }));
  }, [historyMatches]);
  const isSeasonComplete = fixtures.length > 0 && playedFixtureIds.size >= fixtures.length;
  const squadPlayers = Object.values(gameState.squad.players);
  const matchSquad = useMemo(
    () => getActiveMatchPlayers(gameState),
    [gameState.startingLineup, gameState.squad.players],
  );
  const matchSquadSize = matchSquad.length;
  const lineupValid = hasPlayableStartingLineup(gameState);
  const [squadWarning,setSquadWarning]=useState<'yellow'|'red'|null>(null);
  const warningLevel = matchSquadSize >= 11 ? null : matchSquadSize >= 8 ? 'yellow' : matchSquadSize >= 4 ? 'red' : null;
  const previousWarningLevel=useRef<string|null>(null);
  useEffect(()=>{
    if (previousWarningLevel.current === warningLevel) return;
    previousWarningLevel.current=warningLevel;
    setSquadWarning(warningLevel);
    if (!warningLevel) return;
    const timer=window.setTimeout(()=>setSquadWarning(null),2000);
    return ()=>window.clearTimeout(timer);
  },[warningLevel]);
  const formation=gameState.formation;
  const formationSlots=getFormationSlots(formation);
  const usedLineup = new Set<string>();
  const occupiedPositions = new Set(formationSlots.flatMap((slot, index) => {
    const id = gameState.startingLineup[index];
    if (!id || gameState.squad.players[id]?.id !== id || usedLineup.has(id)) return [];
    usedLineup.add(id); return [slot.position];
  }));
  const missingChains = (['GK','DF','MF','FW'] as const).filter(pos => !occupiedPositions.has(pos));
  const chainNames = { GK:'målmand', DF:'forsvar', MF:'midtbane', FW:'angreb' };
  const lineupIssue = [
    ...(matchSquadSize < MIN_MATCH_SQUAD_SIZE ? [`mindst ${MIN_MATCH_SQUAD_SIZE} spillere`] : []),
    ...(missingChains.length ? [`udfyld ${missingChains.map(pos=>chainNames[pos]).join(', ')}`] : []),
  ].join(' · ');
  const [formationError,setFormationError]=useState<string|null>(null);
  const [lineupEditorOpen,setLineupEditorOpen]=useState(!lineupValid);
  const [focusSlot,setFocusSlot]=useState<number|null>(null);
  const [startError,setStartError]=useState<string|null>(null);
  const roundHeadingRef=useRef<HTMLHeadingElement>(null);
  const liveMatchHeadingRef=useRef<HTMLHeadingElement>(null);
  const scrollToLiveOnStartRef=useRef(false);
  const stage=useMemo(()=>getMatchDayStage(gameState),[gameState]);
  const phaseKey=`${gameState.season}-${gameState.week}-${pending ? pending.shootout ? 'penalties' : 'live' : cupReady ? 'cup' : matchResult ? 'result' : 'league'}`;
  const previousPhase=useRef(phaseKey);
  useEffect(()=>{
    if(previousPhase.current===phaseKey) return;
    previousPhase.current=phaseKey;
    setStartError(null);
    setLineupEditorOpen(!lineupValid);
    // Don't pull managers out of history or the cup overview when a match ends.
    if(activeTab==='upcoming') {
      roundHeadingRef.current?.focus({preventScroll:true});
      roundHeadingRef.current?.scrollIntoView({block:'start',behavior:'instant'});
    }
  },[phaseKey,activeTab,matchSquadSize,lineupValid]);
  useEffect(()=>{
    if(focusSlot===null || !lineupEditorOpen) return;
    document.getElementById(`lineup-slot-${focusSlot}`)?.focus();
    setFocusSlot(null);
  },[focusSlot,lineupEditorOpen]);
  const jumpTo=(id:string)=>{
    const target=document.getElementById(id);
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:'start',behavior:'instant'});
  };
  const handleStart=(fixtureId:string)=>{
    const started=startMatch(fixtureId);
    scrollToLiveOnStartRef.current=started;
    setStartError(started?null:'Kampen kunne ikke startes. Kontrollér startopstillingen og den aktuelle uge.');
  };
  useEffect(()=>{
    if(!isMatchPlaying || pending?.shootout || !scrollToLiveOnStartRef.current) return;
    scrollToLiveOnStartRef.current=false;
    requestAnimationFrame(()=>{
      liveMatchHeadingRef.current?.focus({preventScroll:true});
      liveMatchHeadingRef.current?.scrollIntoView({block:'start',behavior:'smooth'});
    });
  },[isMatchPlaying,pending?.shootout]);
  const squadStrength = useMemo(
    () => calculateSquadStrength(matchSquad),
    [matchSquad],
  );
  const coachBonus = getCoachMatchBonus(getMatchPerformanceRating(squadStrength, false), gameState.coachLevel);
  useEffect(() => {
    if (!pending||pending.shootout) return undefined;
    setClock(Date.now());
    const timer = window.setInterval(() => {
      const now=Date.now();
      // Poll fast enough for ×5, but only redraw when a simulated minute changes.
      setClock(previous=>getLiveMatchTick(pending,now)>getLiveMatchTick(pending,previous)?now:previous);
    }, MATCH_CLOCK_POLL_MS);
    return () => window.clearInterval(timer);
  }, [pending]);
  const liveTick = pending ? getLiveMatchTick(pending,clock) : 0;

  const livePhase = liveMatch ? getLivePhase(liveTick, liveMatch.details.timeline) : null;
  const liveEvents = liveMatch && livePhase
    ? getVisibleEvents(liveMatch.details.events, livePhase.phase, livePhase.minute)
    : [];
  const liveScore = getCurrentScore(liveEvents);
  const liveProgress = liveMatch
    ? Math.min(
      1,
      liveTick / (liveMatch.details.timeline.firstHalfMinutes + liveMatch.details.timeline.halftimeMinutes + liveMatch.details.timeline.secondHalfMinutes),
    )
    : 0;
  const liveStats = liveMatch
    ? {
      chancesHome: countEvents(liveEvents, 'chance', 'home') + countEvents(liveEvents, 'goal', 'home'),
      chancesAway: countEvents(liveEvents, 'chance', 'away') + countEvents(liveEvents, 'goal', 'away'),
      yellowCardsHome: countEvents(liveEvents, 'yellow_card', 'home'),
      yellowCardsAway: countEvents(liveEvents, 'yellow_card', 'away'),
      redCardsHome: countEvents(liveEvents, 'red_card', 'home'),
      redCardsAway: countEvents(liveEvents, 'red_card', 'away'),
      possessionHome: Math.round(50 + (liveMatch.details.stats.possessionHome - 50) * liveProgress),
    }
    : null;

  const updateLineupSlot = (slotIndex: number, playerId: string) => {
    const nextLineup = [...gameState.startingLineup];
    nextLineup[slotIndex] = playerId;
    setStartingLineup(nextLineup);
  };

  return (
    <div className="max-w-6xl mx-auto sm:p-4">
      <h1 className="text-3xl font-bold mb-6">Kampe</h1>
      {squadWarning && <div role="status" aria-live="polite" className={`mb-4 rounded-lg border p-3 text-sm font-semibold ${squadWarning==='red'?'border-red-400 bg-red-50 text-red-800':'border-amber-400 bg-amber-50 text-amber-900'}`}>{squadWarning==='red'?'Advarsel: Du stiller med færre end 8 spillere.':'Advarsel: Du stiller med færre end 11 spillere.'} Kampstyrken reduceres.</div>}

      <div>
        <div className="bg-purple-50 border-l-4 border-purple-500 p-4 mb-6 rounded">
          <p className="text-lg font-semibold">Samlet Holdstyrke: <span className="text-purple-600">{squadStrength.overall}</span></p>
          <p className="text-sm text-gray-600">{selectedClub?.league} • Sæson {gameState.season} • Uge {gameState.week}</p>
          <p className="mt-1 text-sm text-gray-700">
            Kamptrup: {matchSquad.length} spillere
            {!lineupValid ? ` • Kampkrav: ${lineupIssue}` : ''}
          </p>
          {canPrepareMatch && (
            <p className="mt-2 text-sm font-semibold text-purple-800">
              {gameState.coachLevel > 0
                ? `Cheftræner: ${'★'.repeat(gameState.coachLevel)} · +${getCoachBoostPercent(gameState.coachLevel)}% kampboost (+${coachBonus.toLocaleString('da-DK', { maximumFractionDigits: 2 })} ratingpoint for nuværende opstilling)`
                : 'Ingen cheftræner · ansæt en under Klub.'}
            </p>
          )}
          <p className="mt-2 text-sm text-gray-700">Kampformat: 1. halvleg 0–{MATCH_TIMELINE.firstHalfMinutes} min • {MATCH_TIMELINE.halftimeMinutes} minutters pause • 2. halvleg {MATCH_TIMELINE.firstHalfMinutes}–{MATCH_TIMELINE.firstHalfMinutes + MATCH_TIMELINE.secondHalfMinutes} min.</p>
          <div className="mt-3 grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
            <div className="rounded bg-white/70 px-3 py-2">Målmand: <span className="font-bold">{squadStrength.goalkeeping}</span></div>
            <div className="rounded bg-white/70 px-3 py-2">Forsvar: <span className="font-bold">{squadStrength.defense}</span></div>
            <div className="rounded bg-white/70 px-3 py-2">Midtbane: <span className="font-bold">{squadStrength.midfield}</span></div>
            <div className="rounded bg-white/70 px-3 py-2">Angreb: <span className="font-bold">{squadStrength.attack}</span></div>
          </div>
        </div>

        <div role="tablist" aria-label="Kampe" className="flex flex-wrap gap-1 mb-6 border-b">
          <button
            type="button"
            role="tab"
            id="matches-upcoming-tab"
            aria-selected={activeTab === 'upcoming'}
            aria-controls="matches-upcoming-panel"
            onClick={() => setActiveTab('upcoming')}
            className={`px-4 py-2 font-semibold border-b-2 ${
              activeTab === 'upcoming'
                ? 'border-purple-600 text-purple-600'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            Kommende Kampe
          </button>
          <button
            type="button"
            role="tab"
            id="matches-history-tab"
            aria-selected={activeTab === 'history'}
            aria-controls="matches-history-panel"
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2 font-semibold border-b-2 ${
              activeTab === 'history'
                ? 'border-purple-600 text-purple-600'
                : 'border-transparent text-gray-600 hover:text-gray-900'
            }`}
          >
            Kamp Historie ({currentSeasonPlayedCount})
          </button>
          <button type="button" role="tab" id="matches-cup-tab" aria-selected={activeTab==='cup'} aria-controls="matches-cup-panel"
            onClick={()=>setActiveTab('cup')} className={`px-4 py-2 font-semibold border-b-2 ${activeTab==='cup'?'border-purple-600 text-purple-600':'border-transparent text-gray-600 hover:text-gray-900'}`}>
            Pokal
          </button>
        </div>
        {activeTab==='cup'&&<div role="tabpanel" id="matches-cup-panel" aria-labelledby="matches-cup-tab"><CupOverview key={gameState.season} cups={gameState.cupSeasons} season={gameState.season} clubId={selectedClub?.id??''}/></div>}

        {activeTab === 'upcoming'  && (
          <div role="tabpanel" id="matches-upcoming-panel" aria-labelledby="matches-upcoming-tab" tabIndex={0}>
            <h2 ref={roundHeadingRef} tabIndex={-1} className="text-2xl font-bold mb-4 scroll-mt-3 focus:outline-none">{pending?.competition==='cup'||cupReady?`Pokal · ${CUP_ROUND_NAMES[roundForWeek(gameState.week)]}`:isMatchPlaying ? `Runde ${gameState.week} · live` : matchResult ? `Runde ${gameState.week} · afsluttet` : `Runde ${gameState.week} · næste kamp`}</h2>

            {canPrepareMatch && setupFixture && (
              <div className="mb-4 rounded-lg border border-purple-200 bg-purple-50 p-3">
                <p className="font-semibold text-purple-950">{cupReady?'Pokal':'Liga'} · {setupFixture.isHome?'Hjemme':'Ude'} mod {setupFixture.opponent}</p>
                <div className="mt-2 flex flex-wrap gap-2" aria-label="Kampforberedelse">
                  <button type="button" className="min-h-11 rounded border border-purple-300 bg-white px-3 py-2 text-sm font-semibold text-purple-800" onClick={()=>jumpTo('starting-lineup-heading')}>Formation og spillere</button>
                  {matchSquadSize>=MIN_MATCH_SQUAD_SIZE && <>
                    <button type="button" className="min-h-11 rounded border border-purple-300 bg-white px-3 py-2 text-sm font-semibold text-purple-800" onClick={()=>jumpTo('tactics-heading')}>Taktik og chancer</button>
                    <button type="button" className="min-h-11 rounded bg-purple-700 px-3 py-2 text-sm font-semibold text-white" onClick={()=>jumpTo('match-kickoff-heading')}>Gå til kampstart</button>
                  </>}
                </div>
                {(stage==='lineup'||stage==='cup-lineup')&&<p className="mt-2 text-sm text-purple-900">Vælg formation og mindst {MIN_MATCH_SQUAD_SIZE} spillere fordelt på alle fire taktiske kæder.</p>}
              </div>
            )}
            {stage==='settlement' && <button type="button" onClick={()=>jumpTo('week-settlement-heading')}
              className="mb-4 min-h-11 rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white">Gå til ugeafregning</button>}
            {stage==='penalties' && <button type="button" onClick={()=>jumpTo('penalty-title')}
              className="mb-4 min-h-11 rounded bg-emerald-700 px-4 py-2 text-sm font-semibold text-white">Gå til straffespark</button>}

            {canPrepareMatch && selectedClub && (
              <section aria-labelledby="starting-lineup-heading" className="mb-6 rounded-lg border border-gray-200 bg-white p-4">
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <h3 id="starting-lineup-heading" tabIndex={-1} className="scroll-mt-3 text-xl font-bold focus:outline-none">Startopstilling · {formation}</h3>
                  <p className="text-sm text-gray-600">Valgt: {matchSquadSize}/11 · mindst {MIN_MATCH_SQUAD_SIZE} for at spille</p>
                </div>
                <div className="mb-4 flex flex-wrap items-end gap-3">
                  <label className="w-full min-w-0 text-sm font-medium text-gray-700 sm:w-auto sm:flex-1">
                    Formation
                    <select value={formation} onChange={event=>setFormationError(setFormation(event.target.value as Formation))}
                      className="mt-1 block w-full rounded border border-gray-300 bg-white px-3 py-2">
                      {FORMATIONS.map(value=><option key={value} value={value}>{value}{value==='4-1-2-1-2'?' (diamant)':''}</option>)}
                    </select>
                  </label>
                  <button type="button" className="min-h-11 rounded border border-purple-300 px-3 py-2 text-sm font-semibold text-purple-800 hover:bg-purple-50"
                    onClick={()=>setStartingLineup(getRecommendedLineup(squadPlayers,formation))}>Anbefal startopstilling</button>
                  <button type="button" className="min-h-11 rounded border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50" onClick={()=>{setStartingLineup([]);setLineupEditorOpen(true);}}>Ryd opstilling</button>
                </div>
                {formationError&&<p role="alert" className="mb-2 text-sm text-red-700">{formationError}</p>}
                <p className="mb-3 text-sm text-gray-600">{FORMATION_DEFINITIONS[formation].description} Ved formationsskift fordeles de allerede valgte spillere på de nye pladser. Du kan derefter ændre dem enkeltvis.</p>
                <div className="mb-4 rounded-lg border border-emerald-700 bg-emerald-800 p-3 text-white" aria-label={`Formation på banen: ${formation}`}>
                  <div className="flex flex-col-reverse gap-3 rounded border border-white/50 px-1 py-3">
                    {FORMATION_DEFINITIONS[formation].rows.map((row,rowIndex)=><div className="flex justify-around gap-1" key={rowIndex}>
                      {row.map((slot,slotIndex)=>{
                        const index=FORMATION_DEFINITIONS[formation].rows.slice(0,rowIndex).reduce((sum,line)=>sum+line.length,0)+slotIndex;
                        const player=gameState.squad.players[gameState.startingLineup[index]];
                        return <button key={index} type="button" className="min-w-0 flex-1 rounded py-1 text-center hover:bg-white/15 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white" title={slot.label}
                          aria-label={`Vælg ${slot.label}: ${player?.name??'Ledig'}`} onClick={()=>{setLineupEditorOpen(true);setFocusSlot(index);}}>
                          <span className={`mx-auto flex h-8 w-8 items-center justify-center rounded-full text-[10px] font-bold ${player?'bg-white text-emerald-900':'border border-dashed border-white/70 text-white'}`}>{slot.position}</span>
                          <span className="mt-1 block truncate text-[11px] leading-tight">{player?player.name.split(' ').slice(-1)[0]:'Ledig'}</span>
                        </button>;
                      })}
                    </div>)}
                  </div>
                </div>
                <button type="button" aria-expanded={lineupEditorOpen} aria-controls="lineup-player-editor" onClick={()=>setLineupEditorOpen(open=>!open)}
                  className="mb-2 min-h-11 w-full rounded border border-gray-300 px-3 py-2 text-left font-semibold text-gray-800 hover:bg-gray-50">
                  {lineupEditorOpen?'Skjul valg af spillere på pladserne':'Vælg spillere på pladserne'} ({matchSquadSize}/11)
                </button>
                <div id="lineup-player-editor" hidden={!lineupEditorOpen} className={lineupEditorOpen?'grid gap-3 sm:grid-cols-2 lg:grid-cols-3':'hidden'}>
                  {formationSlots.map((slot, index) => {
                    const selectedId = gameState.startingLineup[index] ?? '';
                    const selectedIds = new Set(gameState.startingLineup.filter(Boolean));
                    const fitOrder=['primary','secondary','position','out-of-position'];
                    const availablePlayers = squadPlayers.filter(player =>
                      player.id === selectedId || !selectedIds.has(player.id),
                    ).sort((a,b)=>fitOrder.indexOf(getPositionFit(a,slot))-fitOrder.indexOf(getPositionFit(b,slot))||b.asi-a.asi);

                    return (
                      <label key={index} className="min-w-0 text-sm font-medium text-gray-700">
                        {slot.label}
                        <select
                          id={`lineup-slot-${index}`}
                          aria-label={slot.label}
                          value={selectedId}
                          disabled={isMatchPlaying}
                          onChange={event => updateLineupSlot(index, event.target.value)}
                          className="mt-1 block min-h-11 w-full min-w-0 rounded border border-gray-300 bg-white px-2 py-2 text-base"
                        >
                          <option value="">Ikke valgt</option>
                          {availablePlayers.map(player => (
                            <option key={player.id} value={player.id}>{player.name} · {ROLE_LABELS[player.primaryRole]} · {player.asi} ASI · {FIT_LABELS[getPositionFit(player,slot)]}</option>
                          ))}
                        </select>
                        {selectedId&&gameState.squad.players[selectedId]&&<span className={`mt-1 block text-xs ${getPositionFit(gameState.squad.players[selectedId],slot)==='out-of-position'?'text-red-700':'text-gray-600'}`}>
                          {FIT_LABELS[getPositionFit(gameState.squad.players[selectedId],slot)]}
                        </span>}
                      </label>
                    );
                  })}
                </div>
                {!lineupValid && (
                  <p role="status" className="mt-3 text-sm font-medium text-red-700">
                    Kampkrav: {lineupIssue}.
                  </p>
                )}
              </section>
            )}

            {canPrepareMatch && setupFixture && (
              <TacticsPanel fixture={setupFixture} lineupSize={matchSquadSize} />
            )}

            {cupReady&&selectedClub&&cupFixture&&<section className="mb-6 rounded-lg border-2 border-amber-400 bg-amber-50 p-4">
              <h3 id="match-kickoff-heading" tabIndex={-1} className="mb-3 scroll-mt-3 text-xl font-bold focus:outline-none">Pokal · {CUP_ROUND_NAMES[roundForWeek(gameState.week)]}</h3>
              <MatchScoreboard match={cupFixture.isHome
                ?{homeTeamId:selectedClub.id,homeTeamName:selectedClub.name,awayTeamId:cupFixture.opponentId,awayTeamName:cupFixture.opponent}
                :{homeTeamId:cupFixture.opponentId,homeTeamName:cupFixture.opponent,awayTeamId:selectedClub.id,awayTeamName:selectedClub.name}}
                selectedTeamId={selectedClub.id} status="Kommende"/>
              <p className="my-3 text-sm text-slate-700">Uafgjort afgøres på straffespark. Pokalindtægter bogføres med den almindelige ugeafregning.</p>
              <p className="mb-3 text-sm text-slate-700">Præmie ved sejr: <strong>{formatCurrency(CUP_WIN_PRIZES[roundForWeek(gameState.week)])}</strong>{roundForWeek(gameState.week) === 5 && ` · Ved nederlag: ${formatCurrency(CUP_FINALIST_PRIZE)}`}. {cupFixture.isHome ? 'Billetindtægt fra hjemmekampen (150 kr. pr. tilskuer).' : 'Ingen billetindtægt på udebane.'}</p>
              <MatchSpeedControl/>
              <button type="button" onClick={()=>handleStart(cupFixture.id)} disabled={!lineupValid}
                className="w-full rounded bg-purple-600 px-4 py-3 font-bold text-white disabled:bg-gray-300">Start pokalkamp</button>
              {startError&&<p role="alert" className="mt-2 text-sm text-red-700">{startError}</p>}
            </section>}

            {pending?.shootout&&selectedClub&&pendingRecord&&<div>
              <section className="mb-4 rounded-lg border border-slate-200 bg-white p-3">
                <h3 className="mb-2 font-bold">Del 1 · Pokalkamp afsluttet</h3>
                <MatchScoreboard match={pendingRecord} selectedTeamId={selectedClub.id} score={pendingRecord} status="90 min · Uafgjort" compact/>
                <p className="mt-2 text-sm text-slate-600">Resultatet efter ordinær spilletid er fastlagt. Vinderen findes nu i straffespillet.</p>
              </section>
              <PenaltyShootout clubName={selectedClub.name}
              opponentName={pendingRecord.homeTeamId===selectedClub.id?pendingRecord.awayTeamName:pendingRecord.homeTeamName}
              kicks={getPendingPenaltyKicks(pending)} onChoose={(zone,turn)=>choosePenaltyZone(zone,turn,pending.fixtureId)}/></div>}

            {matchResult && !isMatchPlaying && (
              <div className="bg-white border-2 border-green-500 rounded-lg p-3 sm:p-6 mb-6">
                <h3 className="text-2xl font-bold mb-4">Kamp Resultat · Liga</h3>
                <MatchScoreboard
                  match={matchResult.record}
                  selectedTeamId={selectedClub?.id ?? ''}
                  score={matchResult.record}
                  status="Slut"
                />

                <RecordedTactics tactics={matchResult.record.tactics} />
                <div className="mt-4 mb-4 text-center">
                  {matchResult.result === 'WIN' && (
                    <span className="bg-green-100 text-green-800 inline-block text-sm font-bold px-3 py-2 rounded">
                      🏆 SEJR! +50 fans og bedre sponsorgrundlag
                    </span>
                  )}
                  {matchResult.result === 'DRAW' && (
                    <span className="bg-yellow-100 text-yellow-800 inline-block text-sm font-bold px-3 py-2 rounded">
                      ⚖️ UAFGJORT +10 fans og stabil sponsorværdi
                    </span>
                  )}
                  {matchResult.result === 'LOSS' && (
                    <span className="bg-red-100 text-red-800 inline-block text-sm font-bold px-3 py-2 rounded">
                      ❌ NEDERLAG -20 fans og lavere sponsorværdi
                    </span>
                  )}
                </div>

                <MatchDetailsPanel
                  details={matchResult.details}
                  homeLabel={matchResult.record.homeTeamName}
                  awayLabel={matchResult.record.awayTeamName}
                />

                {selectedClub && <RoundOverview club={selectedClub} season={gameState.season} week={gameState.week} matches={gameState.leagueMatches} membership={gameState.leagueMembership} />}

                {cupRecord&&selectedClub&&<section className="mt-5">
                  <h3 className="mb-2 text-lg font-bold">Pokal · {CUP_ROUND_NAMES[cupRecord.round]}</h3>
                  <CupResult record={cupRecord} clubId={selectedClub.id}/>
                  <MatchDetailsPanel details={cupRecord.details} homeLabel={cupRecord.homeTeamName} awayLabel={cupRecord.awayTeamName} compact/>
                </section>}
                {weekForecast && (
                  <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
                    <h4 id="week-settlement-heading" tabIndex={-1} className="scroll-mt-3 font-bold focus:outline-none">Ved ugeafregning</h4>
                    <dl className="mt-2 grid grid-cols-2 gap-2">
                      <div><dt className="text-slate-600">{weekForecast.isHome?'Ligabilletter (hjemme)':'Ligabilletter (ude)'}</dt><dd className="font-semibold">{formatCurrency(weekForecast.ticketRevenue)}</dd></div>
                      <div><dt className="text-slate-600">Medie- og TV-indtægter</dt><dd className="font-semibold">{formatCurrency(weekForecast.mediaIncome)}</dd></div>
                      {cupRecord && <><div><dt className="text-slate-600">Pokalbilletter</dt><dd className="font-semibold">{formatCurrency(weekForecast.cupTicketRevenue)}</dd></div>
                      <div><dt className="text-slate-600">Pokalpræmie</dt><dd className="font-semibold">{formatCurrency(weekForecast.cupPrizeIncome)}</dd></div></>}
                      <div><dt className="text-slate-600">Ugens netto</dt><dd className="font-bold">{formatCurrency(weekForecast.net, true)}</dd></div>
                      <div><dt className="text-slate-600">Kasse efter afregning</dt><dd className="font-bold">{formatCurrency(weekForecast.cashAfterSettlement)}</dd></div>
                      {weekForecast.principalRepayment > 0 && <div><dt className="text-slate-600">Afdrag</dt><dd className="font-semibold">{formatCurrency(weekForecast.principalRepayment)}</dd></div>}
                      {weekForecast.facilityMaintenance > 0 && <div><dt className="text-slate-600">Vedligeholdelse af sportsfaciliteter</dt><dd className="font-semibold">{formatCurrency(weekForecast.facilityMaintenance)}</dd></div>}
                      {weekForecast.academyCost > 0 && <div><dt className="text-slate-600">Ungdomsakademi</dt><dd className="font-semibold">{formatCurrency(weekForecast.academyCost)}</dd></div>}
                      {weekForecast.coachSalary > 0 && <div><dt className="text-slate-600">Trænerløn</dt><dd className="font-semibold">{formatCurrency(weekForecast.coachSalary)}</dd></div>}
                      {weekForecast.interestCost > 0 && <div><dt className="text-slate-600">Renter</dt><dd className="font-semibold">{formatCurrency(weekForecast.interestCost)}</dd></div>}
                    </dl>
                    {weekForecast.cashAfterSettlement < 0 && <p className="mt-2 font-semibold text-red-800">Prognosen viser negativ kasse. Se Økonomi inden afregning.</p>}
                  </div>
                )}
                <button
                  onClick={() => handleNextWeek(`${gameState.season}-${gameState.week}`)}
                  disabled={!!cupFixture}
                  className="mt-6 w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded transition disabled:bg-gray-300 disabled:text-gray-600"
                >
                  {cupFixture?'Spil pokalkampen først':isSeasonComplete && currentMatch?.week === fixtures[fixtures.length - 1]?.week ? (gameState.season === MAX_CAREER_SEASONS ? 'Afslut managerkarriere' : 'Start næste sæson') : 'Gå til næste uge'}
                </button>

              </div>
            )}

            {isMatchPlaying && !pending?.shootout && currentMatch && liveMatch && livePhase && liveStats && (
              <div className="bg-gradient-to-b from-green-100 to-green-50 rounded-lg p-3 sm:p-6 mb-6">
                <div className="flex flex-col gap-4">
                  <div className="flex-1">
                    <h3 ref={liveMatchHeadingRef} tabIndex={-1} className="text-2xl font-bold scroll-mt-3 focus:outline-none">⚽ Kamp i gang{pending?.competition==='cup'?' · Pokal (del 1)':''}</h3>
                    <RecordedTactics tactics={liveMatch.tactics} />
                    <MatchSpeedControl />
                    <p className="text-sm text-gray-600">Kampen fortsætter også, hvis du skifter fane. Tidslinjen følger {liveMatch.details.timeline.firstHalfMinutes} + {liveMatch.details.timeline.secondHalfMinutes} minutter med {liveMatch.details.timeline.halftimeMinutes} minutters pause.</p>
                    <div className="mt-4">
                      <MatchScoreboard
                        match={liveMatch}
                        selectedTeamId={selectedClub?.id ?? ''}
                        score={liveScore}
                        status={getPhaseLabel(livePhase.phase, livePhase.pauseMinute, liveMatch.details.timeline.halftimeMinutes)}
                        minute={livePhase.minute}
                      />
                    </div>
                  </div>

                  <div className="w-full space-y-3">
                    <div className="flex items-start justify-between gap-2 text-xs font-semibold text-slate-600">
                      <span>Hjemme: {liveMatch.homeTeamName}</span><span className="text-right">Ude: {liveMatch.awayTeamName}</span>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <StatCard label="Chancer" homeValue={liveStats.chancesHome} awayValue={liveStats.chancesAway} />
                      <StatCard label="Boldbesiddelse" homeValue={`${liveStats.possessionHome}%`} awayValue={`${100 - liveStats.possessionHome}%`} />
                      <StatCard label="Gule kort" homeValue={liveStats.yellowCardsHome} awayValue={liveStats.yellowCardsAway} />
                      <StatCard label="Røde kort" homeValue={liveStats.redCardsHome} awayValue={liveStats.redCardsAway} />
                    </div>
                  </div>
                </div>

                <div className="mt-6">
                  <h4 className="text-lg font-bold mb-3">Live-begivenheder</h4>
                  <div role="log" aria-label="Live-begivenheder" aria-live="polite" aria-relevant="additions" className="max-h-72 space-y-2 overflow-y-auto rounded-xl border border-green-200 bg-white/80 p-3">
                    {liveEvents.length === 0 ? (
                      <p className="text-sm text-gray-500">Dommeren fløjter op om et øjeblik...</p>
                    ) : (
                      [...liveEvents].reverse().map((event, index) => (
                        <div key={`${event.type}-${event.minute}-${index}`} className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm">
                          <div className="flex items-center justify-between gap-3">
                            <span className="font-semibold text-gray-900">{event.minute}'</span>
                            <span className="text-xs font-bold uppercase tracking-wide text-gray-500">
                              {event.phase === 'HALFTIME' ? 'Pause' : event.phase === 'SECOND_HALF' ? '2. halvleg' : event.phase === 'FULL_TIME' ? 'Slut' : '1. halvleg'}
                            </span>
                          </div>
                          <p className="mt-1 text-gray-700">{event.description}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {!isMatchPlaying && !matchResult && (
              <>
                {cupFixture&&<p className="mb-3 rounded bg-amber-50 p-3 text-sm font-semibold text-amber-900">Denne uge spiller du også pokal mod {cupFixture.opponent} efter ligakampen.</p>}
                {upcomingMatches.length === 0 ? (
                  <div className="rounded-lg border border-gray-200 bg-white p-6 text-center text-gray-600">
                    <p>{weekProcessed
                      ? 'Denne uge er allerede bogført. Spiltilstanden kan ikke fortsætte fra denne uge.'
                      : 'Ingen kommende kampe tilgængelige endnu.'}</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {upcomingMatches.map((match) => (
                      <div
                        key={match.id}
                        className="bg-white border border-gray-200 rounded-lg p-4 hover:shadow-md transition"
                      >
                        <h3 id="match-kickoff-heading" tabIndex={-1} className="mb-3 scroll-mt-3 text-xl font-bold focus:outline-none">Kampstart</h3>
                        {selectedClub && <MatchScoreboard
                          match={match.isHome
                            ? { homeTeamId: selectedClub.id, homeTeamName: selectedClub.name, awayTeamId: match.opponentId, awayTeamName: match.opponent }
                            : { homeTeamId: match.opponentId, homeTeamName: match.opponent, awayTeamId: selectedClub.id, awayTeamName: selectedClub.name }}
                          selectedTeamId={selectedClub.id}
                          status="Kommende"
                        />}
                        <p className="my-3 text-sm text-gray-600">Modstanderrating: {match.opponentRating.toFixed(1)} · {match.difficulty}</p>
                        <MatchSpeedControl />
                        <button
                          onClick={() => handleStart(match.id)}
                          disabled={isMatchPlaying || !lineupValid}
                          className="w-full bg-purple-600 hover:bg-purple-700 text-white font-bold py-2 px-4 rounded transition disabled:bg-gray-300 disabled:text-gray-500 disabled:cursor-not-allowed"
                        >
                          {!lineupValid ? 'Opstillingen er ikke kampberettiget' : 'Start Kamp'}
                        </button>
                        {startError&&<p role="alert" className="mt-2 text-sm text-red-700">{startError}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {activeTab === 'history' && (
          <div role="tabpanel" id="matches-history-panel" aria-labelledby="matches-history-tab" tabIndex={0}>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <h2 className="text-2xl font-bold">Kamp Historie</h2>
              <div className="flex flex-wrap items-center gap-3">
                <label className="text-sm text-gray-600 flex items-center gap-2">
                  Sæson
                  <select
                    value={historySeason}
                    onChange={event => setHistorySeason(Number(event.target.value))}
                    className="rounded border border-gray-300 bg-white px-2 py-1 text-gray-900"
                  >
                    {availableSeasons.map(season => (
                      <option key={season} value={season}>
                        Sæson {season}{season === gameState.season ? ' (aktuel)' : ''}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex rounded border border-gray-300 overflow-hidden text-sm">
                  <button type="button" onClick={() => setHistoryScope('timeline')}
                    aria-pressed={historyScope === 'timeline'}
                    className={`px-3 py-1 ${historyScope === 'timeline' ? 'bg-purple-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}>
                    Kronologi
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryScope('mine')}
                    className={`px-3 py-1 ${historyScope === 'mine' ? 'bg-purple-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
                  >
                    Mine kampe
                  </button>
                  <button
                    type="button"
                    onClick={() => setHistoryScope('all')}
                    className={`px-3 py-1 ${historyScope === 'all' ? 'bg-purple-600 text-white' : 'bg-white text-gray-700 hover:bg-gray-50'}`}
                  >
                    Alle ligakampe
                  </button>
                </div>
              </div>
            </div>

            {(playedMatches.length > 0 || historyArchive) && (
              <div className="mb-4 rounded bg-white border border-gray-200 px-4 py-3 text-sm text-gray-700 flex flex-wrap gap-x-6 gap-y-1">
                <span className="font-semibold">
                  Sæson {historySeason}{historyArchive ? ` • ${historyArchive.leagueName} • Afsluttet` : ' • I gang'}
                </span>
                {historyArchive?.finalPosition && (
                  <span>Slutplacering: <span className="font-bold">{historyArchive.finalPosition}.</span></span>
                )}
                <span>Kampe: <span className="font-bold">{playedMatches.length}</span></span>
                <span>V-U-T: <span className="font-bold">{historyRecord.won}-{historyRecord.drawn}-{historyRecord.lost}</span></span>
                <span>Mål: <span className="font-bold">{historyRecord.goalsFor}-{historyRecord.goalsAgainst}</span></span>
              </div>
            )}

            {historyScope === 'timeline' ? (
              chronologicalMatches.length === 0 ? (
                <p className="text-gray-500 text-center py-8">Ingen liga- eller pokalkampe i sæson {historySeason} endnu</p>
              ) : (
                <ol aria-label="Kronologisk kampoversigt" className="space-y-3">
                  {chronologicalMatches.map(match => (
                    <li key={match.fixtureId} className="rounded-lg border border-gray-200 bg-white p-4">
                      <p className="mb-2 text-sm font-semibold text-gray-600">Sæson {historySeason} · Uge {match.week} · {match.competition}{match.roundName ? ` · ${match.roundName}` : ''}</p>
                      <MatchScoreboard match={match} selectedTeamId={selectedClub?.id ?? ''} score={match} status="Slut" compact />
                      {'penalties' in match && match.penalties && <p className="mt-2 text-sm text-gray-600">Straffespark: {match.penalties.home}–{match.penalties.away}</p>}
                      <details className="mt-3"><summary className="cursor-pointer font-semibold text-purple-700">Vis kampreferat</summary>
                        <MatchDetailsPanel details={match.details} homeLabel={match.homeTeamName} awayLabel={match.awayTeamName} compact />
                      </details>
                    </li>
                  ))}
                </ol>
              )
            ) : historyScope === 'all' ? (
              historyRounds.length === 0 ? (
                <p className="text-gray-500 text-center py-8">Ingen kampe spillet i sæson {historySeason} endnu</p>
              ) : (
                <div className="space-y-4">
                  {historyRounds.map(round => (
                    <div key={round.week} className="bg-white border border-gray-200 rounded-lg overflow-hidden">
                      <p className="bg-gray-50 px-4 py-2 text-sm font-semibold text-gray-600">Sæson {historySeason} • Uge {round.week}</p>
                      <RoundResultsList matches={round.matches} selectedTeamId={selectedClub?.id ?? ''} />
                    </div>
                  ))}
                </div>
              )
            ) : playedMatches.length === 0 ? (
              <p className="text-gray-500 text-center py-8">Ingen kampe spillet i sæson {historySeason} endnu</p>
            ) : (
              <div className="space-y-3">
                {playedMatches.map((match) => (
                  <div
                    key={match.id}
                    className={`bg-white border-l-4 rounded-lg p-4 ${
                      match.result === 'WIN'
                        ? 'border-green-500 bg-green-50'
                        : match.result === 'LOSS'
                          ? 'border-red-500 bg-red-50'
                          : 'border-yellow-500 bg-yellow-50'
                    }`}
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm text-gray-600">Sæson {historySeason} • Uge {match.week}</p>
                      <p className={`text-sm font-bold ${match.result === 'WIN' ? 'text-green-700' : match.result === 'LOSS' ? 'text-red-700' : 'text-yellow-700'}`}>
                        {match.result === 'WIN' ? 'Sejr' : match.result === 'LOSS' ? 'Nederlag' : 'Uafgjort'}
                      </p>
                    </div>
                    <MatchScoreboard match={match.record} selectedTeamId={selectedClub?.id ?? ''} score={match.record} status="Slut" compact />
                    <RecordedTactics tactics={match.record.tactics} />
                    <button
                      type="button"
                      aria-expanded={expandedHistoryMatchId === match.id}
                      onClick={() => setExpandedHistoryMatchId(previous => previous === match.id ? null : match.id)}
                      className="mt-3 rounded bg-white px-4 py-2 text-sm font-bold text-purple-700 shadow-sm ring-1 ring-purple-200 transition hover:bg-purple-50"
                    >
                      {expandedHistoryMatchId === match.id ? 'Skjul referat' : 'Vis referat'}
                    </button>

                    {expandedHistoryMatchId === match.id && (
                      <MatchDetailsPanel
                        details={match.details}
                        homeLabel={match.record.homeTeamName}
                        awayLabel={match.record.awayTeamName}
                        compact
                      />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default MatchView;
