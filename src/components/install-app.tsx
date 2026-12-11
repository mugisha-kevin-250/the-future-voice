'use client';

import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

function isInstalled() {
  return window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
}

export function InstallApp() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [showNudge, setShowNudge] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const standalone = isInstalled();
    setInstalled(standalone);
    setIsIOS(/iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

    let nudgeTimer: number | undefined;
    if (!standalone && window.sessionStorage.getItem('future-voice-install-dismissed') !== '1') {
      nudgeTimer = window.setTimeout(() => setShowNudge(true), 900);
    }

    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
      if (!standalone && window.sessionStorage.getItem('future-voice-install-dismissed') !== '1') {
        setShowNudge(true);
      }
    };
    const handleInstalled = () => {
      setInstallPrompt(null);
      setInstalled(true);
      setShowNudge(false);
      setShowHelp(false);
    };

    window.addEventListener('beforeinstallprompt', handleInstallPrompt);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      if (nudgeTimer) window.clearTimeout(nudgeTimer);
      window.removeEventListener('beforeinstallprompt', handleInstallPrompt);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  function dismissNudge() {
    setShowNudge(false);
    window.sessionStorage.setItem('future-voice-install-dismissed', '1');
  }

  async function install() {
    if (!installPrompt) {
      setShowHelp(true);
      setShowNudge(false);
      return;
    }
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
      setInstalled(true);
      setShowNudge(false);
    }
  }

  if (installed) return null;

  return (
    <>
      {showNudge ? (
        <aside className="install-nudge" role="status" aria-label="Install The Future Voice app">
          <span className="install-nudge-icon"><Download size={19} /></span>
          <span className="install-nudge-copy">
            <strong>Install The Future Voice</strong>
            <small>Add the app to your device for quick access.</small>
          </span>
          <button type="button" className="install-nudge-action" onClick={() => void install()}>Install</button>
          <button type="button" className="install-nudge-close" onClick={dismissNudge} aria-label="Dismiss install message"><X size={16} /></button>
        </aside>
      ) : null}

      <button className="install-app-button" type="button" onClick={() => void install()}>
        <Download size={15} />
        <span>Install app</span>
      </button>

      {showHelp ? (
        <div className="install-help-backdrop" role="presentation" onClick={() => setShowHelp(false)}>
          <section
            className="install-help"
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-help-title"
            onClick={(event) => event.stopPropagation()}
          >
            <button className="install-help-close" type="button" onClick={() => setShowHelp(false)} aria-label="Close install instructions">
              <X size={18} />
            </button>
            <p className="eyebrow">TAKE US WITH YOU</p>
            <h2 id="install-help-title">Install The Future Voice</h2>
            {isIOS ? (
              <ol>
                <li>Open this website in Safari.</li>
                <li>Tap the <strong>Share</strong> button.</li>
                <li>Choose <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</li>
              </ol>
            ) : (
              <ol>
                <li>Open this website in Chrome or another supported browser.</li>
                <li>Open the browser menu (⋮).</li>
                <li>Choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
              </ol>
            )}
            <button className="button button-accent full-width" type="button" onClick={() => setShowHelp(false)}>Got it</button>
          </section>
        </div>
      ) : null}
    </>
  );
}
