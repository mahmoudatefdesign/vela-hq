/* Vela service worker — shell cache, network-first */
var CACHE = "vela-shell-v68";
var ASSETS = [
  "./", "./index.html", "./assets/app.css", "./assets/app.js", "./assets/data.js",
  "./manifest.webmanifest", "./hq.html", "./assets/hq/hq.css", "./assets/hq/app.js", "./assets/hq/office.js", "./assets/three.module.min.js", "./icons/icon-192-v2.png", "./icons/icon-512-v2.png",
  "./icons/icon-maskable-512-v2.png", "./icons/apple-touch-icon.png", "./icons/splash-lockup.png", "./icons/star-96.png", "./icons/star-48.png",
  "./shots/vela.jpg", "./shots/costi.jpg", "./shots/awanista.jpg", "./shots/nexus.jpg", "./shots/timo.jpg", "./shots/jeel.jpg", "./shots/ranty.jpg"
];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); })
    .then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith(
    fetch(req, { cache: "no-store" }).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) {
        if (hit) return hit;
        if (req.mode === "navigate") return caches.match("./index.html");
        return new Response("offline", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
      });
    })
  );
});
