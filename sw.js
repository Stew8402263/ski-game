// Update-first service worker. It stores nothing; it only makes every request
// for the game's own files ask the server "has this changed?" so a new
// version always wins over the phone's cache. Offline support is Milestone 11.

self.addEventListener('install', () => {
  // @ts-ignore service worker global
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  // @ts-ignore service worker global
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  // @ts-ignore service worker event
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // @ts-ignore service worker event
  event.respondWith(
    fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).catch(() => fetch(req)),
  );
});
