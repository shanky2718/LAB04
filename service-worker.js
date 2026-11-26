/**
 * ASTRARESQ – SERVICE WORKER
 * Implements Task 1 & Parameter P5 Lifecycle
 * 
 * Cache Strategy: Cache-First for static assets, Network-First for dynamic requests
 * Offline Fallback: Full standalone application shell available offline
 * Cache Migration: Supports genuine v1 to v2 cache upgrade and old cache purging in activate
 */

// Active cache names derived from Parameter P5
let CACHE_VERSION = 'v1';
let REGISTER_NUMBER = '247'; // Default R, dynamically configurable via client message
let CACHE_NAME = `astraresq-${REGISTER_NUMBER}-${CACHE_VERSION}`;

const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './worker.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

// 1. INSTALL EVENT – Pre-cache Application Shell
self.addEventListener('install', (event) => {
  console.log(`[ServiceWorker] Install event fired for cache: ${CACHE_NAME}`);
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => {
        console.log('[ServiceWorker] Caching App Shell assets');
        return cache.addAll(APP_SHELL_ASSETS);
      })
      .then(() => {
        // Activate worker immediately without waiting for page refresh
        return self.skipWaiting();
      })
      .catch((error) => {
        console.error('[ServiceWorker] Install/Caching failed:', error);
      })
  );
});

// 2. ACTIVATE EVENT – Cleanup Old Cache Versions (v1 -> v2 Migration)
self.addEventListener('activate', (event) => {
  console.log(`[ServiceWorker] Activate event fired. Current active cache: ${CACHE_NAME}`);
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames.map((existingCache) => {
            // Delete any cache that belongs to astraresq but does not match current CACHE_NAME
            if (existingCache.startsWith('astraresq-') && existingCache !== CACHE_NAME) {
              console.log(`[ServiceWorker] Deleting legacy cache version: ${existingCache}`);
              return caches.delete(existingCache);
            }
          })
        );
      })
      .then(() => {
        console.log('[ServiceWorker] Claiming all clients for immediate control');
        return self.clients.claim();
      })
  );
});

// 3. FETCH EVENT – Cache-First with Network Fallback
self.addEventListener('fetch', (event) => {
  // Only handle GET requests
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request)
      .then((cachedResponse) => {
        if (cachedResponse) {
          // Return cached asset immediately
          return cachedResponse;
        }

        // Clone request stream because it can only be consumed once
        const fetchRequest = event.request.clone();

        return fetch(fetchRequest)
          .then((networkResponse) => {
            // Check if valid response
            if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== 'basic') {
              return networkResponse;
            }

            // Clone response to put one in cache and return the other
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseToCache);
            });

            return networkResponse;
          })
          .catch((error) => {
            console.warn('[ServiceWorker] Network fetch failed, offline fallback engaged for:', event.request.url);
            // Fallback to index.html for navigation requests
            if (event.request.mode === 'navigate') {
              return caches.match('./index.html');
            }
            throw error;
          });
      })
  );
});

// 4. MESSAGE LISTENER – Live Cache Upgrade (v1 -> v2) & R-reconfiguration
self.addEventListener('message', (event) => {
  if (!event.data) return;

  if (event.data.action === 'SET_CONFIG') {
    if (event.data.registerNumber) {
      REGISTER_NUMBER = event.data.registerNumber;
    }
    if (event.data.version) {
      CACHE_VERSION = event.data.version;
    }
    CACHE_NAME = `astraresq-${REGISTER_NUMBER}-${CACHE_VERSION}`;
    console.log(`[ServiceWorker] Cache configuration updated to: ${CACHE_NAME}`);
  }

  if (event.data.action === 'UPGRADE_TO_V2') {
    CACHE_VERSION = 'v2';
    const oldCacheName = CACHE_NAME;
    CACHE_NAME = `astraresq-${REGISTER_NUMBER}-v2`;
    console.log(`[ServiceWorker] Upgrading cache from ${oldCacheName} to ${CACHE_NAME}`);

    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL_ASSETS))
      .then(() => caches.delete(oldCacheName))
      .then(() => {
        event.ports[0].postMessage({
          success: true,
          oldCache: oldCacheName,
          newCache: CACHE_NAME,
          message: `Successfully migrated from ${oldCacheName} to ${CACHE_NAME}`
        });
      })
      .catch((err) => {
        event.ports[0].postMessage({ success: false, error: err.message });
      });
  }
});
