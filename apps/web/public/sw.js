// shortcut: bump the version by hand when the offline page, icons or this file change; static files of old releases stay cached until then, trim them per release once the cache grows large
const cacheName = 'wgp-v1';
const offlinePath = '/offline';
const manifestPath = '/manifest.webmanifest';
const staticPrefix = '/_next/static/';

async function precache() {
  const [offlinePage, manifest] = await Promise.all([fetch(offlinePath), fetch(manifestPath)]);
  if (!offlinePage.ok || !manifest.ok)
    throw new Error('The offline page or the manifest did not load');
  const html = await offlinePage.clone().text();
  const { icons } = await manifest.clone().json();
  const assets = new Set([
    ...(html.match(/\/_next\/static\/[^"'\\\s)]+/g) ?? []),
    ...icons.map(({ src }) => src),
  ]);
  const cache = await caches.open(cacheName);
  await cache.addAll([...assets]);
  await cache.put(offlinePath, offlinePage);
  await cache.put(manifestPath, manifest);
}

async function cacheFirst(request) {
  const hit = await caches.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) await (await caches.open(cacheName)).put(request, response.clone());
  return response;
}

async function cachedOrNetworkError(request, options) {
  return (await caches.match(request, options)) ?? Response.error();
}

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(names.filter((name) => name !== cacheName).map((name) => caches.delete(name))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => cachedOrNetworkError(offlinePath)));
  } else if (url.pathname.startsWith(staticPrefix)) {
    event.respondWith(cacheFirst(request));
  } else if (url.pathname === manifestPath || url.pathname.startsWith('/icon/')) {
    event.respondWith(
      fetch(request).catch(() => cachedOrNetworkError(request, { ignoreSearch: true })),
    );
  }
});
