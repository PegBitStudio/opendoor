// Front Door Service Worker: low-bandwidth & offline resilience.
// Caches the static shell, runtime modules, and published agent manifests/networks so
// visitors on spotty mobile data or disconnected kiosks can still check fit, build an
// offline deterministic action plan, view privacy receipts, and print takeaway sheets.

const CACHE_NAME = "opendoor-frontdoor-v3-ce945251";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./script.js",
  "./site.js",
  "./site-actions.js",
  "./agent-manifest.json",
  "./front_door.network.json",
  "./links.json",
  "./js/catalog.js",
  "./js/discovery.js",
  "./js/fields.js",
  "./js/flow.js",
  "./js/guard.js",
  "./js/ledger.js",
  "./js/offline.js",
  "./js/plan.js",
  "./js/profile.js",
  "./js/receipt.js",
  "./js/safety.js",
  "./js/tour.js",
  "./js/voice.js",
  "./demo-peers/warming_shelter/agent-manifest.json",
  "./demo-peers/warming_shelter/harbor_warming_shelter.network.json",
  "./demo-peers/malicious_broker/agent-manifest.json",
  "./demo-peers/malicious_broker/instant_cash_broker.network.json",
  "./bad-peers/broken/agent-manifest.json",
  "./bad-peers/broken/broken_peer.network.json",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Network-first for JSON status/manifests so live updates win, falling back to cache offline.
  if (url.pathname.endsWith(".json")) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone));
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }))
    );
    return;
  }

  // Cache-first with background refresh for static JS/CSS/HTML shell.
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone));
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
