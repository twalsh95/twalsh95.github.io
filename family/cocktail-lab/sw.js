/* Cocktail Lab service worker. Scope: /family/cocktail-lab/ (this folder).
 *
 * Cache-first from a versioned app-shell cache, so the app opens instantly and works
 * offline once it has loaded. All files update together: after changing any file,
 * bump VERSION so phones fetch the new set (no mixing of old and new modules).
 * User data is in localStorage and is never touched here. */
const VERSION = '2026-12-18-hub-note';
const CACHE = 'cocktail-lab-' + VERSION;

const SHELL = [
  './',
  'index.html',
  'app.css',
  'manifest.json',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/apple-touch-icon.png',
  'data/inventory.seed.json',
  'data/classics.json',
  'js/app.js',
  'js/balance.js',
  'js/builder.js',
  'js/data.js',
  'js/engine.js',
  'js/help.js',
  'js/inventory.js',
  'js/order.js',
  'js/ordering.js',
  'js/picker.js',
  'js/print.js',
  'js/radar.js',
  'js/recipes.js',
  'js/results.js',
  'js/settings.js',
  'js/share.js',
  'js/store.js',
  'js/ui.js',
  'help/build.jpg',
  'help/prompt.jpg',
  'help/tips.jpg',
  'help/recipes.jpg',
  'help/inventory.jpg',
  'help/backup.jpg',
  '../shared/family.css',
  '../shared/family.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      // cache: 'reload' skips the HTTP cache so a new VERSION really gets new files.
      .then((cache) => cache.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('cocktail-lab-') && k !== CACHE).map((k) => caches.delete(k))))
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
    // Page loads (including shared #r= links, whose hash never reaches the server) get the shell.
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
