/* League Night service worker. Scope: /family/league/ (this folder), registered as 'sw.js'.
 *
 * Caches the app shell so the app opens with no signal. It only handles same-origin GETs inside
 * this folder: Firestore and sign-in traffic go to Google's servers and are never touched here
 * (Firestore keeps its own offline copy in IndexedDB). After changing any app file, bump VERSION. */
const VERSION = '2026-12-17-accounts';
const CACHE = 'league-' + VERSION;

const SHELL = [
  './',
  'index.html',
  'app.css',
  'manifest.json',
  '../shared/family.css',
  '../shared/family.js',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/apple-touch-icon.png',
  'js/app.js',
  'js/config.js',
  'js/data.js',
  'js/data-demo.js',
  'js/data-firestore.js',
  'js/demo-seed.js',
  'js/defaults.js',
  'js/ics.js',
  'js/import.js',
  'js/money.js',
  'js/richtext.js',
  'js/scoring.js',
  'js/ui.js',
  'js/view-calendar.js',
  'js/view-money.js',
  'js/view-night.js',
  'js/view-rules.js',
  'js/view-settings.js',
  'js/view-standings.js',
  'vendor/firebase/firebase-app.js',
  'vendor/firebase/firebase-auth.js',
  'vendor/firebase/firebase-firestore.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // one by one, so a missing optional file (e.g. the SDK before it's added) doesn't break install
    await Promise.all(SHELL.map(url => cache.add(new Request(url, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('league-') && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;          // Firebase etc.: straight to the network
  const scope = new URL('./', self.location).pathname;       // /family/league/
  const shared = new URL('../shared/', self.location).pathname;
  if (!url.pathname.startsWith(scope) && !url.pathname.startsWith(shared)) return;
  if (url.pathname.startsWith(scope + 'dev/') || url.pathname.startsWith(scope + 'firebase/')) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok) cache.put(req, res.clone());
      return res;
    } catch (e) {
      if (req.mode === 'navigate') {
        const shell = await cache.match('index.html');
        if (shell) return shell;
      }
      throw e;
    }
  })());
});
