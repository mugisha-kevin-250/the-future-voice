'use client';

import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [light, setLight] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem('future-voice-theme');
    const prefersLight = window.matchMedia('(prefers-color-scheme: light)').matches;
    const next = saved ? saved === 'light' : prefersLight;
    setLight(next);
    document.documentElement.dataset.theme = next ? 'light' : 'dark';
  }, []);

  function toggle() {
    const next = !light;
    setLight(next);
    document.documentElement.dataset.theme = next ? 'light' : 'dark';
    window.localStorage.setItem('future-voice-theme', next ? 'light' : 'dark');
  }

  return (
    <button
      type="button"
      className={compact ? 'theme-toggle theme-toggle-compact' : 'theme-toggle'}
      onClick={toggle}
      aria-label={light ? 'Switch to dark mode' : 'Switch to light mode'}
      title={light ? 'Dark mode' : 'Light mode'}
    >
      {light ? <Moon size={compact ? 19 : 17} /> : <Sun size={compact ? 19 : 17} />}
      {!compact ? <span>{light ? 'Dark mode' : 'Light mode'}</span> : <span>Theme</span>}
    </button>
  );
}
