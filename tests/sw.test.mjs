import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFile } from 'node:fs/promises';

test('Service Worker lässt /akademie/ unberührt, Orbit läuft weiter über ihn', async () => {
  const h = {}, code = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
  const cache = { match: async () => null, put() {}, addAll() {} };
  vm.runInNewContext(code, { self: { addEventListener: (n, f) => (h[n] = f), skipWaiting() {}, clients: {} }, caches: { open: async () => cache }, location: { origin: 'https://x.de' }, URL, Headers, Response, fetch: async () => new Response('ok') });
  const ruf = (url, mode) => { let n = 0; h.fetch({ request: { method: 'GET', url, mode }, respondWith() { n++; } }); return n; };
  assert.equal(ruf('https://x.de/pb-hub/akademie/', 'navigate'), 0);
  assert.equal(ruf('https://x.de/pb-hub/akademie/app.js', 'cors'), 0);
  assert.equal(ruf('https://x.de/pb-hub/', 'navigate'), 1);
  assert.equal(ruf('https://x.de/pb-hub/data/kurse.json', 'cors'), 1);
});
