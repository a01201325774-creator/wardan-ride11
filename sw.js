// ══════════════════════════════════════════
// Wardan Ride — Service Worker v30
// ══════════════════════════════════════════
// ★ v30: إعادة كتابة كاملة:
//  - مفيش '/app.js' (الملف اتشال بعد التقسيم) — كان بيوقف التثبيت
//  - HTML: network-first عشان التحديثات توصل
//  - CSS/JS: stale-while-revalidate
//  - الصور وبلاطات الخريطة: cache-first
//  - طلبات Firebase وgstatic: مش بتتخزن (بيانات حيّة)
// ══════════════════════════════════════════

const VERSION    = 'v30.0.0';
const SHELL      = `wardan-shell-${VERSION}`;
const RUNTIME    = `wardan-runtime-${VERSION}`;
const TILE_CACHE = 'wardan-tiles-v2';
const OFFLINE_URL = '/offline.html';
const TILE_MAX   = 80;

const APP_SHELL = [
  '/',
  '/index.html',
  '/offline.html',
  '/manifest.json',
  '/css/app.css',
  '/css/components.css',
  '/css/wallet.css',
  '/js/app-main.js',
  '/js/bindings.js',
  '/js/ui-core.js',
  '/js/state.js',
  '/js/runtime.js',
  '/js/utils.js',
  '/js/firebase-config.js',
  '/js/firebase-listeners.js',
  '/js/trips.js',
  '/js/finance.js',
  '/js/money.js',
  '/js/wallet.js',
  '/js/map-service.js',
  '/js/gps-tracker.js',
  '/js/rider.js',
  '/js/driver.js',
  '/js/trip.js',
  '/js/chat.js',
  '/js/rating.js',
  '/js/profile.js',
  '/js/admin.js',
  '/js/notifications.js',
  '/js/auth.js',
  '/icon-96.png',
  '/icon-192.png',
  '/icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    // addAll بيفشل كله لو ملف واحد ناقص — بنضيف كل ملف لوحده
    await Promise.all(APP_SHELL.map(async url => {
      try { await cache.add(new Request(url, { cache: 'reload' })); }
      catch (e) { console.warn('SW: skip', url); }
    }));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(k => k !== SHELL && k !== RUNTIME && k !== TILE_CACHE)
      .map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

const isTile = host => host.includes('tile.openstreetmap.org') || host.includes('basemaps.cartocdn.com');
const isLive = host => host.includes('firebaseio.com') || host.includes('googleapis.com') ||
                       host.includes('gstatic.com') || host.includes('firebasedatabase.app');

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  if (isLive(url.host)) return;            // بيانات حيّة — متتخزنش
  if (isTile(url.host)) { event.respondWith(tileFetch(req)); return; }

  if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')) {
    event.respondWith(networkFirstHtml(req));
    return;
  }
  if (url.origin === self.location.origin) {
    event.respondWith(staleWhileRevalidate(req));
  }
});

async function networkFirstHtml(req) {
  try {
    const fresh = await fetch(req);
    const cache = await caches.open(SHELL);
    cache.put(req, fresh.clone());
    return fresh;
  } catch (e) {
    const cached = await caches.match(req);
    return cached || caches.match(OFFLINE_URL);
  }
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(RUNTIME);
  const cached = await cache.match(req);
  const network = fetch(req).then(res => {
    if (res && res.status === 200) cache.put(req, res.clone());
    return res;
  }).catch(() => null);
  return cached || (await network) || new Response('', { status: 504 });
}

async function tileFetch(req) {
  const cache = await caches.open(TILE_CACHE);
  const cached = await cache.match(req);
  if (cached) return cached;
  try {
    const res = await fetch(req);
    if (res && res.status === 200) {
      await cache.put(req, res.clone());
      await evictTiles(cache);
    }
    return res;
  } catch (e) {
    return new Response(
      atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='),
      { headers: { 'Content-Type': 'image/png' } }
    );
  }
}

async function evictTiles(cache) {
  const keys = await cache.keys();
  if (keys.length <= TILE_MAX) return;
  const extra = keys.length - TILE_MAX;
  await Promise.all(keys.slice(0, extra).map(k => cache.delete(k)));
}

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of list) {
      if ('focus' in client) return client.focus();
    }
    if (self.clients.openWindow) return self.clients.openWindow('/');
  })());
});
