import { useState } from 'react';
import { useGame } from '../context/GameContext';
import { MATCH_SPEEDS, MATCH_SPEED_LABELS, MATCH_SPEED_NAMES } from '../lib/matchClock';

const MatchSpeedControl = () => {
  const {gameState,setMatchSpeed}=useGame();
  const [error,setError]=useState<string|null>(null);
  const pending=gameState.pendingMatch;
  const speed=pending?pending.playback?.speed:gameState.matchSpeed;
  return (
    <div className="my-3 rounded-lg border border-gray-200 bg-white p-3">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-1">
        <p className="font-semibold text-sm text-gray-800">Kamphastighed</p>
        <span className="text-xs text-gray-600">Påvirker ikke kampresultatet</span>
      </div>
      <div role="group" aria-label="Kamphastighed" className="grid grid-cols-3 gap-2">
        {MATCH_SPEEDS.map(value=>(
          <button key={value} type="button" aria-pressed={speed===value}
            aria-label={`${MATCH_SPEED_LABELS[value]} – ${MATCH_SPEED_NAMES[value]}`}
            onClick={()=>setError(setMatchSpeed(value))}
            className={`rounded-lg border px-2 py-2 text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${speed===value?'border-blue-700 bg-blue-700 text-white':'border-gray-300 bg-white text-gray-800 hover:bg-gray-50'}`}>
            <span className="block">{MATCH_SPEED_LABELS[value]}</span>
            <span className="block text-xs font-medium">{MATCH_SPEED_NAMES[value]}</span>
          </button>
        ))}
      </div>
      {pending && !pending.playback && <p className="mt-2 text-xs text-gray-600">Kampen fortsætter med den tidligere hastighed (×4), indtil du vælger en ny.</p>}
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
};
export default MatchSpeedControl;
