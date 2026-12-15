// ZARN service worker: makes ZARN installable and shows a friendly screen when offline.
// Pages and data always come fresh from the network (chat must never show stale messages).
const CACHE = 'zarn-v3';
const OFFLINE = '/zarn-offline.html';
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll([OFFLINE, '/zarn-icons/logo-192.png'])).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== 'zarn-nav').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// Share to ZARN: another app sends text, a link or files here. Keep them in this browser (any size) and open the Share screen to choose where they go.
function shareDb() {
  return new Promise((ok, no) => { const r = indexedDB.open('zarn-share', 1); r.onupgradeneeded = () => r.result.createObjectStore('items', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
}
async function takeShare(request) {
  try {
    const form = await request.formData();
    const files = [];
    for (const f of form.getAll('files')) if (f && typeof f === 'object' && f.size !== undefined) files.push({ name: f.name || 'file', type: f.type || 'application/octet-stream', blob: f });
    const id = crypto.randomUUID();
    const db = await shareDb();
    await new Promise((ok, no) => {
      const tx = db.transaction('items', 'readwrite'), st = tx.objectStore('items'), old = Date.now() - 864e5;
      st.openCursor().onsuccess = e => { const c = e.target.result; if (c) { if (c.value.at < old) c.delete(); c.continue(); } };
      st.put({ id, title: String(form.get('title') || ''), text: String(form.get('text') || ''), url: String(form.get('url') || ''), files, at: Date.now() });
      tx.oncomplete = ok; tx.onerror = () => no(tx.error);
    });
    return Response.redirect(new URL('/zarn/share?id=' + id, self.location.origin).href, 303);
  } catch (_) {
    return Response.redirect(new URL('/zarn/share', self.location.origin).href, 303);
  }
}
self.addEventListener('fetch', e => {
  if (e.request.method === 'POST' && new URL(e.request.url).pathname === '/zarn/share-target') { e.respondWith(takeShare(e.request)); return; }
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE)));
});

// Push: show the notification and put the unread count on the app icon. Skipped when ZARN is already open and visible (the app plays its own chime).
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) {}
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (wins.some(w => w.visibilityState === 'visible')) return;
    if (self.navigator.setAppBadge && d.unread) { try { await self.navigator.setAppBadge(d.unread); } catch (_) {} }
    await self.registration.showNotification(d.title || 'ZARN', {
      body: d.body || '', tag: d.tag, icon: '/zarn-icons/logo-192.png', badge: '/zarn-icons/logo-192.png',
      data: { url: d.url || '/zarn', channel: d.channel }, renotify: true,
      requireInteraction: !!d.call, vibrate: d.call ? [300, 150, 300, 150, 300] : undefined,
    });
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/zarn';
  e.waitUntil((async () => {
    // Remember where to go: on iPhone a closed app always opens at its home page, so the app reads this when it starts.
    try { const c = await caches.open('zarn-nav'); await c.put('/__nav', new Response(JSON.stringify({ url, at: Date.now() }))); } catch (_) {}
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const w = wins.find(c => c.url.includes('/zarn'));
    if (w) { try { await w.focus(); } catch (_) {} w.postMessage({ type: 'zarn-open', url }); return; }
    await self.clients.openWindow(url);
  })());
});
