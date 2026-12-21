import { getUpcomingCupFixture, loadGameState, useGame, type GameState } from '../context/GameContext';

/** Integration tests that exercise league settlement can explicitly complete any
 * required cup fixture first. No additional economy or training takes place. */
export const playRequiredCupMatch=(actions:ReturnType<typeof useGame>,state:GameState=loadGameState()!,userGoals=4,opponentGoals=0)=>{
  const fixture=getUpcomingCupFixture(state);
  if(fixture)actions.recordMatchResult(fixture,userGoals,opponentGoals);
};
