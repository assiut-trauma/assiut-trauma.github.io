/* Trauma ER — service worker: shows the alerts (even when the app is closed) and keeps the app shell offline-ready */
const V = 'tdy-fast-11.3a';
/* v5.1 ⚡ the app's screens (app.html) are kept on the phone: it opens at once, even with weak internet.
   A new version on GitHub = a new V here → the phone takes all the files again (fresh) and uses them from the next opening;
   the app also checks version.json and offers "Update now". Data always comes from the hospital server (never kept here). */
/* v12.2: the first page (index.html) changed → this line makes the phones take it again */
/* v12.5: changed again (it opens the newest version by itself; a version page that is not kept yet comes from GitHub, never the first page inside itself) */
/* v11.3 📴 pictures of the AO book, fonts and the QR reader: kept for good (a new version does not download them again) */
const K = 'tdy-keep-1', FAR = /^(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net)$/;
const CORE = ['./', 'index.html', 'app.html', 'rounding.html', 'config.js', 'manifest.webmanifest', 'icon-192.png', 'badge-72.png', 'hero.jpg', 'designer.jpg', 'alert.wav'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(V).then(c => Promise.all(CORE.map(u => fetch(/\.(html|js)$/.test(u) ? u + '?n=' + Date.now() : u, { cache: 'reload' }).then(r => r.ok ? c.put(u, r) : null).catch(() => null))))); });
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== V && k !== K) {
    try { const o = await caches.open(k), n = await caches.open(V); for (const q of await o.keys()) if (/\/v\/[\d.]+\/((app|rounding)\.html|app-\w+\.js)$/.test(new URL(q.url).pathname)) await n.put(q, await o.match(q)); } catch (_) {}   // the version in use stays on the phone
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
    const hit = await c.match(key) || (e.request.mode === 'navigate' && !/(^|\/)(app|rounding)\.html$/.test(key) ? await c.match('index.html') : null);
    if (hit) return hit;
    try { const r = await fetch(e.request); if (r.ok) c.put(key, r.clone()); return r; }
    catch (err) { if (/^v\/.*rounding\.html$/.test(key)) return (await c.match('rounding.html')) || Response.error(); if (/\.js$/.test(key)) return Response.error(); if (/^v\//.test(key)) return (await c.match('app.html')) || Response.error(); return (key === 'rounding.html' ? null : await c.match('index.html')) || Response.error(); }
  })());
});

/* v12.5: the two quick buttons that fit his work, written by the app */
const quick = async () => { try { const h = await (await caches.open(K)).match('/quick-btn'); if (h) return await h.json(); } catch (_) {} return DUTY_BTN; };
/* v12.3: "On duty" stays in the list of notifications while he is on duty (it can be swiped away: it comes back with the next check); Android shows the two buttons */
const DUTY_BTN = [{ action: 'pg-home', title: 'Open · فتح' }, { action: 'pg-duty', title: 'Who is on duty · النوبتجية' }];
/* an alert arrives (sent by Apps Script through Firebase) */
self.addEventListener('push', e => {
  let j = {};
  try { j = e.data ? e.data.json() : {}; } catch (_) { j = { data: { body: e.data ? e.data.text() : '' } }; }
  const d = j.data || j.notification || j || {};
  let actions = []; try { actions = JSON.parse(d.actions || '[]'); } catch (_) {}
  /* v11.7 the quiet check of a person on duty: no sound; the answer tells the hospital that this phone has internet */
  if (d.quiet === '1') {
    e.waitUntil((async () => {
      /* v11.8: the notification first (an iPhone takes the permission away from an app that does not show one) */
      await self.registration.showNotification('Assiut Trauma Hospital app', { body: [d.title, d.body].filter(Boolean).join(' · ') + '\n\u200FDesigned By AlMaNy', icon: 'icon-192.png', badge: 'badge-72.png', tag: 'duty-ok', renotify: false, silent: true, requireInteraction: true, timestamp: Date.now(), data: { url: 'page=home' }, actions: await quick() });
      if (d.ack) { try { await fetch(d.ack, { mode: 'no-cors' }); } catch (_) {} }
    })()); return;
  }
  bg(e, async () => { await drain(); await refresh(d.url); });      // v12.3: awake for a moment → what waits is sent, the lists and this patient are renewed (the only way on an iPhone while the app is closed)
  const urgent = d.urgent === '1';
  const opt = {
    body: d.body || '', icon: 'icon-192.png', badge: 'badge-72.png', lang: 'ar', dir: 'auto',
    tag: d.tag || undefined, renotify: !!d.tag, requireInteraction: urgent || /^call-/.test(d.tag || ''), silent: false, timestamp: +d.ts || Date.now(),   // v9.9: always rings (never silent), calls stay until he taps
    vibrate: urgent ? [500, 150, 500, 150, 500, 150, 900] : [300, 120, 300],
    data: { url: d.url || '', ack: d.ack || '' }, actions: actions.map(a => ({ action: String(a.action), title: String(a.title) }))
  };
  e.waitUntil((async () => {
    await self.registration.showNotification(d.title || 'Assiut Trauma Hospital app', opt);
    const wins = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (d.ack) { try { await fetch(d.ack + (wins.length ? '' : '&closed=1'), { mode: 'no-cors' }); } catch (_) {} }   // ✓ the alert reached this phone (v11.8: and whether the app was closed)
    for (const c of wins) c.postMessage({ t: 'pushed', tag: d.tag || '', at: Date.now() });          // v10.2: with its time — a frozen app gets it only when it is opened (then: no late sound)
  })());
});

