'use client';

import { useEffect, useRef, useState } from 'react';

function isInstalledApp() {
  return window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
}

export function PwaUpdateNotice() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [installing, setInstalling] = useState(false);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const reloadingRef = useRef(false);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    let mounted = true;
    const standalone = isInstalledApp();

    const register = async () => {
      try {
        const registration = await navigator.serviceWorker.register('/sw.js', {
          scope: '/',
          updateViaCache: 'none',
        });
        if (!mounted) return;
        registrationRef.current = registration;

        // Website visitors get the install prompt, never an update prompt.
        // Update notices are reserved for users running the installed PWA.
        if (!standalone) return;

        const showIfWaiting = () => {
          if (registration.waiting && navigator.serviceWorker.controller) {
            setUpdateAvailable(true);
          }
        };
        showIfWaiting();

        registration.addEventListener('updatefound', () => {
          const worker = registration.installing;
          if (!worker) return;
          worker.addEventListener('statechange', () => {
            if (worker.state === 'installed' && navigator.serviceWorker.controller) {
              setUpdateAvailable(true);
            }
          });
        });

        const checkForUpdate = () => {
          if (document.visibilityState === 'visible') {
            void registration.update().catch(() => undefined);
          }
        };
        document.addEventListener('visibilitychange', checkForUpdate);
        window.addEventListener('focus', checkForUpdate);
      } catch {
        // The site remains usable if service-worker registration is unavailable.
      }
    };

    void register();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!('serviceWorker' in navigator) || !isInstalledApp()) return;
    const onControllerChange = () => {
      if (reloadingRef.current) return;
      reloadingRef.current = true;
      window.location.reload();
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    return () => navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
  }, []);

  const applyUpdate = async () => {
    setInstalling(true);
    try {
      const registration = registrationRef.current ?? await navigator.serviceWorker.getRegistration('/');
      if (registration) {
        await registration.update().catch(() => undefined);
        if (registration.waiting) {
          registration.waiting.postMessage({ type: 'SKIP_WAITING' });
          return;
        }
      }
      setInstalling(false);
      setUpdateAvailable(false);
    } catch {
      setInstalling(false);
      setUpdateAvailable(false);
    }
  };

  if (!updateAvailable || typeof window === 'undefined') return null;

  return (
    <aside className="pwa-update-notice" role="status" aria-live="polite">
      <div className="pwa-update-copy">
        <span className="pwa-update-kicker">THE FUTURE VOICE · UPDATE</span>
        <strong>A new version is ready</strong>
        <span>Update your installed app to get the latest improvements.</span>
      </div>
      <button type="button" className="pwa-update-button" onClick={() => void applyUpdate()} disabled={installing}>
        {installing ? 'Updating…' : 'Update app'}
      </button>
    </aside>
  );
}
