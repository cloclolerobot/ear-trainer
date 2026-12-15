// Service worker: offline cache of the app shell. Paths are relative to the
// worker's scope (/ear-trainer/ on GitHub Pages, / in local preview).
//
// - Install: cache index.html, the manifest, the icons, and the hashed JS/CSS
//   that index.html references (found by reading it).
// - Page loads (navigations): network first, so a new deploy is picked up as
//   soon as the phone is online; falls back to the cached page offline.
// - Other same-origin GET requests: cache first, then network (hashed asset
//   names never change content). After each online page load, assets that the
//   new index.html no longer references are removed from the cache.
const CACHE = 'ear-trainer-v1';
const SHELL = ['./', 'manifest.webmanifest', 'favicon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];

const scoped = (path) => new URL(path, self.registration.scope).href;

function assetsOf(html) {
  return [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map((m) => scoped(m[1]));
}

async function cacheShell() {
  const cache = await caches.open(CACHE);
  await cache.addAll(SHELL.map(scoped));
  const html = await (await cache.match(scoped('./'))).text();
  await cache.addAll(assetsOf(html));
}

async function pruneAssets(cache, html) {
  const keep = new Set(assetsOf(html));
  for (const req of await cache.keys()) {
    if (req.url.includes('/assets/') && !keep.has(req.url)) await cache.delete(req);
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(cacheShell().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await fetch(req);
        if (res.ok) {
          const html = await res.clone().text();
          await cache.put(scoped('./'), res.clone());
          event.waitUntil(cache.addAll(assetsOf(html)).then(() => pruneAssets(cache, html)).catch(() => {}));
        }
        return res;
      } catch {
        return (await cache.match(scoped('./'))) ?? Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  })());
});
