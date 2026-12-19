// Offline play for Providence. Scope is this folder only.
const CACHE = 'providence-v3';
const FILES = [
  './', 'index.html', 'icon.svg',
  'src/app.css', 'src/main.js', 'src/engine.js', 'src/bots.js', 'src/board.js', 'src/art.js', 'src/guide.js', 'src/tutorial.js',
  '../../shared/family.css', '../../shared/family.js',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('providence-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Network first, so updates arrive when online; the cache covers offline play.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }))
  );
});
