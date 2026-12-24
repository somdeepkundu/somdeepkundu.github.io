/* Mood Indigo Companion service worker.
   - Keeps the app, fonts and map on the phone, so it opens even when the campus Wi-Fi or mobile data is patchy.
   - Programme and map data are fetched network-first, so a fix published on the day reaches people quickly.
   - Opens the right session when someone taps a reminder notification.
   Bump VERSION whenever you publish a change. */
var VERSION = "moodi-1.11.0";
var SHELL = [
  "./", "./index.html", "./manifest.webmanifest", "./tutorial.html", "./assets/css/tutorial.css?v=1.11.0",
  "./assets/css/app.css?v=1.11.0", "./assets/js/app.js?v=1.11.0",
  "./data/programme.js", "./data/campus.js",
  "./assets/icons/icon.svg", "./assets/icons/icon-192.png", "./assets/icons/icon-512.png",
  "./assets/fonts/poppins-latin-400-normal.woff2", "./assets/fonts/poppins-latin-500-normal.woff2",
  "./assets/fonts/poppins-latin-600-normal.woff2", "./assets/fonts/poppins-latin-700-normal.woff2",
  "./assets/fonts/anton-latin-400-normal.woff2", "./assets/img/moodi-logo.webp",
  // 3D opens by default, so keep it offline too
  "./vendor/maplibre/maplibre-gl.css", "./vendor/maplibre/maplibre-gl-csp.js", "./vendor/maplibre/maplibre-gl-csp-worker.js",
  "./assets/js/map3d.js?v=1.11.0", "./vendor/pmtiles/pmtiles.js", "./basemap/paper-layers.js?v=1.11.0"
];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return Promise.all(SHELL.map(function (u) { return c.add(u).catch(function () {}); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf("moodi-") === 0 && k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  // The PMTiles basemap is read with byte-range requests, which the cache can't answer: go to the network.
  if (req.headers.has("range")) return;
  var isData = /\/data\/[^/]+\.js$/.test(new URL(req.url).pathname) || req.mode === "navigate";
  if (isData) {
    e.respondWith(fetch(req).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); }
      return res;
    }).catch(function () { return caches.match(req).then(function (hit) { return hit || caches.match("./index.html"); }); }));
    return;
  }
  e.respondWith(caches.match(req).then(function (hit) {
    return hit || fetch(req).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(VERSION).then(function (c) { c.put(req, copy); }); }
      return res;
    });
  }));
});

self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  var id = e.notification.data && e.notification.data.id;
  var url = new URL("./index.html" + (id ? "#" + id : ""), self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].url.indexOf(self.registration.scope) === 0 && "focus" in list[i]) {
        list[i].postMessage({ type: "open-session", id: id });
        return list[i].focus();
      }
    }
    return self.clients.openWindow(url);
  }));
});
