// Offline-Fähigkeit: erst Netz, bei Fehler Cache. Nur eigene Dateien + Schrift/PDF-Bibliothek.
const CACHE = 'farsi-v8';
const SHELL = ['./', 'index.html', 'verbs.js', 'app.js', 'style.css', 'manifest.webmanifest', 'icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const own = u.origin === location.origin;
  const cdn = u.hostname === 'cdn.jsdelivr.net' || u.hostname === 'cdnjs.cloudflare.com';
  if (!own && !cdn) return; // GitHub- und Claude-API nie cachen
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); const key = own ? u.origin + u.pathname : e.request; caches.open(CACHE).then(c => c.put(key, copy)); }
    return r;
  }).catch(() => caches.match(own ? u.origin + u.pathname : e.request).then(m => m || Response.error())));
});
