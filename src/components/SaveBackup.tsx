import React, { useEffect, useRef, useState } from 'react';
import { useGame } from '../context/GameContext';
import { encodeGameSave } from '../platform/saveCodec';
import { isUsingNativeStorage, listInternalSaves, listVersionedSaves, createInternalSnapshot, getSaveProtectionWarning, HISTORY_LIMIT, type VersionedSaveEntry, type InternalSaveEntry } from '../platform/storage';

const SaveBackup: React.FC = () => {
  const { gameState, restoreGameState, saveStatus, lastSavedAt } = useGame();
  const storageType = isUsingNativeStorage() ? 'Appens lokale lager' : 'Browserens lokale lager';
  const estimatedBytes = new TextEncoder().encode(encodeGameSave(gameState)).byteLength;
  const estimatedSize = new Intl.NumberFormat('da-DK', { maximumFractionDigits: 1 }).format(estimatedBytes / 1024);
  const lastSavedText = lastSavedAt ? new Date(lastSavedAt).toLocaleString('da-DK') : 'Endnu ikke bekræftet i denne session';
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');
  const [entries, setEntries] = useState<InternalSaveEntry[]>([]);
  const [history, setHistory] = useState<VersionedSaveEntry[]>([]);
  const [registerError, setRegisterError] = useState('');
  const [protectionWarning, setProtectionWarning] = useState<string | null>(null);
  const refreshRegister = async () => {
    try { setEntries(await listInternalSaves()); setHistory(await listVersionedSaves()); setRegisterError(''); }
    catch { setRegisterError('Kunne ikke læse filregisteret.'); }
    finally { setProtectionWarning(getSaveProtectionWarning()); }
  };
  useEffect(() => { void refreshRegister(); }, [saveStatus, lastSavedAt]);
  const snapshotNow = async () => {
    try { await createInternalSnapshot(); await refreshRegister(); setMessage('Intern sikkerhedskopi oprettet.'); }
    catch { setProtectionWarning(getSaveProtectionWarning()); setMessage('Kunne ikke oprette intern sikkerhedskopi. Eksportér en JSON-fil i stedet.'); }
  };
  const restoreVersion = async (id: string) => {
    try {
      const version = (await listVersionedSaves()).find(item => item.id === id);
      if (!version || version.status !== 'valid' || !version.state) throw new Error('Versionen er ikke gyldig.');
      if (!window.confirm('Denne handling erstatter den aktive karriere. Gem først en ekstern JSON-sikkerhedskopi. Fortsæt?')) return;
      if (!restoreGameState(version.state)) throw new Error('Versionen kunne ikke gendannes.');
      setMessage('Version indlæst. Vent på Gemt, før du lukker appen.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Gendannelse mislykkedes.'); }
  };
  const restoreInternalBackup = async () => {
    const backup = (await listInternalSaves()).find(entry => entry.kind === 'backup');
    if (!backup || backup.status !== 'valid' || !backup.state) {
      setMessage('Ingen gyldig intern reservekopi at gendanne.');
      return;
    }
    if (!window.confirm('Gendannelse erstatter din aktive karriere. Eksportér først en JSON-sikkerhedskopi. Fortsæt?')) return;
    if (!restoreGameState(backup.state)) {
      setMessage('Reservekopien kunne ikke indlæses som en gyldig karriere.');
      return;
    }
    setMessage('Reservekopien er indlæst. Vent på Gemt, før du lukker spillet.');
  };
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
      setMessage('Spillet er indlæst. Vent på Gemt, før du lukker spillet.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Kunne ikke importere filen.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };
  return <section className="mt-4 rounded-lg border border-gray-200 p-3" aria-label="Sikkerhedskopi">
    <h3 className="font-semibold">Gemning og sikkerhedskopier</h3>
    <dl className="mt-3 grid gap-2 rounded-lg bg-gray-50 p-3 text-sm">
      <div className="flex justify-between gap-3"><dt>Gemmestatus</dt><dd role="status" className="font-semibold">{saveStatus === 'saving' ? 'Gemmer…' : saveStatus === 'error' ? 'Gemning mislykkedes' : 'Gemt'}</dd></div>
      <div className="flex justify-between gap-3"><dt>Seneste bekræftede gemning</dt><dd className="text-right">{lastSavedText}</dd></div>
      <div className="flex justify-between gap-3"><dt>Spildata (anslået størrelse)</dt><dd>{estimatedSize} KB</dd></div>
      <div className="flex justify-between gap-3"><dt>Lagringssted</dt><dd className="text-right">{storageType}</dd></div>
      <div className="flex justify-between gap-3"><dt>Ekstern sikkerhedskopi</dt><dd>Manuel JSON-eksport</dd></div>
    </dl>
    <p className="mt-2 text-xs text-gray-600">Tidspunktet gælder den aktuelle åbne session. Størrelsen er et estimat af spildata, ikke en liste over filer på enheden. En JSON-eksport gemmes først eksternt, når du selv vælger at gemme filen.</p>
    <p className="mt-1 text-xs font-medium text-amber-800">Vigtigt: Lokale gemninger kan gå tabt ved afinstallation eller rydning af browserdata. Opbevar en eksporteret JSON-fil separat.</p>
    {protectionWarning && <p role="alert" className="mt-1 text-xs font-medium text-amber-800">{protectionWarning}</p>}
    <h4 className="mt-4 font-semibold">Internt filregister</h4>
    <p className="mt-1 text-xs text-gray-600">Viser kun spillets egne interne gemninger, ikke filer i iPhones arkiv. Tidspunkter for de enkelte interne filer registreres ikke.</p>
    <div className="mt-2 overflow-x-auto">
      <table className="w-full text-left text-sm"><thead><tr><th className="py-2">Fil</th><th>Status</th><th>Størrelse</th><th>Handling</th></tr></thead><tbody>
        {entries.map(entry => <tr key={entry.kind} className="border-t border-gray-200">
          <td className="py-2">{entry.kind === 'active' ? 'Aktiv spilfil' : 'Intern reservekopi'}</td>
          <td>{entry.status === 'valid' ? 'Gyldig' : entry.status === 'missing' ? 'Mangler' : entry.status === 'corrupt' ? 'Beskadiget' : 'Læsefejl'}</td>
          <td>{entry.sizeBytes === null ? '—' : `${new Intl.NumberFormat('da-DK', { maximumFractionDigits: 1 }).format(entry.sizeBytes / 1024)} KB`}</td>
          <td>{entry.kind === 'backup' && entry.status === 'valid' ? <button type="button" onClick={() => void restoreInternalBackup()} className="rounded bg-amber-700 px-2 py-1 font-semibold text-white">Gendan</button> : '—'}</td>
        </tr>)}
      </tbody></table>
    </div>
    <div className="mt-4">
      <h4 className="font-semibold">Versionshistorik (maks. {HISTORY_LIMIT})</h4>
      <p className="mt-1 text-xs text-gray-600">En automatisk historikkopi højst én gang i døgnet ved gemning. Du kan også oprette en kopi manuelt. Gamle kopier fjernes, når der er mere end {HISTORY_LIMIT}. Kopierne er lokale på denne enhed/browser.</p>
      <button type="button" onClick={() => void snapshotNow()} className="mt-2 rounded bg-blue-700 px-3 py-2 text-sm font-semibold text-white">Opret intern sikkerhedskopi</button>
      <div className="mt-2 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th>Oprettet</th><th>Status</th><th>Størrelse</th><th>Handling</th></tr></thead><tbody>
        {history.map(item => <tr key={item.id} className="border-t border-gray-200">
          <td className="py-2">{new Date(item.createdAt).toLocaleString('da-DK')}</td>
          <td>{item.status === 'valid' ? 'Gyldig' : 'Beskadiget'}</td>
          <td>{new Intl.NumberFormat('da-DK', { maximumFractionDigits: 1 }).format(item.sizeBytes / 1024)} KB</td>
          <td>{item.status === 'valid' ? <button type="button" onClick={() => void restoreVersion(item.id)} className="rounded bg-amber-700 px-2 py-1 text-white">Gendan</button> : '—'}</td>
        </tr>)}
      </tbody></table></div>
      {history.length === 0 && <p className="mt-2 text-sm">Ingen historikkopier endnu.</p>}
    </div>
    <button type="button" onClick={() => void refreshRegister()} className="mt-2 rounded border border-gray-400 px-3 py-1 text-sm">Opdatér filregister</button>
    {registerError && <p role="alert" className="mt-2 text-sm text-red-700">{registerError}</p>}
    <p className="mt-3 text-sm text-gray-600">Eksportér din aktuelle karriere og managerarkiv som en JSON-fil. Import erstatter det nuværende spil.</p>
    <div className="mt-3 flex flex-wrap gap-2">
      <button type="button" onClick={exportSave} className="rounded bg-blue-700 px-3 py-2 font-semibold text-white">Eksportér spil</button>
      <button type="button" onClick={() => fileRef.current?.click()} className="rounded bg-gray-700 px-3 py-2 font-semibold text-white">Importér spil</button>
      <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" aria-label="Vælg sikkerhedskopi" onChange={event => void importSave(event.target.files?.[0])} />
    </div>
    {message && <p role="status" className="mt-2 text-sm">{message}</p>}
  </section>;
};
export default SaveBackup;
