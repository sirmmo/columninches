// Service worker: makes Column Inches installable and playable offline. Everything the game needs
// is small (about 2 MB) and precached on install: the OpenColumns engine, the game folder and the
// archive of stories, the achievements (their list, icons and the openachievements library);
// offline, the wire comes from the archive and achievements are kept until they can be reported,
// and papers can be played together on one device (online rooms need the game server).
// The live wire (OpenRouter or the relay), Badge Collector and Wavedash (other origins), and any
// other site or non-GET request, are never touched.
//
// Code and data are fetched from the network first, so a new deploy shows up on the next load,
// and fall back to the cache when offline. Fonts and icons are served from the cache first.

const BUILD = '__BUILD__';            // replaced with the commit id when deploying
const CACHE = `columninches-${BUILD}`;
const TOPICS = ['politics', 'economy', 'labour', 'crime', 'health', 'culture', 'sport', 'weather', 'foreign', 'scandal', 'human', 'land'];
// The engine's browser modules (vendor/opencolumns/src) and the game folder (game/).
const ENGINE = ['browser.js', 'defaults.js', 'engine.js', 'game.js', 'generate.js', 'glassbox.js', 'index.js', 'openrouter.js', 'params.js', 'prompts.js', 'rng.js', 'script.js', 'simulate.js', 'story.js', 'table.js', 'text.js', 'toml.js', 'wire.js'];
const GAME = ['game.toml', 'params.toml', 'classic.toml', 'regional.toml', 'owner.col', 'government.col', 'world.col', 'reporters.col', 'country.gbx', 'regional.gbx', 'regional.col', 'events.json', 'report.json', 'endings.json', 'stories/local.json'];
const ACHIEVEMENTS = ['hot-off-the-press', 'thirty-mornings', 'just-the-facts', 'election-eve', 'paper-of-record',
  'every-breakfast-table', 'passed-by-the-censor', 'the-paper-endorses', 'kingmaker', 'under-new-management', 'poached',
  'stop-the-presses', 'live-wire', 'the-directorate', 'clear-your-desk'];
const CORE = [
  './', 'index.html', 'style.css', 'manifest.webmanifest', 'achievements.json',
  'js/main.js', 'js/map.js', 'js/country.js', 'js/together.js', 'js/net.js', 'js/install.js', 'js/wavedash.js', 'js/achievements.js',
  'vendor/openachievements/openachievements.js', 'vendor/openachievements/openachievements.wasm',
  ...ACHIEVEMENTS.map((a) => `icons/achievements/${a}.png`),
  ...ENGINE.map((f) => `vendor/opencolumns/src/${f}`), 'vendor/opencolumns/web/openrouter-callback.html',
  ...GAME.map((f) => `game/${f}`),
  ...TOPICS.map((t) => `game/stories/${t}.json`),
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
