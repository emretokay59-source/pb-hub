/* Service Worker von Orbit (Private Banking): Offline-Betrieb und schnelle Starts.
   Bei jeder Änderung an index.html o. Ä. VERSION erhöhen. */
const VERSION = 'pbh-2026-12-17-2';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon.svg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== 'pbh-daten' && k !== 'pbh-fonts').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// Daten: erst Netz, bei Ausfall letzter gespeicherter Stand (markiert mit X-PBH-Offline)
async function daten(req) {
  const key = new URL(req.url); key.search = '';
  const cache = await caches.open('pbh-daten');
  try {
    const res = await fetch(req, { cache: 'no-store' });
    if (res.ok) cache.put(key.href, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(key.href);
    if (!hit) throw err;
    const h = new Headers(hit.headers); h.set('X-PBH-Offline', hit.headers.get('date') || '1');
    return new Response(await hit.blob(), { status: 200, headers: h });
  }
}
// Seite: erst Netz (damit Änderungen sofort ankommen), sonst Cache
async function seite(req) {
  const cache = await caches.open(VERSION);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put('index.html', res.clone());
    return res;
  } catch (err) {
    return (await cache.match('index.html')) || Response.error();
  }
}
// Schriften und Icons: erst Cache
async function zuerstCache(req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') cache.put(req, res.clone());
  return res;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    if (url.pathname.includes('/akademie/')) return; // eigener Bereich, immer direkt aus dem Netz
    if (url.pathname.includes('/data/')) return e.respondWith(daten(req));
    if (req.mode === 'navigate') return e.respondWith(seite(req));
    return e.respondWith(zuerstCache(req, VERSION));
  }
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    return e.respondWith(zuerstCache(req, 'pbh-fonts'));
  }
});
