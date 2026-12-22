import React, { useRef, useState } from 'react';
import { useGame } from '../context/GameContext';

const SaveBackup: React.FC = () => {
  const { gameState, restoreGameState } = useGame();
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');
  const exportSave = () => {
    const blob = new Blob([JSON.stringify({ format: 'dkmanager25-backup', version: 1, gameState }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'dkmanager25-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage('Sikkerhedskopien er klar til at blive gemt på din enhed.');
  };
  const importSave = async (file?: File) => {
    if (!file) return;
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error('Filen er for stor (maks. 10 MB).');
      const data: unknown = JSON.parse(await file.text());
      if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Ugyldig sikkerhedskopi.');
      const backup = data as { format?: unknown; version?: unknown; gameState?: unknown };
      if (backup.format !== 'dkmanager25-backup' || backup.version !== 1) throw new Error('Ukendt sikkerhedskopiformat.');
      if (!window.confirm('Import erstatter dit nuværende spil og managerarkiv. Har du eksporteret en sikkerhedskopi først?')) return;
      if (!restoreGameState(backup.gameState)) throw new Error('Spildata kunne ikke indlæses.');
      setMessage('Spillet er gendannet. Genindlæs siden, hvis visningen ikke opdateres.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Kunne ikke importere filen.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };
  return <section className="mt-4 rounded-lg border border-gray-200 p-3" aria-label="Sikkerhedskopi">
    <h3 className="font-semibold">Sikkerhedskopi</h3>
    <p className="mt-1 text-sm text-gray-600">Eksportér din aktuelle karriere og managerarkiv som en JSON-fil. Import erstatter det nuværende spil.</p>
    <div className="mt-3 flex flex-wrap gap-2">
      <button type="button" onClick={exportSave} className="rounded bg-blue-700 px-3 py-2 font-semibold text-white">Eksportér spil</button>
      <button type="button" onClick={() => fileRef.current?.click()} className="rounded bg-gray-700 px-3 py-2 font-semibold text-white">Importér spil</button>
      <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" aria-label="Vælg sikkerhedskopi" onChange={event => void importSave(event.target.files?.[0])} />
    </div>
    {message && <p role="status" className="mt-2 text-sm">{message}</p>}
  </section>;
};
export default SaveBackup;
