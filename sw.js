// Offline support. Online, the newest version always wins; the saved copy is only for
// when the network is missing or too slow. Launching from the saved copy first once left
// a phone on a weeks-old version, so keep the network first.
const CACHE = 'gamifier-v1.20';
const FILES = [
  './',
  'index.html',
  'manifest.json',
  'css/style.css',
  'css/winter.css',
  'css/songs.css',
  'img/winter-day.png',
  'img/winter-dusk.png',
  'img/winter-night.png',
  'fonts/silkscreen.woff2',
  'js/app.js',
  'js/config.js',
  'js/engine.js',
  'js/icons.js',
  'js/songs.js',
  'js/sprite.js',
  'img/portrait.png',
  'img/skill-guitar.png',
  'img/skill-vocals.png',
  'img/skill-production.png',
  'js/storage.js',
  'js/sync.js',
  'js/tracker.js',
  'js/sky.js',
  'shared/band.js',
  'fonts/press-start-2p.woff2',
  'fonts/pixelify-sans.woff2',
  'fonts/press-start-2p-cyrillic.woff2',
  'fonts/pixelify-sans-cyrillic.woff2',
  'icons/icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

const PATIENCE_MS = 4000;   // how long to wait for the network before using the saved copy
let slowUntil = 0;          // after one timeout, the page's other files don't each wait again

self.addEventListener('install', event => {
  // `reload` skips the browser's own cache, so the saved files all come from one version.
  event.waitUntil(caches.open(CACHE)
    .then(cache => cache.addAll(FILES.map(file => new Request(file, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter(key => key.startsWith('gamifier-') && key !== CACHE);
    await Promise.all(old.map(key => caches.delete(key)));
    await self.clients.claim();
    if (!old.length) return;
    // An open page was started by the previous version: reload it into this one.
    // Not awaited, because the reload itself waits for this event to finish.
    const pages = await self.clients.matchAll({ type: 'window' });
    for (const page of pages) {
      if (page.url.startsWith(self.registration.scope)) page.navigate(page.url).catch(() => {});
    }
  })());
});

// The host marks files as good for 10 minutes, and a reload would then skip this worker.
function uncached(response) {
  const headers = new Headers(response.headers);
  headers.set('cache-control', 'no-cache');
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // `no-cache` asks the server whether the file changed instead of trusting an old copy.
    const fresh = fetch(request.url, { cache: 'no-cache' }).then(async response => {
      if (response.ok) await cache.put(request, response.clone());
      return response;
    });
    event.waitUntil(fresh.catch(() => {}));
    const saved = await cache.match(request, { ignoreSearch: true })
      || (request.mode === 'navigate' ? await cache.match('./') : undefined);
    if (!saved) return uncached(await fresh);
    if (Date.now() < slowUntil) return uncached(saved);
    let timer;
    const tooSlow = new Promise(resolve => {
      timer = setTimeout(() => { slowUntil = Date.now() + 30000; resolve(saved); }, PATIENCE_MS);
    });
    return uncached(await Promise.race([fresh.then(r => (r.ok ? r : saved), () => saved).finally(() => clearTimeout(timer)), tooSlow]));
  })());
});
