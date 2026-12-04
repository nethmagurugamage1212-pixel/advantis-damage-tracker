import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './index.css';
import App from './App.tsx';

const SW_UPDATE_INTERVAL_MS = 15 * 60 * 1000;

registerSW({
  immediate: true,
  onNeedReload() {
    // Keep the newly activated service worker ready for the next launch/reload
    // without interrupting floor supervisors who may have active form inputs.
  },
  onRegisteredSW(swUrl, registration) {
    if (!registration) return;

    window.setInterval(async () => {
      if (registration.installing) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;

      try {
        const resp = await fetch(swUrl, {
          cache: 'no-store',
          headers: {
            cache: 'no-store',
            'cache-control': 'no-cache',
          },
        });
        if (resp.status === 200) {
          await registration.update();
        }
      } catch {
        // Ignore transient offline errors during background update checks
      }
    }, SW_UPDATE_INTERVAL_MS);
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
