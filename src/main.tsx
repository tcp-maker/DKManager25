import { Capacitor } from '@capacitor/core'
import { StatusBar, Style } from '@capacitor/status-bar'
import { StrictMode } from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { GameProvider, loadGameState } from './context/GameContext'
import './index.css'
import { loadNativeStoredGameResult, loadStoredGameResult } from './platform/storage'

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
  URL.revokeObjectURL(url);
};

const startApp = async () => {
  const load = Capacitor.isNativePlatform() ? await loadNativeStoredGameResult() : loadStoredGameResult();
  const root = ReactDOM.createRoot(document.getElementById('root')!);
  // A decoded document can still fail game-state normalization. Do not mount the autosaving provider.
  const normalized = load.status === 'valid' ? loadGameState(load.state) : null;
  if (load.status === 'corrupt' || load.status === 'read-error' || (load.status === 'valid' && !normalized)) {
    // Fail closed: never mount GameProvider, which automatically persists on startup.
    // Leave the original storage key untouched, even if the data cannot be decoded.
    const message = load.status === 'corrupt' || (load.status === 'valid' && !normalized)
      ? 'Den gemte karriere kan ikke læses. Den er bevaret og er ikke blevet overskrevet.'
      : 'Lageret kan ikke læses lige nu. Ingen gemte data er blevet ændret.';
    root.render(
      <main style={{maxWidth: 560, margin: '10vh auto', padding: 24, fontFamily: 'sans-serif'}}>
        <h1>Gemning kræver gendannelse</h1>
        <p>{message}</p>
        <p>Prøv at genindlæse spillet. Start ikke en ny karriere, før gemningen er undersøgt.</p>
        {load.status === 'corrupt' && (
          <p><button type="button" onClick={() => exportCorruptSave(load.raw)}>
            Gem kopi af den oprindelige gemning
          </button></p>
        )}
        <button type="button" onClick={() => window.location.reload()}>Prøv igen</button>
      </main>,
    );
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