/* tap on the alert (or on one of its buttons) → open the app at that patient */
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const pg = /^pg-(\w+)$/.exec(e.action || ''), act = pg ? '' : (e.action || ''), url = pg ? 'page=' + pg[1] : (e.notification.data && e.notification.data.url) || '', ack = (e.notification.data && e.notification.data.ack) || '';
  e.waitUntil((async () => {
    if (ack) { try { await fetch(ack + '&seen=1' + (act === 'coming' ? '&coming=1' : ''), { mode: 'no-cors' }); } catch (_) {} }   // 👁 seen / 🏃 coming
    for (const c of await clients.matchAll({ type: 'window', includeUncontrolled: true })) {
      if (new URL(c.url).origin === location.origin) { c.postMessage({ t: 'open', url, action: act }); return c.focus(); }
    }
    return clients.openWindow('./' + (url ? '?' + url + (act ? '&do=' + encodeURIComponent(act) : '') : ''));
  })());
});

/* ===== v12.3 📮 the courier: what was sent from this phone and did not reach the hospital goes on by itself — after a sign-out, after the app is closed
   · 'ter-out' (c = changes and registrations · d = what was delivered or refused, for the app to read · f = fresh lists · m = who is signed in now) · 'ter-upq' = photos
   · every item carries its own delivery key (Interns.gs apiOutKey23): it can only deliver, in the name of the one who sent it
   · Android/PC: the browser wakes this worker when the internet is back ("sync"), and from time to time ("periodicsync"). iPhone: only when an alert arrives or the app is opened. */
