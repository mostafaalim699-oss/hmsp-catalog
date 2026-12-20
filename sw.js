/* hmsp-catalog service worker
   Prices and product data ALWAYS come from the network (Apps Script API),
   never from this cache. Only the app shell and images are cached, and the
   shell is network-first so a new catalog shows up as soon as it is published. */
var CACHE = 'hmsp-shell-v25';
var SHELL = ['./', './index.html', './images.js', './logo.png', './icon-192.png', './icon-512.png', './manifest.json'];

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(SHELL.map(function (u) {
      return c.add(new Request(u, { cache: 'reload' })).catch(function () {});
    }));
  }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('message', function (e) {
  if (e.data === 'CLEAR') {
    e.waitUntil(caches.keys().then(function (ks) {
      return Promise.all(ks.map(function (k) { return caches.delete(k); }));
    }));
  }
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;            /* API + fonts: straight to network */
  if (/\/cfg\.js$/.test(url.pathname)) return;           /* config: ALWAYS network, never cached */

  /* pages: network first, cache only as an offline fallback */
  if (req.mode === 'navigate' || /\.html?$/.test(url.pathname)) {
    e.respondWith(
      fetch(req).then(function (r) {
        if (r && r.ok) {
          var copy = r.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {});
        }
        return r;
      }).catch(function () {
        return caches.match(req).then(function (hit) { return hit || caches.match('./index.html'); });
      })
    );
    return;
  }

  /* code + data (js/css/json): ALWAYS network first so a new build is picked up immediately */
  if (/\.(css|js|json)$/.test(url.pathname)) {
    e.respondWith(
      fetch(req).then(function (r) {
        if (r && r.ok) {
          var copy = r.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {});
        }
        return r;
      }).catch(function () { return caches.match(req); })
    );
    return;
  }

  /* images: cache first, refresh in background */
  if (/\.(png|webp|jpe?g|svg)$/.test(url.pathname)) {
    e.respondWith(caches.match(req).then(function (hit) {
      var net = fetch(req).then(function (r) {
        if (r && r.ok) {
          var copy = r.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {});
        }
        return r;
      }).catch(function () { return hit; });
      return hit || net;
    }));
    return;
  }
});
