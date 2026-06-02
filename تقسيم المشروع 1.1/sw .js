// ══════════════════════════════════════════
// Wardan Ride — Service Worker v23 (Updated)
// ══════════════════════════════════════════

const CACHE_NAME    = 'wardan-ride-v23';
const OFFLINE_URL   = '/offline.html';
const TILE_CACHE    = 'wardan-tiles-v1';
const TILE_MAX      = 50;   // الحد الأقصى لعدد الـ tiles المخزنة

// الملفات الأساسية للتطبيق (App Shell) بعد التقسيم
const APP_SHELL = [
  '/',
  '/index.html',
  '/app.js',
  '/style.css',
  '/manifest.json',
  OFFLINE_URL
];

// ──────────────────────────────────────────
// INSTALL — تخزين App Shell
// ──────────────────────────────────────────
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

// ──────────────────────────────────────────
// ACTIVATE — حذف الكاشات القديمة
// ──────────────────────────────────────────
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(k => k !== CACHE_NAME && k !== TILE_CACHE)
          .map(k => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

// ──────────────────────────────────────────
// FETCH — استراتيجية الكاش أو الشبكة مع معالجة الخرائط والـ Offline
// ──────────────────────────────────────────
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  // 1. إذا كان الطلب لخريطة (Tile)
  if (url.host.includes('tile.openstreetmap.org') || url.host.includes('basemaps.cartocdn.com')) {
    event.respondWith(handleTileFetch(event.request));
    return;
  }

  // 2. الطلبات العادية للتطبيق
  event.respondWith(
    caches.match(event.request).then(response => {
      if (response) return response;

      return fetch(event.request).catch(() => {
        // إذا فشل الاتصال بالشبكة وكان الطلب لصفحة HTML، اعرض صفحة الـ Offline
        if (event.request.headers.get('accept').includes('text/html')) {
          return caches.match(OFFLINE_URL);
        }
      });
    })
  );
});

async function handleTileFetch(request) {
  const cache = await caches.open(TILE_CACHE);
  const cachedResponse = await cache.match(request);
  if (cachedResponse) return cachedResponse;

  try {
    const response = await fetch(request);
    await cache.put(request, response.clone());
    await evictOldTiles(cache);
    return response;
  } catch (_) {
    return new Response(
      atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='),
      { headers: { 'Content-Type': 'image/png' } }
    );
  }
}

async function evictOldTiles(cache) {
  const keys = await cache.keys();
  if (keys.length <= TILE_MAX) return;

  const toDelete = keys.length - TILE_MAX;
  await Promise.all(
    keys.slice(0, toDelete).map(key => cache.delete(key))
  );
}

// ──────────────────────────────────────────
// NOTIFICATION CLICK — فتح التطبيق عند النقر
// ──────────────────────────────────────────
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const targetUrl = '/';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const client of list) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
