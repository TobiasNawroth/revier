// Hält App und angesehene Kartenausschnitte für das Revier ohne Empfang bereit.
const APP = 'app-v3', KARTEN = 'karten-v1', MAX_KACHELN = 4000;
const DATEIEN = ['./', 'index.html', 'stil.css', 'app.js', 'daten.js', 'kamera.js', 'symbole.js', 'konfig.js', 'manifest.webmanifest', 'icon-192.png'];
const LEAFLET = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min';
const FIREBASE = ['app', 'auth', 'firestore'].map(m => `https://www.gstatic.com/firebasejs/11.10.0/firebase-${m}.js`);
const BIBLIOTHEKEN = ['cdnjs.cloudflare.com', 'www.gstatic.com'];
const KARTENDIENSTE = ['sgx.geodatenzentrum.de', 'tile.openstreetmap.org', 'a.tile.opentopomap.org',
  'b.tile.opentopomap.org', 'c.tile.opentopomap.org', 'www.wms.nrw.de', 'server.arcgisonline.com'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(c => Promise.all([c.addAll([...DATEIEN, LEAFLET + '.js', LEAFLET + '.css']), c.addAll(FIREBASE).catch(() => {})])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== APP && k !== KARTEN).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

let gezaehlt = 0;
async function aufraeumen(cache) {
  if (++gezaehlt % 100) return;
  const ks = await cache.keys();
  await Promise.all(ks.slice(0, Math.max(0, ks.length - MAX_KACHELN)).map(k => cache.delete(k)));
}
async function zuerstSpeicher(req, name) {
  const cache = await caches.open(name), da = await cache.match(req, { ignoreVary: true });
  if (da) return da;
  const r = await fetch(req);
  if (r.ok) {
    cache.put(req, r.clone()).catch(() => {});
    if (name === KARTEN) aufraeumen(cache);
  }
  return r;
}
async function zuerstNetz(req) {
  const cache = await caches.open(APP);
  try {
    const r = await fetch(req);
    if (r.ok) cache.put(req, r.clone()).catch(() => {});
    return r;
  } catch (f) {
    const da = await cache.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' && await cache.match('index.html'));
    if (da) return da;
    throw f;
  }
}
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (u.origin === location.origin) {
    if (!u.pathname.startsWith('/__/')) e.respondWith(zuerstNetz(e.request));
  } else if (KARTENDIENSTE.includes(u.hostname)) e.respondWith(zuerstSpeicher(e.request, KARTEN));
  else if (BIBLIOTHEKEN.includes(u.hostname)) e.respondWith(zuerstSpeicher(e.request, APP));
});
