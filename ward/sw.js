/* Ward board: the small shell and (v12.8) the light board stay on this device; a page opens at once from the device and is renewed quietly behind it. What was saved without internet is sent in the background. */
const V = 'ward-shell-3', B = 'ward-board';
const SHELL = ['./', 'index.html', 'config.js', 'manifest.webmanifest', '../icon-192.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'no-cache' })))).catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k !== V && k.indexOf('ward-shell') === 0) await caches.delete(k); await self.clients.claim(); })()));
const inTime = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('late')), ms))]);
/* the light board: 200 KB once; afterwards only board.json (60 letters) says if there is a new one, and that is used from the next opening */
let BZ = null; const renew = () => BZ || (BZ = (async () => { const c = await caches.open(B), j = await (await fetch('board.json?n=' + Date.now(), { cache: 'no-store' })).json(), h = await c.match('board.h'), old = h ? await h.text() : ''; if (old === j.h && await c.match('board.html')) return; const r = await fetch('board.html?h=' + j.h, { cache: 'no-cache' }); if (!r.ok) return; const t = await r.text(); if (!/<\/html>\s*$/i.test(t)) return; await c.put('board.html', new Response(t, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })); await c.put('board.h', new Response(j.h)); })().catch(() => {}).finally(() => { BZ = null; }));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.indexOf('/ward/') < 0 || /board\.json$/.test(u.pathname)) return;
  if (/\/board\.html$/.test(u.pathname)) { if (u.searchParams.get('h')) return; e.respondWith((async () => { const r = await (await caches.open(B)).match('board.html'); if (r) { e.waitUntil(renew()); return r; } const n = await fetch('board.html', { cache: 'no-cache' }); e.waitUntil(renew()); return n; })()); return; }
  e.respondWith((async () => { const c = await caches.open(V), key = u.pathname, net = fetch(e.request).then(r => { if (r.ok) c.put(key, r.clone()); return r; }), kept = (await c.match(key)) || (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' ? await c.match('index.html') : null);
    if (!kept) return net; e.waitUntil(net.catch(() => {})); return inTime(net, 2500).catch(() => kept); })());      /* 2.5 seconds for a newer one, then the one of the device */
});
const db = () => new Promise(z => { const r = indexedDB.open('ward-out', 1); r.onupgradeneeded = () => r.result.createObjectStore('q'); r.onsuccess = () => z(r.result); r.onerror = () => z(null); });
const all = d => new Promise(z => { const o = [], q = d.transaction('q').objectStore('q').openCursor(); q.onsuccess = () => { const c = q.result; if (!c) return z(o); o.push([c.key, c.value]); c.continue(); }; q.onerror = () => z(o); });
async function drain() {      /* each change has its own number: the server does it once, however often it is sent */
  const d = await db(); if (!d) return 0; let left = 0;
  for (const [k, v] of await all(d)) { let L = v.L.filter(i => !i.pk); while (L.length) { const g = L.slice(0, 6), c = new AbortController(), tm = setTimeout(() => c.abort(), 100000); let ok = {};
    try { const r = await fetch(v.u, { method: 'POST', body: JSON.stringify({ wd: 1, fn: 'ward_syncQueue', args: [g.map(({ pk, ...i }) => i)] }), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow', credentials: 'omit', cache: 'no-store', signal: c.signal }), j = JSON.parse(await r.text()); (j.r.results || []).forEach(x => { ok[x.id] = 1; }); } catch (_) { left += L.length; break; } finally { clearTimeout(tm); }
    await new Promise(z => { const t = d.transaction('q', 'readwrite'), s = t.objectStore('q'), q = s.get(k); q.onsuccess = () => { const x = q.result; if (!x) return; x.L = x.L.filter(i => !ok[i.id]); if (x.L.length) s.put(x, k); else s.delete(k); }; t.oncomplete = t.onerror = t.onabort = z; }); L = L.slice(6); } }
  return left; }
let DR = null; const go = () => DR || (DR = drain().finally(() => { DR = null; })), wait = ms => new Promise(z => setTimeout(z, ms)), empty = async () => { const d = await db(); return !d || !(await all(d)).some(x => x[1].L.some(i => !i.pk)); };
self.addEventListener('message', e => { if ((e.data || {}).t === 'drain') e.waitUntil((async () => { await wait(1500); if (!(await empty())) await go(); })()); });
self.addEventListener('sync', e => { if (e.tag !== 'ward-out') return; e.waitUntil((async () => { for (let i = 0; i < 20; i++) { if (await empty()) return; if (!(await self.clients.matchAll({ type: 'window' })).length) break; await wait(1000); } if (await go()) throw new Error('later'); })()); });
