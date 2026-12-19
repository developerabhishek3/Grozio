// DwaarTak service worker: installable PWA + offline fallback.
// Pages and APIs stay network-first so prices, stock and order status are never stale.
const CACHE = "dt-static-v2";
const PRECACHE = ["/icons/icon.svg", "/icons/icon-192.png", "/icons/icon-512.png", "/offline.html"];
const OFFLINE_HTML =
  '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline · DwaarTak</title><body style="font-family:system-ui;padding:2rem;text-align:center"><h1>You are offline</h1><p>Please check your internet connection and try again.</p><p>आप ऑफ़लाइन हैं। कृपया इंटरनेट कनेक्शन जाँचें।</p></body>';

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/images/")) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
            return res;
          }),
      ),
    );
    return;
  }
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).catch(() =>
        caches.match("/offline.html").then((hit) => hit || new Response(OFFLINE_HTML, { headers: { "content-type": "text/html; charset=utf-8" } })),
      ),
    );
  }
});
