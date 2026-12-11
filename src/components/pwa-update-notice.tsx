'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

type AppVersion = { version?: string };

export function PwaUpdateNotice() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [installing, setInstalling] = useState(false);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const initialVersionRef = useRef<string | null>(null);
  const reloadingRef = useRef(false);

  const checkVersion = useCallback(async () => {
    try {
      const response = await fetch('/app-version.json', {
        cache: 'no-store',
        headers: { 'cache-control': 'no-cache' },
      });
      if (!response.ok) return;
      const data = (await response.json()) as AppVersion;
      if (!data.version) return;
      if (initialVersionRef.current === null) {
        initialVersionRef.current = data.version;
      } else if (data.version !== initialVersionRef.current) {
        setUpdateAvailable(true);
      }
    } catch {
      // Offline or temporarily unavailable: retry on the next interval/focus.
    }
  }, []);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    let mounted = true;
    const register = async () => {
      try {
        const registration = await navigator.serviceWorker.register('/sw.js', {
          scope: '/',
          updateViaCache: 'none',
        });
        if (!mounted) return;
        registrationRef.current = registration;

        const showIfWaiting = () => {
          if (registration.waiting && navigator.serviceWorker.controller) {
            setUpdateAvailable(true);
          }
        };
        showIfWaiting();

        registration.addEventListener('updatefound', () => {
          const installingWorker = registration.installing;
          if (!installingWorker) return;
          installingWorker.addEventListener('statechange', () => {
            if (installingWorker.state === 'installed' && navigator.serviceWorker.controller) {
              setUpdateAvailable(true);
            }
          });
        });

        const checkForWorkerUpdate = () => {
          if (document.visibilityState === 'visible') {
            void registration.update().catch(() => undefined);
          }
        };
        document.addEventListener('visibilitychange', checkForWorkerUpdate);
        window.addEventListener('focus', checkForWorkerUpdate);
      } catch {
        // The website remains usable even if service-worker registration is unavailable.
      }
    };

    void register();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    void checkVersion();
    const interval = window.setInterval(() => void checkVersion(), 60_000);
    const onFocus = () => void checkVersion();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, [checkVersion]);

  useEffect(() => {
    const onControllerChange = () => {
      if (reloadingRef.current) return;
      reloadingRef.current = true;
      window.location.reload();
    };
    navigator.serviceWorker?.addEventListener('controllerchange', onControllerChange);
    return () => navigator.serviceWorker?.removeEventListener('controllerchange', onControllerChange);
  }, []);

  const applyUpdate = async () => {
    setInstalling(true);
    try {
      const registration = registrationRef.current ??
        (await navigator.serviceWorker?.getRegistration('/'));
      if (registration) {
        await registration.update().catch(() => undefined);
        if (registration.waiting) {
          registration.waiting.postMessage({ type: 'SKIP_WAITING' });
          return;
        }
      }
      window.location.reload();
    } catch {
      window.location.reload();
    }
  };

  if (!updateAvailable) return null;

  return (
    <aside className="pwa-update-notice" role="status" aria-live="polite">
      <div className="pwa-update-copy">
        <span className="pwa-update-kicker">THE FUTURE VOICE · UPDATE</span>
        <strong>A new version is ready</strong>
        <span>Update now to get the latest improvements and features.</span>
      </div>
      <button type="button" className="pwa-update-button" onClick={applyUpdate} disabled={installing}>
        {installing ? 'Updating…' : 'Update app'}
      </button>
    </aside>
  );
}
