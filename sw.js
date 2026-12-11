'use strict';

const CACHE_NAME = 'precon-app-v69';
const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './documents.js',
  './utils.js',
  './storage.js',
  './photos.js',
  './pdf.js',
  './app.js',
  './manifest.webmanifest',
  './assets/fonts/Arlen-Light.otf',
  './assets/fonts/Arlen-Regular.otf',
  './assets/fonts/Arlen-Bold.otf',
  './assets/fonts/Alkaline-Bold.woff2',
  './assets/fonts/DIN-Condensed-Variable.woff2',
  './assets/fonts/SpicyRice-Regular.ttf',
  './assets/absolute-aluminum_badge-color.svg',
  './assets/apple-touch-icon.png',
  './assets/absolute-aluminum-logo.png'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
  );
  self.clients.claim();
});

// On a weak job-site signal a request can hang far longer than this. When a cached copy
// exists, serve it after this wait instead of leaving the app stuck on a blank screen.
const NETWORK_TIMEOUT_MS = 3000;

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const request = event.request;
  // The async wrapper turns a synchronous Request/fetch error into a rejection.
  const network = (async () => fetch(new Request(request, { cache: 'no-cache' })))();
  // Keep updating the cache even if the cached copy was served after the timeout.
  event.waitUntil(updateCache(request, network));
  event.respondWith(networkFirst(request, network));
});

/* Store a fresh same-origin response so the next offline or slow load gets it. */
async function updateCache(request, network) {
  try {
    const response = await network;
    if (response && response.ok && new URL(request.url).origin === self.location.origin) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, response.clone());
    }
  } catch (_) {
    // Offline or failed: the cached copy stays as it is.
  }
}

/* Prefer the network, but use the cached copy if the network fails or is too slow. */
async function networkFirst(request, network) {
  const cached = await caches.match(request);
  if (!cached) {
    try {
      return await network;
    } catch (err) {
      if (request.mode === 'navigate') {
        const shell = await caches.match('./index.html');
        if (shell) return shell;
      }
      throw err;
    }
  }

  let timer;
  const timeout = new Promise(resolve => { timer = setTimeout(() => resolve(cached), NETWORK_TIMEOUT_MS); });
  try {
    return await Promise.race([network.catch(() => cached), timeout]);
  } finally {
    clearTimeout(timer);
  }
}
