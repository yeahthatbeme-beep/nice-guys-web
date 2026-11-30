// Network-first cache for the app shell, so the app opens with bad signal.
// Firestore keeps its own offline data; this only caches the page, scripts and icons.
const CACHE = 'nice-guys-v2';
self.addEventListener('install', (e) => { self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const cacheable = url.origin === location.origin || url.hostname === 'unpkg.com' || url.pathname.startsWith('/firebasejs/');
  if (!cacheable || url.hostname.endsWith('googleapis.com')) return;
  // no-cache: always revalidate with the server so updates show up right away.
  const fresh = url.origin === location.origin ? new Request(req, { cache: 'no-cache' }) : req;
  e.respondWith(fetch(fresh).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req)));
});
