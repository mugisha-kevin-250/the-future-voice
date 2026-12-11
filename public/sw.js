/* Build version is injected by scripts/generate-pwa-version.mjs. */
const APP_VERSION = '__APP_VERSION__';

self.addEventListener('install', () => {
  // Keep updated workers waiting until the user taps the in-app Update button.
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    await self.clients.claim();
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      client.postMessage({ type: 'FUTURE_VOICE_SW_ACTIVATED', version: APP_VERSION });
    }
  })());
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});
