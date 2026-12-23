/* Trauma ER — service worker: shows the alerts (even when the app is closed) and keeps the app shell offline-ready */
const V = 'tdy-fast-11.3a';
/* v5.1 ⚡ the app's screens (app.html) are kept on the phone: it opens at once, even with weak internet.
   A new version on GitHub = a new V here → the phone takes all the files again (fresh) and uses them from the next opening;
   the app also checks version.json and offers "Update now". Data always comes from the hospital server (never kept here). */
/* v11.3 📴 pictures of the AO book, fonts and the QR reader: kept for good (a new version does not download them again) */
const K = 'tdy-keep-1', FAR = /^(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net)$/;
const CORE = ['./', 'index.html', 'app.html', 'rounding.html', 'config.js', 'manifest.webmanifest', 'icon-192.png', 'badge-72.png', 'hero.jpg', 'designer.jpg', 'alert.wav'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => Promise.all(CORE.map(u => fetch(/\.(html|js)$/.test(u) ? u + '?n=' + Date.now() : u, { cache: 'reload' }).then(r => r.ok ? c.put(u, r) : null).catch(() => null))))); });
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== V && k !== K) {
    try { const o = await caches.open(k), n = await caches.open(V); for (const q of await o.keys()) if (/\/v\/[\d.]+\/app\.html$/.test(new URL(q.url).pathname)) await n.put(q, await o.match(q)); } catch (_) {}   // the version in use stays on the phone
    await caches.delete(k);
  }
  try { await (await caches.open(K)).put('/quiet-ok', new Response('1')); } catch (_) {}   // v11.7: this worker knows the quiet check
  await self.clients.claim();
})()));
const keyOf = u => { const p = u.pathname.replace(/^\//, ''); return p === '' ? './' : p; };
async function fresh(u, key) {                       // from GitHub now, and kept for next time
  const r = await fetch(u.origin + u.pathname + '?n=' + Date.now(), { cache: 'no-store' });
  if (r.ok) { const c = await caches.open(V); await c.put(key, r.clone()); }
  return r;
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'GET' && (FAR.test(u.hostname) || (u.origin === location.origin && /^\/(ao\/|h2c\.js)/.test(u.pathname)))) {
    e.respondWith((async () => { const c = await caches.open(K), h = await c.match(u.href); if (h) return h; const r = await fetch(u.href, { mode: 'cors', credentials: 'omit' }).catch(() => fetch(e.request)); if (r.ok) c.put(u.href, r.clone()); return r; })()); return;
  }
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;           // the hospital server (data) is never kept
  if (u.pathname.indexOf('/ward/') === 0 || u.pathname.indexOf('/fu/') === 0) return; // the other apps keep their own rules
  const key = keyOf(u);
  if (/(^|\/)version\.json$/.test(key) || key === 'sw.js') return;               // always asked fresh (beta/version.json too)
  if (u.searchParams.has('fresh')) { e.respondWith(fresh(u, key).catch(() => caches.match(key))); return; }
  /* everything else: from the phone at once; if it is not kept yet → from GitHub (and kept) */
  e.respondWith((async () => {
    const c = await caches.open(V);
    const hit = await c.match(key) || (e.request.mode === 'navigate' && !/^(app|rounding)\.html$/.test(key) ? await c.match('index.html') : null);
    if (hit) return hit;
    try { const r = await fetch(e.request); if (r.ok) c.put(key, r.clone()); return r; }
    catch (err) { if (/^v\//.test(key)) return (await c.match('app.html')) || Response.error(); return (key === 'rounding.html' ? null : await c.match('index.html')) || Response.error(); }
  })());
});

/* an alert arrives (sent by Apps Script through Firebase) */
self.addEventListener('push', e => {
  let j = {};
  try { j = e.data ? e.data.json() : {}; } catch (_) { j = { data: { body: e.data ? e.data.text() : '' } }; }
  const d = j.data || j.notification || j || {};
  let actions = []; try { actions = JSON.parse(d.actions || '[]'); } catch (_) {}
  /* v11.7 the quiet check of a person on duty: no sound; the answer tells the hospital that this phone has internet */
  if (d.quiet === '1') {
    e.waitUntil((async () => {
      if (d.ack) { try { await fetch(d.ack, { mode: 'no-cors' }); } catch (_) {} }
      await self.registration.showNotification(d.title || 'On duty', { body: d.body || '', icon: 'icon-192.png', badge: 'badge-72.png', tag: 'duty-ok', renotify: false, silent: true, timestamp: Date.now(), data: { url: '' } });
    })()); return;
  }
  const urgent = d.urgent === '1';
  const opt = {
    body: d.body || '', icon: 'icon-192.png', badge: 'badge-72.png', lang: 'ar', dir: 'auto',
    tag: d.tag || undefined, renotify: !!d.tag, requireInteraction: urgent || /^call-/.test(d.tag || ''), silent: false, timestamp: +d.ts || Date.now(),   // v9.9: always rings (never silent), calls stay until he taps
    vibrate: urgent ? [500, 150, 500, 150, 500, 150, 900] : [300, 120, 300],
    data: { url: d.url || '', ack: d.ack || '' }, actions: actions.map(a => ({ action: String(a.action), title: String(a.title) }))
  };
  e.waitUntil((async () => {
    await self.registration.showNotification(d.title || 'Assiut Trauma Hospital', opt);
    if (d.ack) { try { await fetch(d.ack, { mode: 'no-cors' }); } catch (_) {} }   // ✓ the alert reached this phone (calls)
    const wins = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of wins) c.postMessage({ t: 'pushed', tag: d.tag || '', at: Date.now() });          // v10.2: with its time — a frozen app gets it only when it is opened (then: no late sound)
  })());
});

/* tap on the alert (or on one of its buttons) → open the app at that patient */
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '', ack = (e.notification.data && e.notification.data.ack) || '';
  e.waitUntil((async () => {
    if (ack) { try { await fetch(ack + '&seen=1' + (e.action === 'coming' ? '&coming=1' : ''), { mode: 'no-cors' }); } catch (_) {} }   // 👁 seen / 🏃 coming
    for (const c of await clients.matchAll({ type: 'window', includeUncontrolled: true })) {
      if (new URL(c.url).origin === location.origin) { c.postMessage({ t: 'open', url, action: e.action || '' }); return c.focus(); }
    }
    return clients.openWindow('./' + (url ? '?' + url + (e.action ? '&do=' + encodeURIComponent(e.action) : '') : ''));
  })());
});
