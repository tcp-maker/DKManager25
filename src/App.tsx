import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getCurrentWeekMatch, useGame, type GameState } from './context/GameContext';
import type { Club } from './types/clubs';
import type { StartMode } from './lib/startChoice';
import SelectStartView from './components/SelectStartView';
import { getCareerWeekIndex } from './lib/academyRules';
import CareerSummary from './components/CareerSummary';
import ManagerArchiveView from './components/ManagerArchiveView';
import SaveBackup from './components/SaveBackup';
import SeasonAccountsTable from './components/SeasonAccountsTable';
import { isCareerComplete, MAX_CAREER_SEASONS } from './lib/career';
import SelectTeamView from './components/SelectTeamView';
import ConfirmAction from './components/ConfirmAction';
import TransferMarketView from './components/TransferMarketView';
import MatchView from './components/MatchView';
import StadiumView from './components/StadiumView';
import TeamView from './components/TeamView';
import ClubView from './components/ClubView';
import EconomyView from './components/EconomyView';
import LeagueTableCard from './components/LeagueTableCard';
import LeagueTablesView from './components/LeagueTablesView';
import TeamBadge from './components/TeamBadge';
import SquadReadiness from './components/SquadReadiness';
import { calculateClubSolvency, calculateSquadValue, formatCurrency } from './lib/economy';
import { MIN_MATCH_SQUAD_SIZE } from './types/squads';
import { buildLeagueStandings } from './data/leagues';
import { getMovementLabel } from './data/promotion';
import { resolveAppView, type AppView } from './lib/navigation';
import { getMatchDayStage, MATCH_DAY_STATUS } from './lib/matchDay';

const resolveViewFromLocation = (): AppView => {
  if (typeof window === 'undefined') {
    return 'team';
  }

  return resolveAppView(window.location.hash, window.location.pathname);
};

