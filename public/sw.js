const CACHE_VERSION = 'qurtaba-pwa-v2';
const SHELL_ASSETS = [
  '/',
  '/index.html',
  '/login.html',
  '/dashboard.html',
  '/students.html',
  '/fees.html',
  '/collect-fee.html',
  '/attendance.html',
  '/mark-attendance.html',
  '/attendance-reports.html',
  '/transaction-history.html',
  '/exams.html',
  '/results.html',
  '/staff.html',
  '/settings.html',
  '/offline.html',
  '/shared.css',
  '/shared.js',
  '/public.css',
  '/public.js',
  '/offline-adapter.js',
  '/logo.jpg',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) =>
        Promise.allSettled(
          SHELL_ASSETS.map((url) =>
            cache.add(new Request(url, { cache: 'reload' })).catch(() => {})
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Let API requests pass directly to network (offline-adapter.js handles IndexedDB cache + queue)
  if (url.pathname.startsWith('/api/')) {
    return;
  }

  // Same-origin pages & assets: stale-while-revalidate with offline fallback
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const networkFetch = fetch(req)
          .then((res) => {
            if (res && res.status === 200 && res.type === 'basic') {
              const copy = res.clone();
              caches.open(CACHE_VERSION).then((cache) => cache.put(req, copy));
            }
            return res;
          })
          .catch(() => {
            if (cached) return cached;
            if (req.mode === 'navigate') {
              return caches.match('/offline.html');
            }
            return new Response('Offline', { status: 503 });
          });

        return cached || networkFetch;
      })
    );
  }
});
