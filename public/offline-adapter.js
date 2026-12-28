/* =========================================================================
   Qurtaba Academy — Offline-First IndexedDB Adapter & Sync Queue (Browser/Mobile)
   Provides:
   1. Persistent IndexedDB local cache for GET /api/* responses (works offline on mobile & PC)
   2. Persistent IndexedDB offline mutation queue for POST/PUT/PATCH/DELETE when offline
   3. Automatic background replay when connectivity returns
   4. Automatic Authorization Bearer header injection for authenticated API calls
   5. PWA Service Worker registration & install prompt management
   ========================================================================= */

(function () {
  if (typeof window === 'undefined') return;

  const DB_NAME = 'qurtaba_academy_offline_db';
  const DB_VERSION = 1;
  const CACHE_STORE = 'api_cache';
  const QUEUE_STORE = 'offline_mutations';

  let dbPromise = null;
  let deferredInstallPrompt = null;

  function openOfflineDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('IndexedDB not supported'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(CACHE_STORE)) {
          db.createObjectStore(CACHE_STORE, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(QUEUE_STORE)) {
          const store = db.createObjectStore(QUEUE_STORE, { keyPath: 'id', autoIncrement: true });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function idbPut(storeName, value) {
    try {
      const db = await openOfflineDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put(value);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      return false;
    }
  }

  async function idbGet(storeName, key) {
    try {
      const db = await openOfflineDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).get(key);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return null;
    }
  }

  async function idbGetAll(storeName) {
    try {
      const db = await openOfflineDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return [];
    }
  }

  async function idbDelete(storeName, key) {
    try {
      const db = await openOfflineDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).delete(key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    } catch {
      return false;
    }
  }

  const nativeFetch = window.fetch.bind(window);

  async function flushOfflineQueue() {
    if (!navigator.onLine) return { synced: 0, remaining: (await idbGetAll(QUEUE_STORE)).length };
    const items = await idbGetAll(QUEUE_STORE);
    let synced = 0;
    for (const item of items) {
      try {
        const token = localStorage.getItem('qurtaba_token');
        const headers = Object.assign({ 'Content-Type': 'application/json' }, item.headers || {});
        if (token && !headers['Authorization']) {
          headers['Authorization'] = `Bearer ${token}`;
        }
        const res = await nativeFetch(item.url, {
          method: item.method,
          headers,
          body: item.body || undefined,
        });
        if (res.ok || (res.status >= 400 && res.status < 500)) {
          await idbDelete(QUEUE_STORE, item.id);
          synced++;
        } else {
          break;
        }
      } catch {
        break;
      }
    }
    const remaining = (await idbGetAll(QUEUE_STORE)).length;
    updateStatusBanner();
    return { synced, remaining };
  }

  // Intercept window.fetch for /api/* calls to add offline cache + IndexedDB queue + auth token
  window.fetch = async function (input, init) {
    const urlStr = typeof input === 'string' ? input : input instanceof Request ? input.url : String(input);
    const isApiCall = urlStr.startsWith('/api/') || urlStr.includes('/api/');
    const method = ((init && init.method) || (input instanceof Request ? input.method : 'GET')).toUpperCase();

    // Auto-inject JWT Authorization header on /api calls if logged in
    let finalInit = init ? { ...init } : {};
    if (isApiCall) {
      const token = localStorage.getItem('qurtaba_token');
      if (token) {
        const headers = new Headers(finalInit.headers || (input instanceof Request ? input.headers : undefined));
        if (!headers.has('Authorization')) {
          headers.set('Authorization', `Bearer ${token}`);
        }
        finalInit.headers = headers;
      }
    }

    if (!isApiCall) {
      return nativeFetch(input, init);
    }

    // Handle GET requests with network-first + IndexedDB fallback
    if (method === 'GET') {
      try {
        const response = await nativeFetch(input, finalInit);
        if (response.ok) {
          const clone = response.clone();
          clone
            .text()
            .then((text) => {
              idbPut(CACHE_STORE, {
                key: urlStr,
                body: text,
                status: response.status,
                updatedAt: new Date().toISOString(),
              });
            })
            .catch(() => {});
        }
        return response;
      } catch (networkErr) {
        const cached = await idbGet(CACHE_STORE, urlStr);
        if (cached) {
          return new Response(cached.body, {
            status: 200,
            headers: { 'Content-Type': 'application/json', 'X-Qurtaba-Offline-Cache': 'HIT' },
          });
        }
        throw networkErr;
      }
    }

    // Handle mutations (POST/PUT/PATCH/DELETE) except login/upload
    const isAuthOrUpload = urlStr.includes('/api/auth/') || urlStr.includes('/api/upload');
    try {
      return await nativeFetch(input, finalInit);
    } catch (networkErr) {
      if (!isAuthOrUpload && !navigator.onLine) {
        const bodyStr = typeof finalInit.body === 'string' ? finalInit.body : null;
        await idbPut(QUEUE_STORE, {
          url: urlStr,
          method,
          body: bodyStr,
          createdAt: new Date().toISOString(),
        });
        updateStatusBanner();
        return new Response(
          JSON.stringify({
            offlineQueued: true,
            message: 'Saved offline in device IndexedDB. Will sync automatically when connection returns.',
          }),
          {
            status: 202,
            headers: { 'Content-Type': 'application/json', 'X-Qurtaba-Offline-Queued': 'true' },
          }
        );
      }
      throw networkErr;
    }
  };

  async function updateStatusBanner() {
    const badge = document.getElementById('qurtaba-net-badge');
    if (!badge) return;
    const online = navigator.onLine;
    const queued = (await idbGetAll(QUEUE_STORE)).length;
    if (!online) {
      badge.innerHTML = `<span class="inline-block w-2 h-2 rounded-full bg-amber-400"></span> Offline${queued ? ` (${queued} queued)` : ''}`;
      badge.style.background = 'rgba(245, 158, 11, 0.16)';
      badge.style.color = '#b45309';
    } else if (queued > 0) {
      badge.innerHTML = `<span class="inline-block w-2 h-2 rounded-full bg-blue-500 animate-pulse"></span> Syncing (${queued})`;
      badge.style.background = 'rgba(59, 130, 246, 0.14)';
      badge.style.color = '#1d4ed8';
    } else {
      badge.innerHTML = `<span class="inline-block w-2 h-2 rounded-full bg-emerald-500"></span> Local Ready`;
      badge.style.background = 'rgba(16, 185, 129, 0.14)';
      badge.style.color = '#047857';
    }
  }

  // Register Service Worker & Manifest link automatically on every page
  function setupPwa() {
    if (!document.querySelector('link[rel="manifest"]')) {
      const link = document.createElement('link');
      link.rel = 'manifest';
      link.href = '/manifest.webmanifest';
      document.head.appendChild(link);
    }
    if (!document.querySelector('meta[name="theme-color"]')) {
      const meta = document.createElement('meta');
      meta.name = 'theme-color';
      meta.content = '#3525cd';
      document.head.appendChild(meta);
    }
    if (!document.querySelector('link[rel="apple-touch-icon"]')) {
      const apple = document.createElement('link');
      apple.rel = 'apple-touch-icon';
      apple.href = '/icons/icon-192.png';
      document.head.appendChild(apple);
    }
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
      });
    }
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    const btn = document.getElementById('qurtaba-install-btn');
    if (btn) btn.classList.remove('hidden');
  });

  window.addEventListener('online', () => {
    flushOfflineQueue();
    updateStatusBanner();
  });
  window.addEventListener('offline', () => {
    updateStatusBanner();
  });

  window.QurtabaOffline = {
    isOnline: () => navigator.onLine,
    getPendingCount: async () => (await idbGetAll(QUEUE_STORE)).length,
    getPendingMutations: () => idbGetAll(QUEUE_STORE),
    syncNow: flushOfflineQueue,
    promptInstall: async () => {
      if (!deferredInstallPrompt) return false;
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      return choice && choice.outcome === 'accepted';
    },
    canInstall: () => Boolean(deferredInstallPrompt),
    updateStatusBanner,
  };

  setupPwa();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(updateStatusBanner, 300));
  } else {
    setTimeout(updateStatusBanner, 300);
  }
})();
