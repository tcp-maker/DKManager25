import { Capacitor } from '@capacitor/core'
import { StatusBar, Style } from '@capacitor/status-bar'
import { StrictMode, useState } from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { GameProvider, loadGameState } from './context/GameContext'
import './index.css'
import { deleteStoredGameState, loadNativeStoredBackupResult, loadNativeStoredGameResult, loadStoredBackupResult, loadStoredGameResult, restoreStoredBackup, simulateCorruptPrimaryForU6Test } from './platform/storage'

// Register service worker for PWA support
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then(registration => {
        console.log('Service Worker registered:', registration)
      })
      .catch(error => {
        console.log('Service Worker registration failed:', error)
      })
  })
}

if (Capacitor.isNativePlatform()) {
  StatusBar.setOverlaysWebView({ overlay: false }).catch(() => undefined)
  StatusBar.setBackgroundColor({ color: '#2563eb' }).catch(() => undefined)
  StatusBar.setStyle({ style: Style.Light }).catch(() => undefined)
}

const exportCorruptSave = (raw: string) => {
  const blob = new Blob([raw], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'dkmanager25-gemning-backup.txt';
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Some mobile WebViews need time to start the download before the URL is released.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

type RecoveryPanelProps = {
  message: string;
  raw?: string;
  canReset: boolean;
  canRestore: boolean;
};

function RecoveryPanel({ message, raw, canReset, canRestore }: RecoveryPanelProps) {
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const restore = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (!await restoreStoredBackup()) throw new Error('Backup unavailable');
      window.location.reload();
    } catch {
      setError('Reservekopien kunne ikke gendannes. Den oprindelige gemning er ikke bekræftet ændret.');
      setBusy(false);
    }
  };
  const reset = async () => {
    if (confirmation !== 'SLET KARRIERE' || busy) return;
    setBusy(true);
    setError('');
    try {
      await deleteStoredGameState();
      window.location.reload();
    } catch {
      setError('Sletning mislykkedes. Genindlæs og undersøg lageret; gemningen er ikke bekræftet slettet.');
      setBusy(false);
    }
  };
  return (
    <main style={{maxWidth: 560, margin: '10vh auto', padding: 24, fontFamily: 'sans-serif'}}>
      <h1>Gemning kræver gendannelse</h1>
      <p>{message}</p>
      <p>Prøv at genindlæse spillet. Den eksisterende karriere bliver ikke automatisk overskrevet.</p>
      {raw !== undefined && (
        <p><button type="button" onClick={() => exportCorruptSave(raw)}>
          Gem kopi af den oprindelige gemning
        </button></p>
      )}
      <p><button type="button" onClick={() => window.location.reload()}>Prøv igen</button></p>
      {canRestore && <p><button type="button" disabled={busy} onClick={() => void restore()}>
        Gendan seneste gyldige reservekopi
      </button></p>}
      {canReset && (
        <section style={{borderTop: '1px solid #999', marginTop: 24, paddingTop: 16}}>
          <h2>Slet kun som sidste udvej</h2>
          <p>Dette sletter den gemte karriere permanent fra spillets lager. Gem helst en kopi først. En download er ikke verificeret, før du selv har fundet filen.</p>
          <label htmlFor="reset-confirm">Skriv SLET KARRIERE for at bekræfte:</label>
          <input id="reset-confirm" style={{display:'block', margin:'8px 0', padding:8, width:'100%', boxSizing:'border-box'}} value={confirmation} onChange={event => setConfirmation(event.target.value)} />
          <button type="button" disabled={busy || confirmation !== 'SLET KARRIERE'} onClick={() => void reset()}>
            {busy ? 'Sletter…' : 'Slet gemt karriere og start forfra'}
          </button>
          {error && <p role="alert">{error}</p>}
        </section>
      )}
    </main>
  );
}

function U6ManualTestPanel() {
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const simulate = async () => {
    if (busy || confirmation !== 'TEST U6') return;
    setBusy(true);
    try {
      await simulateCorruptPrimaryForU6Test();
      window.location.replace(window.location.pathname);
    } catch {
      setError('Ingen gyldig reservekopi eller lagerfejl. Spil først nogle uger og prøv igen.');
      setBusy(false);
    }
  };
  return <main style={{maxWidth:560,margin:'10vh auto',padding:24,fontFamily:'sans-serif'}}>
    <h1>U6 – manuel gendannelsestest</h1>
    <p>Kun til udviklingsgrenens preview. Testen beskadiger bevidst den aktive gemning, men bevarer reservekopien.</p>
    <p>Spil først mindst tre uger på denne adresse uden testparameteren. Åbn derefter denne testside igen.</p>
    <label htmlFor="u6-confirm">Skriv TEST U6 for at bekræfte:</label>
    <input id="u6-confirm" value={confirmation} onChange={event=>setConfirmation(event.target.value)} />
    <p><button type="button" disabled={busy || confirmation !== 'TEST U6'} onClick={()=>void simulate()}>
      {busy ? 'Forbereder…' : 'Simuler beskadiget gemning'}
    </button></p>
    <p><a href={window.location.pathname}>Tilbage til spillet</a></p>
    {error && <p role="alert">{error}</p>}
  </main>;
}

const startApp = async () => {
  const load = Capacitor.isNativePlatform() ? await loadNativeStoredGameResult() : loadStoredGameResult();
  const root = ReactDOM.createRoot(document.getElementById('root')!);
  if (new URLSearchParams(window.location.search).get('u6test') === '1') {
    root.render(<U6ManualTestPanel />);
    return;
  }
  // A decoded document can still fail game-state normalization. Do not mount the autosaving provider.
  const normalized = load.status === 'valid' ? loadGameState(load.state) : null;
  const backup = Capacitor.isNativePlatform() ? await loadNativeStoredBackupResult() : loadStoredBackupResult();
  const canRestore = backup.status === 'valid' && !!loadGameState(backup.state);
  if (load.status === 'corrupt' || load.status === 'read-error' || (load.status === 'valid' && !normalized)) {
    // Fail closed: never mount GameProvider, which automatically persists on startup.
    // Leave the original storage key untouched, even if the data cannot be decoded.
    const message = load.status === 'corrupt' || (load.status === 'valid' && !normalized)
      ? 'Den gemte karriere kan ikke læses. Den er bevaret og er ikke blevet overskrevet.'
      : 'Lageret kan ikke læses lige nu. Ingen gemte data er blevet ændret.';
    root.render(<RecoveryPanel message={message} raw={load.status === 'corrupt' ? load.raw : undefined} canReset={load.status === 'corrupt'} canRestore={canRestore} />);
    return;
  }
  const initialState = normalized;
  root.render(
  <StrictMode>
    <GameProvider initialState={initialState}>
      <App />
    </GameProvider>
  </StrictMode>,
)
}

void startApp()
