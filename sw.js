/* Curious Minds service worker (covers the whole app, the Music Studio in music/ too): newest version when online, cached copy when offline.
   App files live in the versioned CACHE (bump CACHE here and VERSION in app.js on each release).
   Recorded voice packs (voice/packs/*.vp) live in VOICE: saved copy first, refreshed in the background.
   Lesson files (content/*.json) live in CONTENT, which survives releases, so offline lessons are not lost on an update. */
var VERSION = '2.3.0';
var CACHE = 'curious-minds-' + VERSION;
var CONTENT = 'curious-minds-content';
var VOICE = 'curious-minds-voice'; // recorded voice packs (one per lesson), kept across releases
var FILES = ['./', 'index.html', 'style.css', 'activities.css', 'theme.css', 'pass.js', 'profiles.js', 'faces.js', 'celebrate.js', 'sfx/tap.mp3', 'sfx/pop.mp3', 'sfx/good.mp3', 'sfx/bad.mp3', 'sfx/star.mp3', 'sfx/coin.mp3', 'sfx/whoosh.mp3', 'sfx/done.mp3', 'sfx/win.mp3', 'sfx/chest.mp3', 'fonts/fonts.css', 'fonts/baloo2-latin.woff2', 'fonts/baloo2-latin-ext.woff2', 'fonts/nunito-latin.woff2', 'fonts/nunito-latin-ext.woff2', 'core.js', 'activities.js', 'routines.js', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png',
  'music/', 'music/index.html', 'music/music.css', 'music/music-core.js', 'music/music.js'];
var WAIT_MS = 4000; // slow network: show the cached copy after this long

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    // one missing file must not break the install
    return Promise.all(FILES.map(function (f) {
      return fetch(new Request(f, { cache: 'reload' })).then(function (res) { if (res && res.ok) return c.put(f, res); }).catch(function () {});
    }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('curious-minds-') === 0 && k !== CACHE && k !== CONTENT && k !== VOICE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function isContent(url) { return /\/content\/[a-z0-9-]+\.json$/.test(url.pathname); }

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf('/little-knights/') >= 0) return; // Little Knights has its own service worker
  if (/\/voice\/packs\/[\w-]+\.vp$/.test(url.pathname)) {
    // voice packs: the saved copy at once (works offline), refreshed in the background for next time
    e.respondWith(caches.open(VOICE).then(function (c) {
      return c.match(url.href).then(function (hit) {
        var net = fetch(url.href).then(function (res) { if (res && res.status === 200) c.put(url.href, res.clone()).catch(function () {}); return res; });
        if (hit) { e.waitUntil(net.catch(function () {})); return hit; }
        return net;
      });
    }));
    return;
  }
  var store = isContent(url) ? CONTENT : CACHE;
  e.respondWith(new Promise(function (resolve) {
    var done = false;
    function fromCache() {
      return caches.match(req, { ignoreSearch: true }).then(function (r) {
        return r || (req.mode === 'navigate' ? caches.match('index.html').then(function (x) { return x || caches.match('./'); }) : null);
      });
    }
    function finish(r) { if (!done) { done = true; resolve(r); } }
    var timer = setTimeout(function () { fromCache().then(function (r) { if (r) finish(r); }); }, WAIT_MS);
    fetch(req, { cache: 'no-cache' }).then(function (res) {
      clearTimeout(timer);
      if (res && res.ok) { var copy = res.clone(); caches.open(store).then(function (c) { return c.put(req, copy); }).catch(function () {}); finish(res); return; }
      // a 404 for a lesson file means "not made yet": pass it on so the app can say "coming soon"
      if (res && res.status === 404) { finish(res); return; }
      fromCache().then(function (r) { finish(r || res); });
    }).catch(function () {
      clearTimeout(timer);
      fromCache().then(function (r) { finish(r || new Response(isContent(url) ? '{"offline":true}' : 'Offline', { status: 503, headers: { 'Content-Type': isContent(url) ? 'application/json' : 'text/plain' } })); });
    });
  }));
});