const App: React.FC = () => {
  const { gameState, storageError, saveStatus, lastSavedAt, selectClub, restartCurrentClub, resetGame } = useGame();
  const [activeView, setActiveView] = useState<AppView>(resolveViewFromLocation);
  const [startChoice,setStartChoice] = useState<{club:Club;source:GameState;restart:boolean}|null>(null);
  const [isResetConfirmationOpen, setIsResetConfirmationOpen] = useState(false);
  const [isRestartConfirmationOpen, setIsRestartConfirmationOpen] = useState(false);
  const mainRef = useRef<HTMLElement | null>(null);
  const previousView = useRef(activeView);
  const startNewGameButtonRef = useRef<HTMLButtonElement | null>(null);

  const selectedClub = gameState.selectedClub;
  const isBankrupt = gameState.economy.isBankrupt;
  const careerComplete = isCareerComplete(gameState);
  const previousSeason = gameState.seasonHistory.find(entry => entry.season === gameState.season - 1);
  const divisionChanged = previousSeason?.nextLeagueName && previousSeason.leagueName !== previousSeason.nextLeagueName;
  const solvency = calculateClubSolvency(gameState.budget, calculateSquadValue(gameState.squad.players), gameState.economy.stadiumBookValue, gameState.economy.debt);
  const squadSize = Object.keys(gameState.squad.players).length;
  const isFirstMatch = gameState.season === 1 && gameState.week === 1;
  const matchDayStage = getMatchDayStage(gameState);
  const matchDayStatus = matchDayStage === 'unavailable' ? null : MATCH_DAY_STATUS[matchDayStage];
  const needsRecruitment = matchDayStage === 'recruit' || matchDayStage === 'cup-recruit';
  const showSquadReadiness = ((activeView === 'team' || activeView === 'transfers')
    && !gameState.pendingMatch && !getCurrentWeekMatch(gameState)
    && (isFirstMatch || squadSize < MIN_MATCH_SQUAD_SIZE))
    || (needsRecruitment && ['matches','team','transfers'].includes(activeView));
  const leagueTable = useMemo(
    () => buildLeagueStandings(selectedClub, gameState.season, gameState.leagueMatches, gameState.leagueMembership),
    [selectedClub, gameState.season, gameState.leagueMatches, gameState.leagueMembership],
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTypingField = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement;
      if (isTypingField || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) {
        return;
      }

      if (isBankrupt || careerComplete || startChoice) {
        return;
      }

      if (event.key === '1') {
        event.preventDefault();
        setActiveView('team');
        return;
      }

      if (event.key === '2') {
        event.preventDefault();
        setActiveView('transfers');
        return;
      }

      if (event.key === '3') {
        event.preventDefault();
        setActiveView('matches');
        return;
      }

      if (event.key === '4') {
        event.preventDefault();
        setActiveView('stadium');
        return;
      }

      if (event.key === '5') {
        event.preventDefault();
        setActiveView('club');
        return;
      }

      if (event.key === '6') {
        event.preventDefault();
        setActiveView('table');
        return;
      }

      if (event.key === '7') {
        event.preventDefault();
        setActiveView('economy');
        return;
      }

    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isBankrupt, careerComplete, startChoice]);

  useEffect(() => {
    if (!isBankrupt) {
      return;
    }

    setIsResetConfirmationOpen(false);
    setIsRestartConfirmationOpen(false);
    startNewGameButtonRef.current?.focus();
  }, [isBankrupt]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const expectedHash = `#${activeView}`;
    if (window.location.hash !== expectedHash) {
      window.history.replaceState(null, '', expectedHash);
    }
  }, [activeView]);

  useEffect(() => {
    const handleHashChange = () => {
      const view = resolveViewFromLocation();
      setActiveView(view);
      const expectedHash = `#${view}`;
      if (window.location.hash !== expectedHash) {
        window.history.replaceState(null, '', expectedHash);
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // A new main view should not inherit the previous view's scroll position.
  // Leave the initial load alone, including restoration of a saved career.
  useEffect(() => {
    if (previousView.current === activeView) return;
    previousView.current = activeView;
    setIsResetConfirmationOpen(false);
    setIsRestartConfirmationOpen(false);
    mainRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeView]);

  const renderMainView = () => {
    switch (activeView) {
      case 'team':
        return <TeamView />;
      case 'transfers':
        return <TransferMarketView />;
      case 'matches':
        return <MatchView />;
      case 'stadium':
        return <StadiumView />;
      case 'club':
        return <><ClubView />
          <ManagerArchiveView entries={gameState.managerArchive} />
          <details className="mt-6 rounded-lg border border-gray-200 bg-white p-4">
            <summary className="cursor-pointer rounded py-2 font-semibold text-gray-700 focus-visible:ring-2 focus-visible:ring-blue-600">Spilindstillinger</summary>
            <p className="mb-3 text-sm text-gray-600">Disse handlinger starter forfra. Afsluttede karrierer bevares i managerarkivet, mens en igangværende karriere ikke arkiveres.</p>
            <SaveBackup />
            <div className="grid gap-3 sm:grid-cols-2">
              <ConfirmAction
                label="Genstart klub" confirmLabel="Bekræft genstart"
                confirmMessage="Genstart bevarer din valgte klub, men nulstiller sæson, økonomi og trup. Du vælger derefter, om du selv køber spillere eller får en trup tildelt. Fortsæt?"
                onConfirm={handleStartNewGame} isOpen={isRestartConfirmationOpen} onOpenChange={setIsRestartConfirmationOpen}
                buttonClassName="bg-amber-700 hover:bg-amber-800 text-white" confirmButtonClassName="bg-amber-700 hover:bg-amber-800 text-white"
              />
              <ConfirmAction
                label="Nulstil spil" confirmLabel="Bekræft nulstilling"
                confirmMessage="Dette nulstiller den aktuelle klub og karriere. Tidligere arkiverede karrierer bevares. Fortsæt?"
                onConfirm={handleResetGame} isOpen={isResetConfirmationOpen} onOpenChange={setIsResetConfirmationOpen}
                buttonClassName="bg-red-700 hover:bg-red-800 text-white" confirmButtonClassName="bg-red-800 hover:bg-red-900 text-white"
              />
            </div>
          </details>
        </>;
      case 'economy':
        return <EconomyView />;
      case 'table':
        return <LeagueTablesView currentStandings={leagueTable} />;
      default:
        return <TeamView />;
    }
  };

  const handleResetGame = () => {
    resetGame();
    setActiveView('team');
    return null;
  };

  const handleStartNewGame = () => {
    if (!selectedClub) return 'Vælg først en klub.';
    setStartChoice({club:selectedClub,source:gameState,restart:true});
    return null;
  };

  const confirmStartChoice = (mode: StartMode): string | null => {
    if (!startChoice) return 'Vælg først en klub.';
    const result = startChoice.restart
      ? restartCurrentClub(mode,startChoice.source)
      : selectClub(startChoice.club,mode,startChoice.source);
    if (result) return result;
    setStartChoice(null);
    setActiveView('team');
    window.scrollTo({top:0,behavior:'instant'});
    return null;
  };

  return (
    <div className="min-h-screen bg-gray-100">
      <div role="status" aria-live="polite" className={`px-4 py-2 text-center text-xs font-semibold ${saveStatus === 'error' ? 'bg-red-100 text-red-900' : saveStatus === 'saving' ? 'bg-amber-50 text-amber-900' : 'bg-green-50 text-green-900'}`}>
        {saveStatus === 'saving' ? 'Gemmer…' : saveStatus === 'error' ? 'Gemning mislykkedes – dine seneste ændringer er muligvis ikke gemt.' : `Gemt${lastSavedAt ? ` kl. ${new Date(lastSavedAt).toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' })}` : ''}`}
      </div>
      {storageError && (
        <p role="alert" className="bg-red-100 px-4 py-3 text-center text-sm font-semibold text-red-900">
          {storageError}
        </p>
      )}
      {startChoice ? (
        <SelectStartView club={startChoice.club} restart={startChoice.restart} onCancel={()=>setStartChoice(null)} onConfirm={confirmStartChoice} />
      ) : !selectedClub ? (
        <SelectTeamView onSelectClub={club => setStartChoice({club,source:gameState,restart:false})} />
      ) : isBankrupt ? (
        <main className="flex min-h-screen items-center justify-center px-4 py-8">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="bankruptcy-title"
            aria-describedby="bankruptcy-description"
            className="w-full max-w-2xl rounded-2xl border border-red-200 bg-white p-6 shadow-lg sm:p-8"
          >
            <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-red-950">
              <p className="text-sm font-semibold uppercase tracking-wide text-red-700">Spillet er slut</p>
              <h1 id="bankruptcy-title" className="mt-2 text-3xl font-bold">Klubben er gået konkurs</h1>
              <p className="mt-4 text-base leading-7" id="bankruptcy-description">
                Klubben må dreje nøglen om. Din ledelse er afsluttet.
              </p>
              <p className="mt-3 text-sm leading-6 text-red-900/80">
                {solvency.isBankrupt
                  ? `Egenkapitalen på ${formatCurrency(solvency.equity)} har nået eller passeret konkursgrænsen på ${formatCurrency(solvency.bankruptcyThreshold)} (egenkapital på 0 kr. eller derunder).`
                  : `${selectedClub.name} er allerede erklæret konkurs i dette gemte spil.`}
                {' '}Du kan ikke fortsætte sæsonen fra denne gemte tilstand.
              </p>
            </div>

            <SeasonAccountsTable state={gameState}/>
            <ManagerArchiveView entries={gameState.managerArchive} />
            <div className="mt-6 flex flex-col gap-3 rounded-xl bg-gray-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <TeamBadge team={selectedClub} size="lg" />
                <div>
                  <p className="font-semibold text-gray-900">{selectedClub.name}</p>
                  <p className="text-sm text-gray-600">Sæson {gameState.season} • Uge {gameState.week}</p>
                </div>
              </div>

              <button
                ref={startNewGameButtonRef}
                type="button"
                onClick={handleStartNewGame}
                className="w-full rounded bg-blue-600 px-4 py-3 font-bold text-white transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 sm:w-auto"
              >
                Start nyt spil
              </button>
            </div>
          </section>
        </main>
      ) : careerComplete ? (
        <CareerSummary state={gameState} onRestart={handleStartNewGame} onReset={handleResetGame} />
      ) : (
        <>
          <nav aria-label="Hovedmenu" className="bg-blue-700 px-3 py-2 text-white sm:px-4">
            <div className="mx-auto grid max-w-7xl grid-cols-4 gap-1 sm:flex sm:flex-wrap">
              {([['team','Trup'], ['transfers','Transfer'], ['matches','Kampe'], ['stadium','Stadion'], ['club','Klub'], ['economy','Økonomi'], ['table','Tabel']] as const).map(([view,label]) => (
                <button key={view} type="button" onClick={() => setActiveView(view)}
                  aria-current={activeView === view ? 'page' : undefined}
                  className={`min-h-11 rounded-md px-2 py-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-white sm:px-4 sm:text-base ${activeView === view ? 'bg-white text-blue-800' : 'hover:bg-blue-800'}`}>
                  {label}
                </button>
              ))}
            </div>
          </nav>

          <main ref={mainRef} tabIndex={-1} className="max-w-7xl mx-auto px-3 py-4 sm:px-4 sm:py-8 focus:outline-none">
            <section className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-700" aria-label="Manageransættelse">
              <span className="font-semibold">{selectedClub.name} · Sæson {gameState.season} af {MAX_CAREER_SEASONS}</span>
              <span>Uge {gameState.week}</span>
            </section>
            {gameState.week === 1 && divisionChanged && previousSeason && !isBankrupt && (
              <section role="status" className="mb-4 rounded-lg border border-blue-200 bg-blue-50 p-4 text-blue-900">
                <h2 className="font-bold">{getMovementLabel(previousSeason.leagueName, previousSeason.nextLeagueName!)}!</h2>
                <p className="text-sm">Efter {previousSeason.finalPosition}. plads i {previousSeason.leagueName} spiller din klub nu i {selectedClub.league}. Trup, kasse, gæld og faciliteter følger med.</p>
              </section>
            )}
            {gameState.academy.candidates.length>0 && gameState.academy.lastIntakeWeek===getCareerWeekIndex(gameState.season,gameState.week) && (
              <section role="status" className="mb-4 rounded-lg border border-blue-200 bg-blue-50 p-4 text-blue-900">
                <h2 className="font-bold">Nye akademitalenter</h2>
                <p className="text-sm">{gameState.academy.candidates.length} talent(er) er klar til optagelse i seniortruppen.</p>
                <button type="button" className="mt-2 rounded bg-blue-700 px-3 py-2 text-sm font-semibold text-white" onClick={()=>setActiveView('club')}>Åbn ungdomsakademiet</button>
              </section>
            )}
            {gameState.week===1 && gameState.academy.lastRetirement?.season===gameState.season-1 && gameState.academy.lastRetirement.retiredPlayers.length>0 && (
              <section role="status" className="mb-4 rounded-lg border border-gray-200 bg-white p-4 text-gray-900">
                <h2 className="font-bold">Spillere har afsluttet karrieren</h2>
                <p className="text-sm">{gameState.academy.lastRetirement.retiredPlayers.map(player=>player.name).join(', ')} er stoppet som aktive spillere. Nye spillere er tilgængelige på transfermarkedet.</p>
              </section>
            )}
            {showSquadReadiness && (
              <SquadReadiness
                squadSize={squadSize}
                budget={gameState.budget}
                isFirstMatch={isFirstMatch}
                isTransferView={activeView === 'transfers'}
                onOpenTransfers={() => setActiveView('transfers')}
                onOpenMatches={() => setActiveView('matches')}
              />
            )}
            {activeView !== 'matches' && !showSquadReadiness && matchDayStatus && (
              <section aria-label="Næste handling" className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3">
                <p className="text-sm font-semibold text-blue-950" role="status">{matchDayStatus.label}</p>
                {activeView !== matchDayStatus.view && <button type="button" onClick={() => setActiveView(matchDayStatus.view)}
                  className="min-h-11 rounded-md bg-blue-700 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-800">{matchDayStatus.action}</button>}
              </section>
            )}
            <div className={`grid gap-6 ${activeView !== 'team' && activeView !== 'club' && activeView !== 'economy' && activeView !== 'table' ? 'xl:grid-cols-[minmax(0,2.2fr)_minmax(320px,1fr)]' : ''}`}>
              <div className="min-w-0">{renderMainView()}</div>

              {activeView !== 'table' && activeView !== 'team' && activeView !== 'club' && activeView !== 'economy' && (
                <aside className="xl:sticky xl:top-4 xl:self-start">
                  <LeagueTableCard
                    leagueName={selectedClub.league}
                    season={gameState.season}
                    selectedTeamId={selectedClub.id}
                    standings={leagueTable}
                  />
                </aside>
              )}
            </div>
          </main>
        </>
      )}
    </div>
  );
};

export default App;