const DB = {}, idb = (n, st) => DB[n] || (DB[n] = new Promise((res, rej) => { const r = indexedDB.open(n, 1); r.onupgradeneeded = () => st.forEach(([k, o]) => { if (!r.result.objectStoreNames.contains(k)) r.result.createObjectStore(k, o); }); r.onsuccess = () => { r.result.onversionchange = r.result.onclose = () => { try { r.result.close(); } catch (_) {} delete DB[n]; }; res(r.result); }; r.onerror = () => { delete DB[n]; rej(r.error); }; }));
const outDb = () => idb('ter-out', [['c', { keyPath: 'key' }], ['d', { keyPath: 'key' }], ['f', { keyPath: 'key' }], ['m', undefined]]), upDb = () => idb('ter-upq', [['q', { keyPath: 'key' }]]), keptDb = () => idb('ter-kept', [['k', undefined]]), ptDb = () => idb('ter-pt', [['p', undefined]]);
const ask = (db, st, mode, f) => new Promise((res, rej) => { let r; const t = db.transaction(st, mode); r = f(t.objectStore(st)); t.oncomplete = () => res(r && r.result); t.onerror = t.onabort = () => rej(t.error); });
const post = async (u, body, ms) => { const c = new AbortController(), tm = setTimeout(() => c.abort(), ms || 120000); try { const r = await fetch(u, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow', credentials: 'omit', cache: 'no-store', signal: c.signal }); return JSON.parse(await r.text()); } finally { clearTimeout(tm); } };
const tell = async m => { for (const c of await clients.matchAll({ type: 'window', includeUncontrolled: true })) c.postMessage(m); };
const lock = (n, o, f) => self.navigator.locks ? self.navigator.locks.request(n, o, f) : f(1);
const bg = (e, f) => e.waitUntil(f().catch(() => {}));
let DR = null; const drain = () => DR || (DR = drain0().finally(() => { DR = null; }));
async function waiting() {
  const C = (await ask(await outDb(), 'c', 'readonly', s => s.getAll())) || [], Q = (await ask(await upDb(), 'q', 'readonly', s => s.getAll())) || [];
  return C.map(x => ({ x, key: x.key, src: 'c' })).concat(Q.map(q => ({ src: 'q', key: q.key, x: { key: q.key, who: q.who, k: q.k, u: q.u, at: q.at, fn: 'apiUpload', args: [q.id, { kind: q.kind, caption: q.caption, dx: q.dx, data: q.data, replaces: q.replaces || '' }] } }))).filter(i => i.x.k && i.x.u && Date.now() - i.x.at < (i.x.br ? 1 : 14) * 864e5 && (i.x.no || 0) < 8).sort((a, b) => (a.src === b.src ? a.x.at - b.x.at : a.src === 'c' ? -1 : 1));
}
async function drain0() {
  if (self.navigator.onLine === false) return 1;
  let left = 0, held = [];
  const one = (i, o) => lock('ter-out:' + (i.x.br ? 'br' : i.key), o, async l => {
    if (!l) { held.push(i); return; }
    const db = i.src === 'c' ? await outDb() : await upDb(), st = i.src; if (!(await ask(db, st, 'readonly', s => s.count(i.key)))) return;      // the app delivered it itself
    const x = i.x, auth = { r: x.who, k: x.k }; let j;
    try { j = await post(x.u, x.br ? { br: 1, fn: 'api_br23_send', args: [x.k, x.fn, x.args] } : { fn: x.fn, args: [auth].concat(x.args), rid: x.key }); } catch (_) { left++; return; }
    if (x.br) {      /* v12.4 Bedside Rounding: saved → done · busy → later · refused or a question → it stays in his list, he sees why when he opens the page */
      const r = ((j && j.r && j.r.results) || [])[0] || {}, late = r.busy || r.retry || (j && /BUSY|LOCK|timeout|try again|Service/i.test(String(j.__e || '')));
      if (r.ok) { await ask(await outDb(), 'd', 'readwrite', s => s.put({ key: x.key, who: x.who, br: x.br, id: x.id, at: Date.now(), ok: true })); await ask(db, st, 'readwrite', s => s.delete(i.key)); await tell({ t: 'out', key: x.key, ok: true, br: x.br, id: x.id }); return; }
      left++; if (!late) { x.no = 99; await ask(db, st, 'readwrite', s => s.put(x)); } return;
    }
    const m = j && j.__e != null ? String(j.__e) : '', a = j && j.r, code = m || (a && a.ok === false ? String(a.code || 'ERR') : '');
    if (/too many|simultaneous|try again later|BUSY|LOCK|timeout|Service/i.test(code)) { left++; return; }
    if (/AUTH:|ERR_SRV_OLD|ERR_NO_PERM/.test(m)) { left++; if (st === 'c') { x.no = (x.no || 0) + 1; await ask(db, st, 'readwrite', s => s.put(x)); } return; }      // stays on the phone: it goes when he opens the app again
    const d = { key: x.key, who: x.who, fn: x.fn, at: Date.now(), ok: !code, code: code.slice(0, 80), n: (a && a.patient && a.patient.SystemNumber) || '' }; if (code) { d.args = st === 'c' ? x.args : [x.args[0]]; d.dup = (a && a.dup) || null; }
    await ask(await outDb(), 'd', 'readwrite', s => s.put(d)); await ask(db, st, 'readwrite', s => s.delete(i.key));
    if (!code && x.fn === 'apiRegister' && a && a.after && a.patient) { try { await post(x.u, { fn: 'apiRegAfter', args: [auth, a.patient.InternalID] }); } catch (_) {} }
    await tell({ t: 'out', key: x.key, ok: !code, fn: x.fn });
  });
  const L = await waiting();
  for (const i of L.filter(i => i.src === 'c')) await one(i, { ifAvailable: true });                      // changes: in their order
  const P = L.filter(i => i.src === 'q'); await Promise.all([0, 1].map(async () => { while (P.length) await one(P.shift(), { ifAvailable: true }); }));
  const H = held; held = []; for (const i of H) { const c = new AbortController(), tm = setTimeout(() => c.abort(), 25000); try { await one(i, { signal: c.signal }); } catch (_) { left++; } clearTimeout(tm); }      // the app was sending it: wait; if the app was closed in the middle, it goes on here
  return left;
}
/* the lists of the one who is signed in, while the app is closed (his app asks by itself while it is open) */
let RF = 0;
async function refresh(url) {
  const m = await ask(await outDb(), 'm', 'readonly', s => s.get('me')); if (!m || !m.auth || !m.u) return;
  if ((await clients.matchAll({ type: 'window', includeUncontrolled: true })).some(c => c.visibilityState === 'visible')) return;
  const id = (/(?:^|[?&])(?:id|p)=([^&]+)/.exec(url || '') || [])[1], B = [];
  if (Date.now() - RF > 90000) (m.list || []).forEach(l => B.push(Object.assign({ args: [m.auth].concat(l.a || []) }, l)));
  if (id) ['apiPatient', 'apiDxGet'].forEach(fn => B.push({ fn, args: [m.auth, decodeURIComponent(id)], pt: fn + '|' + decodeURIComponent(id) }));
  if (!B.length) return; if (B.length > 2) RF = Date.now();
  const j = await post(m.u, { batch: B.map(b => ({ fn: b.fn, args: b.args })) }, 60000), now = Date.now(); if (!j || !Array.isArray(j.b)) return;
  if (j.b.some(a => /AUTH:/.test(String((a || {}).__e || '')))) { await ask(await outDb(), 'm', 'readwrite', s => s.delete('me')); return; }
  const m2 = await ask(await outDb(), 'm', 'readonly', s => s.get('me')); if (!m2 || m2.who !== m.who) return;      // he signed out meanwhile
  for (let i = 0; i < B.length; i++) { const r = (j.b[i] || {}).r, b = B[i]; if (!r || r.ok === false || r.code || r.notFound || r.lite) continue;
    if (b.pt) await ask(await ptDb(), 'p', 'readwrite', s => s.put({ v: r, at: now }, b.pt)); else if (b.k) await ask(await keptDb(), 'k', 'readwrite', s => s.put({ at: now, s: JSON.stringify(r) }, b.k)); else await ask(await outDb(), 'f', 'readwrite', s => s.put({ key: m.who + '|' + b.f, who: m.who, f: b.f, at: now, v: JSON.stringify(r) })); }
}
/* the pictures and fonts of the first setup: finished here when the app is closed in the middle */
async function keepAll(list) { const c = await caches.open(K); if (list) await c.put('/keep-list', new Response(JSON.stringify(list))); else { const h = await c.match('/keep-list'); if (!h) return; list = await h.json(); }
  let bad = 0; for (const u of list) if (!(await c.match(u))) { try { const r = await fetch(u, { mode: 'cors', credentials: 'omit' }); if (r.ok) await c.put(u, r); else bad++; } catch (_) { bad++; } } if (!bad) await c.delete('/keep-list'); return bad; }
self.addEventListener('message', e => { const d = e.data || {}; if (d.t === 'drain') bg(e, drain); else if (d.t === 'keep') bg(e, () => keepAll(d.list)); });
self.addEventListener('sync', e => { if (e.tag === 'ter-out') e.waitUntil(drain().then(n => { if (n && !e.lastChance) throw new Error('later'); })); else if (e.tag === 'ter-keep') e.waitUntil(keepAll().then(n => { if (n && !e.lastChance) throw new Error('later'); })); });
self.addEventListener('periodicsync', e => { if (e.tag === 'ter-refresh') bg(e, async () => { await drain(); RF = 0; await refresh(''); }); });
