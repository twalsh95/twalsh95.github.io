/* Bench service worker. Scope: /family/bench/ (this folder).
 *
 * Cache-first from a versioned app-shell cache, so the app opens instantly and works offline
 * once it has loaded. All files update together: after changing any file, bump VERSION so
 * devices fetch the new set. Her work is in IndexedDB and is never touched here. */
const VERSION = '2026-12-18-hub-note';
const CACHE = 'bench-' + VERSION;

const SHELL = [
  './',
  'index.html',
  'app.css',
  'manifest.json',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/apple-touch-icon.png',
  'js/app.js',
  'js/backup.js',
  'js/calc.js',
  'js/db.js',
  'js/figure.js',
  'js/help.js',
  'js/measure.js',
  'js/measures.js',
  'js/pad.js',
  'js/photos.js',
  'js/projects.js',
  'js/settings.js',
  'js/sketch.js',
  'js/ui.js',
  'js/units.js',
  'js/view-calc.js',
  '../shared/family.css',
  '../shared/family.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('bench-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = req.mode === 'navigate' ? new URL('./', self.registration.scope).href : req;
    const hit = await cache.match(key, { ignoreSearch: req.mode === 'navigate' });
    if (hit) return hit;
    try {
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') cache.put(req, res.clone());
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
