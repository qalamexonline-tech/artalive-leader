// Art Alive Leader Service Worker - PWA Standalone Support
const CACHE_NAME = 'art-alive-leader-v24';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  // Only handle GET requests
  if (event.request.method !== 'GET') return;
  // Network first strategy to preserve real-time updates while satisfying PWA criteria
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});
