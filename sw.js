// Service worker: makes Column Inches installable and playable offline. Everything the game needs
// is small (about 1 MB) and precached on install, the archive of stories included; offline, the
// wire comes from the archive. The live wire (the relay, another origin), and any other site or
// non-GET request, is never touched.
//
// Code and data are fetched from the network first, so a new deploy shows up on the next load,
// and fall back to the cache when offline. Fonts and icons are served from the cache first.

const BUILD = '__BUILD__';            // replaced with the commit id when deploying
const CACHE = `columninches-${BUILD}`;
const TOPICS = ['politics', 'economy', 'labour', 'crime', 'health', 'culture', 'sport', 'weather', 'foreign', 'scandal', 'human', 'land'];
const CORE = [
  './', 'index.html', 'style.css', 'manifest.webmanifest',
  'js/main.js', 'js/rules.js', 'js/world.js', 'js/schema.js', 'js/rng.js', 'js/text.js', 'js/map.js',
  'js/bank.js', 'js/wire.js', 'js/install.js', 'js/wavedash.js',
  'data/events.json', 'data/report.json', 'data/endings.json',
  ...TOPICS.map((t) => `data/stories/${t}.json`),
  'fonts/unifraktur-maguntia.woff2', 'fonts/newsreader.woff2', 'fonts/newsreader-italic.woff2',
  'fonts/courier-prime-400.woff2', 'fonts/courier-prime-700.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png',
];
const STATIC = /\.(png|jpe?g|webp|svg|woff2?|ttf)$/;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(CORE);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('columninches-') && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

const inScope = (url) => {
  const scope = new URL(self.registration.scope);
  return url.origin === scope.origin && url.pathname.startsWith(scope.pathname);
};

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || !inScope(url)) return;
  event.respondWith(STATIC.test(url.pathname) ? cacheFirst(req) : networkFirst(req));
});

async function cacheFirst(req) {
  const hit = await caches.match(req);
  return hit || refresh(req);
}

async function networkFirst(req) {
  try {
    return await refresh(req);
  } catch (err) {
    // Pages are opened with query strings (?seed=…, ?relay=…); any copy of the page will do.
    const hit = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
    if (hit) return hit;
    throw err;
  }
}

async function refresh(req) {
  const res = await fetch(req);
  if (res.ok && res.type === 'basic') {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(req, copy));
  }
  return res;
}
