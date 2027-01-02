// DwaarTak service worker: installable PWA + offline fallback.
// Pages and APIs stay network-first so prices, stock and order status are never stale.
const CACHE = "dt-static-v4";
// Local development reuses file names after edits, so cached files would show old screens.
const LOCAL = ["localhost", "127.0.0.1"].includes(self.location.hostname);
const PRECACHE = ["/icons/icon.svg", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/apple-touch-icon.png", "/icons/icon-maskable-512.png", "/splash/logo.svg", "/splash/art.webp", "/offline.html"];
const OFFLINE_HTML =
  '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline · DwaarTak</title><body style="font-family:system-ui;padding:2rem;text-align:center"><h1>You are offline</h1><p>Please check your internet connection and try again.</p><p>आप ऑफ़लाइन हैं। कृपया इंटरनेट कनेक्शन जाँचें।</p></body>';

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => Promise.all(PRECACHE.map((url) => c.add(url).catch(() => {}))))
      .catch(() => {}),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    Promise.all([
      caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("dt-static-") && k !== CACHE).map((k) => caches.delete(k)))),
      self.clients.claim(),
    ]),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (req.headers.has("range")) return;
  if (LOCAL && url.pathname.startsWith("/_next/")) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/splash/") || url.pathname.startsWith("/images/")) {
    const response = caches
      .open(CACHE)
      .then((c) => c.match(req))
      .catch(() => undefined)
      .then((hit) => {
        if (hit) return hit;
        return fetch(req).then((res) => {
          if (res.ok && res.status === 200 && res.type === "basic") {
            const copy = res.clone();
            const saved = caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
            try {
              e.waitUntil(saved);
            } catch {
              // The response can still be returned if the worker cannot extend its lifetime.
            }
          }
          return res;
        });
      });
    e.respondWith(response);
    return;
  }
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).catch(() =>
        caches
          .match("/offline.html")
          .catch(() => undefined)
          .then((hit) => hit || new Response(OFFLINE_HTML, { headers: { "content-type": "text/html; charset=utf-8" } })),
      ),
    );
  }
});

// Order alerts for admins, subadmins, and assigned delivery riders. These arrive even when DwaarTak is closed.
self.addEventListener("push", (e) => {
  let data = {};
  try {
    data = e.data ? e.data.json() : {};
  } catch {
    // Browsers require a notification for every push, so fall back to the text below.
  }
  e.waitUntil(
    self.registration.showNotification(data.title || "DwaarTak", {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      tag: data.tag || "dwaartak",
      renotify: true,
      requireInteraction: true,
      vibrate: [300, 120, 300, 120, 300],
      data: { link: data.link },
      actions: data.action ? [{ action: "open", title: data.action }] : [],
    }),
  );
});

// The browser can replace a subscription while the app is closed; save the new one so alerts continue.
self.addEventListener("pushsubscriptionchange", (e) => {
  e.waitUntil(
    (async () => {
      let subscription = e.newSubscription || (await self.registration.pushManager.getSubscription());
      if (!subscription) {
        const { publicKey } = await fetch("/api/push").then((r) => (r.ok ? r.json() : Promise.reject(new Error("push key unavailable"))));
        subscription = await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey });
      }
      await fetch("/api/push", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ subscription: subscription.toJSON() }),
      });
    })().catch(() => {}),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const link = e.notification.data && e.notification.data.link;
  let target = new URL("/account/notifications", self.location.origin);
  if (link) {
    const candidate = new URL(link, self.location.origin);
    if (candidate.origin === self.location.origin) target = candidate;
  }
  e.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const targetPath = target.pathname;
      const isPortal = (c) => {
        const path = new URL(c.url).pathname;
        if (targetPath.startsWith("/delivery")) return /^\/delivery(\/|$)/.test(path);
        return /^\/(sub)?admin(\/|$)/.test(path);
      };
      const client = windows.find((c) => c.url === target.href) || windows.find(isPortal) || windows[0];
      if (client) {
        try {
          const focused = await client.focus();
          if (focused.url !== target.href) await focused.navigate(target.href);
          return;
        } catch {
          // This window cannot be moved to the order, so open a new one.
        }
      }
      await self.clients.openWindow(target.href);
    })(),
  );
});
