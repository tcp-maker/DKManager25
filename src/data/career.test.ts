import { createKeyedTestStorage } from './keyedTestStorage';
import { playRequiredCupMatch } from './cupTestHelper';
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import App from '../App';
import { createNewClubGameState, GameProvider, loadGameState, startRoundMatch, useGame } from '../context/GameContext';
import { getSeasonFixtures, LEAGUES } from './leagues';
import { getTeamSquadRecord } from './players';
import { MAX_CAREER_SEASONS, getCareerSummary, isCareerComplete, isGameOver } from '../lib/career';

it('settles all 440 rounds, archives the final season, freezes actions and starts a fresh contract only on request', () => {
  const club = LEAGUES[3].teams[0];
  const baseline = createNewClubGameState(club);
  const players = Object.fromEntries(Object.entries(getTeamSquadRecord(club)).map(([id,p])=>[id,{...p,age:19,salary:1000}]));
  const ids = Object.keys(players);
  const market = Object.values(baseline.transferMarket).find(p=>!ids.includes(p.id))!;
  const initial = loadGameState({...baseline,budget:1000000000,
    squad:{clubId:club.id,players},startingLineup:ids.slice(0,11),transferMarket:{[market.id]:market}})!;
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  let saved: string | null = null;
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:createKeyedTestStorage(() => saved, value => { saved = value; })});
  try {
    let actions!: ReturnType<typeof useGame>;
    const Capture = () => { actions = useGame();return null; };
    const capture = (state: unknown) => renderToString(createElement(GameProvider,{initialState:state,children:createElement(Capture)}));
    capture(initial);
    let current = initial;
    for (let season=1;season<=MAX_CAREER_SEASONS;season++) {
      const fixtures = getSeasonFixtures(current.selectedClub,current.leagueMembership);
      for (const fixture of fixtures) {
        actions.recordMatchResult(fixture,4,0);
        playRequiredCupMatch(actions);
        if (season===20 && fixture.week===22) {
          const beforeSettlement = loadGameState()!;
          assert.equal(isCareerComplete(beforeSettlement),false);
          assert.equal(beforeSettlement.seasonHistory.length,19);
          capture(beforeSettlement); // settlement must still work after closing/reopening app
        }
        assert.notEqual(actions.handleNextWeek(`${season}-${fixture.week}`),null);
        assert.equal(actions.handleNextWeek(`${season}-${fixture.week}`),null);
      }
      current = loadGameState()!;
      assert.equal(current.season,Math.min(season+1,20));
      assert.equal(current.week,season===20?22:1);
      assert.equal(current.squad.players[ids[0]].age,19+season);
      assert.equal(current.seasonHistory.length,season);
      assert.equal(isCareerComplete(current),season===20);
      assert.equal(current.economy.isBankrupt,false);
      capture(current);
    }
    assert.equal(current.economy.lastProcessedWeekKey,'20-22');
    assert.equal(current.economy.lastWeekSummary?.season,20);
    assert.equal(current.seasonHistory.at(-1)?.season,20);
    assert.equal(current.leagueMatches.length,20*132);
    assert.equal(current.cupSeasons.length,20);
    assert.ok(current.cupSeasons.every(cup=>cup.matches.length===47));
    assert.ok(current.leagueMatches.every(match=>match.season<=20));
    assert.deepEqual(getCareerSummary(current),{completedSeasons:20,matches:440,wins:440,draws:0,losses:0,cupTitles:20,championships:17,promotions:3});
    assert.equal(isGameOver(current),true);
    const finalFixture = getSeasonFixtures(current.selectedClub,current.leagueMembership)[21];
    const unchanged = saved;
    assert.equal(startRoundMatch(current,finalFixture.id),current);
    assert.equal(actions.startMatch(finalFixture.id),false);
    actions.recordMatchResult(finalFixture,2,1);
    assert.equal(actions.handleNextWeek(),null);
    assert.notEqual(actions.takeLoan(1),null);
    assert.equal(actions.addPlayer(market),false);
    actions.sellPlayer(ids[0]);
    actions.updatePlayer(ids[0],{salary:1});
    actions.setStartingLineup([]);
    actions.setWeeklyRepayment(100);
    actions.upgradeStadium();
    assert.notEqual(actions.upgradeTrainingFacility(),null);
    assert.notEqual(actions.upgradeMedicalFacility(),null);
    assert.notEqual(actions.setCoachLevel(5),null);
    assert.equal(saved,unchanged);
    const html = renderToString(createElement(GameProvider,{initialState:current,children:createElement(App)}));
    assert.match(html,/Din managerkarriere/);
    assert.match(html,/440/);
    assert.doesNotMatch(html,/aria-label="Hovedmenu"/);
    const legacy = loadGameState({...current,season:23,week:5})!;
    assert.equal(isCareerComplete(legacy),true);
    assert.equal(legacy.seasonHistory.length,20);
    assert.equal(getCareerSummary(legacy).matches,440);
    assert.equal(getCareerSummary(legacy).completedSeasons,22);
    const bankrupt = loadGameState({...current,season:10,week:4,economy:{...current.economy,isBankrupt:true}})!;
    assert.equal(isCareerComplete(bankrupt),false);
    assert.equal(isGameOver(bankrupt),true);
    assert.match(renderToString(createElement(GameProvider,{initialState:bankrupt,children:createElement(App)})),/Klubben er gået konkurs/);
    capture(current);
    actions.restartCurrentClub();
    const restarted = loadGameState()!;
    assert.equal(restarted.season,1);
    assert.equal(restarted.week,1);
    assert.equal(restarted.seasonHistory.length,0);
    assert.equal(restarted.leagueMatches.length,0);
    assert.equal(isGameOver(restarted),false);
    assert.equal(restarted.managerArchive.length,1);
    assert.equal(restarted.managerArchive[0].matches,440);
    assert.equal(restarted.managerArchive[0].championships,17);
    assert.equal(restarted.managerArchive[0].reason,'completed');
    capture(restarted);
    actions.resetGame();
    const reset = loadGameState()!;
    assert.equal(reset.selectedClub,null);
    assert.equal(reset.managerArchive.length,1);
    capture(reset);
    actions.selectClub(club);
    assert.equal(loadGameState()!.managerArchive.length,1);
  } finally {
    if(oldStorage) Object.defineProperty(globalThis,'localStorage',oldStorage);
    else Reflect.deleteProperty(globalThis,'localStorage');
  }
});
