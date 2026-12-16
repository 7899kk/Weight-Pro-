const CACHE_VERSION = 'weight-pro-aurora-v4';
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const DYNAMIC_CACHE = `${CACHE_VERSION}-dynamic`;

// Precache these critical routes for offline APK mode
const PRECACHE_URLS = [
  '/',
  '/manifest.json',
  '/app-logo.png',
];

// Static asset extensions — stale-while-revalidate (instant from cache,
// refreshed in the background so the next visit is always current)
const STATIC_EXTENSIONS = [
  '.js', '.css', '.png', '.jpg', '.jpeg', '.gif', '.svg', '.ico',
  '.woff', '.woff2', '.ttf', '.eot', '.webp', '.json',
];

// Install event — precache critical resources & skip waiting
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => {
      return cache.addAll(PRECACHE_URLS);
    }).then(() => {
      return self.skipWaiting();
    })
  );
});

// Activate event — clean up old caches & claim clients
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter((name) => !name.startsWith(CACHE_VERSION))
          .map((name) => caches.delete(name))
      );
    }).then(() => {
      return self.clients.claim();
    })
  );
});

// Determine if a request is for a static asset
function isStaticAsset(url) {
  const pathname = new URL(url).pathname;
  return STATIC_EXTENSIONS.some((ext) => pathname.endsWith(ext));
}

// Determine if a request is an API call
function isApiRequest(url) {
  return new URL(url).pathname.startsWith('/api/');
}

// Is this one of our own app-shell pages (SPA navigations)?
function isNavigation(request) {
  return request.mode === 'navigate';
}

// Cache-first + background refresh (stale-while-revalidate)
async function staleWhileRevalidate(request, cacheName) {
  const cachedResponse = await caches.match(request);
  const fetchPromise = fetch(request).then((networkResponse) => {
    if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
      const responseClone = networkResponse.clone();
      caches.open(cacheName).then((cache) => cache.put(request, responseClone));
    }
    return networkResponse;
  }).catch(() => undefined);
  return cachedResponse || fetchPromise;
}

// Network-first with cache fallback (for page navigations — always fresh
// when online, instant + cached shell when offline)
async function networkFirst(request, cacheName) {
  try {
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
      const responseClone = networkResponse.clone();
      caches.open(cacheName).then((cache) => cache.put(request, responseClone));
    }
    return networkResponse;
  } catch (err) {
    const cachedResponse = await caches.match(request);
    if (cachedResponse) return cachedResponse;
    // Offline shell fallback
    const shell = await caches.match('/');
    if (shell) return shell;
    throw err;
  }
}

// Fetch event — route each request through the right strategy
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never cache AI/API traffic — it must always be fresh
  if (isApiRequest(url) || url.origin !== self.location.origin) return;

  if (isNavigation(request)) {
    event.respondWith(networkFirst(request, DYNAMIC_CACHE));
    return;
  }

  if (isStaticAsset(url)) {
    event.respondWith(staleWhileRevalidate(request, STATIC_CACHE));
  }
});
