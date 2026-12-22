import React from 'react';
import type { ManagerArchiveEntry } from '../lib/managerArchive';
import { formatCurrency } from '../lib/economy';

const ManagerArchiveView: React.FC<{ entries: readonly ManagerArchiveEntry[] }> = ({ entries }) => (
  <section className="mt-6 rounded-lg border border-gray-200 bg-white p-4" aria-labelledby="manager-archive-title">
    <h2 id="manager-archive-title" className="text-xl font-bold text-gray-900">Managerarkiv</h2>
    <p className="mt-1 text-sm text-gray-600">Afsluttede karrierer bevares, når du starter en ny.</p>
    {!entries.length ? <p className="mt-4 text-sm text-gray-600">Ingen afsluttede karrierer endnu.</p> : (
      <div className="mt-4 space-y-3">
        {[...entries].reverse().map(entry => (
          <details key={entry.id} className="rounded-lg border border-gray-200 p-3">
            <summary className="cursor-pointer font-semibold">
              {entry.clubName} · {entry.completedSeasons} sæsoner · {entry.reason === 'bankruptcy' ? 'Konkurs' : 'Afsluttet'}
            </summary>
            <p className="mt-2 text-sm text-gray-600">Arkiveret: {entry.completedAt.slice(0, 10)}</p>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              {([
                ['Kampe', entry.matches], ['Sejre', entry.wins],
                ['Uafgjorte', entry.draws], ['Nederlag', entry.losses],
                ['Mesterskaber', entry.championships], ['Pokaltitler', entry.cupTitles],
                ['Oprykninger', entry.promotions], ['Kasse', formatCurrency(entry.cash)],
                ['Trupværdi', formatCurrency(entry.squadValue)],
                ['Klubværdi', formatCurrency(entry.clubValue)],
                ['Egenkapital', formatCurrency(entry.equity)],
              ] as const).map(([label, value]) => (
                <div key={label}><dt className="text-gray-600">{label}</dt><dd className="font-semibold">{value}</dd></div>
              ))}
            </dl>
          </details>
        ))}
      </div>
    )}
  </section>
);
export default ManagerArchiveView;
