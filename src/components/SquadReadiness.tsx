import React from 'react';
import { MAX_SQUAD_SIZE, MIN_MATCH_SQUAD_SIZE } from '../types/squads';

interface SquadReadinessProps {
  squadSize: number;
  budget: number;
  isFirstMatch: boolean;
  isTransferView: boolean;
  onOpenTransfers: () => void;
  onOpenMatches: () => void;
}

const SquadReadiness: React.FC<SquadReadinessProps> = ({
  squadSize, budget, isFirstMatch, isTransferView, onOpenTransfers, onOpenMatches,
}) => {
  const missing = Math.max(0, MIN_MATCH_SQUAD_SIZE - squadSize);

  return (
    <section aria-labelledby="squad-readiness-title" className="mb-6 rounded-xl border border-blue-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
          <h2 id="squad-readiness-title" className="text-lg font-bold text-gray-900">
            {isFirstMatch ? 'Din første kamp' : 'Gør truppen klar'}
          </h2>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm text-gray-700">
            <span><strong>{squadSize} / {MAX_SQUAD_SIZE}</strong> spillere</span>
            <span>Budget: <strong>{budget.toLocaleString('da-DK')} kr.</strong></span>
          </div>
          <progress
            aria-label="Spillere mod minimumskravet"
            value={Math.min(squadSize, MIN_MATCH_SQUAD_SIZE)}
            max={MIN_MATCH_SQUAD_SIZE}
            className="mt-2 h-2 w-full max-w-xs accent-blue-600"
          />
          <p className="mt-2 text-sm text-gray-700" aria-live="polite">
            {missing > 0
              ? `Køb ${missing === 1 ? 'mindst én spiller mere' : 'mindst ' + missing + ' spillere mere'} for at nå minimumskravet på ${MIN_MATCH_SQUAD_SIZE}. Husk penge til løn og drift.`
              : 'Du har spillere nok til at vælge en startopstilling. Gå til Kampe for at gøre holdet klar.'}
          </p>
        </div>
        {missing > 0 ? !isTransferView && (
          <button type="button" onClick={onOpenTransfers} className="rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white hover:bg-blue-700 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2">Gå til transfermarkedet</button>
        ) : (
          <button type="button" onClick={onOpenMatches} className="rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white hover:bg-blue-700 focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2">Gå til Kampe</button>
        )}
      </div>
    </section>
  );
};

export default SquadReadiness;
