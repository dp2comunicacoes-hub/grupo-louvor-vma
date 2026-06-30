const CACHE_NAME = 'grupo-louvor-vma-v31-5-1-assets-root';
const APP_SHELL = [
  './', './index.html', './style.css', './app.js', './seed-data.js', './sync-config.js',
  './manifest.webmanifest', './logo-louvor.webp', './logo-igreja.png', './favicon.png',
  './icon-192.png', './icon-512.png', './assets/logo-louvor.webp', './assets/logo-igreja.png',
  './assets/icons/icon-192.png', './assets/icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL.map(url => new Request(url, { cache: 'reload' }))).catch(() => undefined)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name !== CACHE_NAME).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const isShell = /\/(index\.html|app\.js|style\.css|seed-data\.js|sync-config\.js|service-worker\.js|manifest\.webmanifest)$/.test(url.pathname) || url.pathname.endsWith('/');
  event.respondWith(isShell ? networkFirst(req) : cacheFirst(req));
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const fresh = await fetch(req, { cache: 'no-store' });
    cache.put(req, fresh.clone());
    return fresh;
  } catch {
    const cached = await cache.match(req);
    return cached || caches.match('./index.html');
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(req);
  if (cached) return cached;
  try {
    const fresh = await fetch(req);
    cache.put(req, fresh.clone());
    return fresh;
  } catch {
    return new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
