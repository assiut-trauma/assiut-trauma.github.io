/* Trauma ER — service worker: shows the alerts (even when the app is closed) and keeps the app shell offline-ready */
const V = 'tdy-shell-9';
const SHELL = ['./', 'index.html', 'config.js', 'manifest.webmanifest', 'icon-192.png', 'badge-72.png', 'hero.jpg', 'designer.jpg', 'alert.wav'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== V) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;           // the ER app itself is never cached
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});

/* an alert arrives (sent by Apps Script through Firebase) */
self.addEventListener('push', e => {
  let j = {};
  try { j = e.data ? e.data.json() : {}; } catch (_) { j = { data: { body: e.data ? e.data.text() : '' } }; }
  const d = j.data || j.notification || j || {};
  let actions = []; try { actions = JSON.parse(d.actions || '[]'); } catch (_) {}
  const urgent = d.urgent === '1';
  const opt = {
    body: d.body || '', icon: 'icon-192.png', badge: 'badge-72.png', lang: 'ar', dir: 'auto',
    tag: d.tag || undefined, renotify: !!d.tag, requireInteraction: urgent,
    vibrate: urgent ? [400, 150, 400, 150, 800] : [200, 100, 200],
    data: { url: d.url || '', ack: d.ack || '' }, actions: actions.map(a => ({ action: String(a.action), title: String(a.title) }))
  };
  e.waitUntil((async () => {
    await self.registration.showNotification(d.title || 'Assiut Trauma Hospital', opt);
    if (d.ack) { try { await fetch(d.ack, { mode: 'no-cors' }); } catch (_) {} }   // ✓ the alert reached this phone (calls)
    for (const c of await clients.matchAll({ type: 'window', includeUncontrolled: true })) c.postMessage({ t: 'pushed', tag: d.tag || '' });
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
