const CACHE_NAME = "kwikkwash-v22-proclean-smart";
const SCOPE_URL = new URL(self.registration.scope);
const BASE_PATH = SCOPE_URL.pathname.endsWith("/") ? SCOPE_URL.pathname : `${SCOPE_URL.pathname}/`;
const assetUrl = path => new URL(String(path || "").replace(/^\/+/, ""), SCOPE_URL).href;
const OFFLINE_URL = assetUrl("offline.html");
const CORE_ASSETS = [
  assetUrl(""),
  assetUrl("index.html"),
  assetUrl("looks.css?v=20261201-proclean-v4"),
  assetUrl("javascript.js?v=20261201-proclean-v4"),
  assetUrl("icon-192.png"),
  OFFLINE_URL,
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => Promise.allSettled(CORE_ASSETS.map(asset => cache.add(asset))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key.startsWith("kwikkwash-") && key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match(OFFLINE_URL, { cacheName: CACHE_NAME })));
    return;
  }

  event.respondWith(
    caches.match(request, { cacheName: CACHE_NAME }).then(cached => cached || fetch(request).then(response => {
      // Cache API cannot store byte-range (206) responses used by media files.
      if (response.ok && response.status === 200 && response.type === "basic") {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(request, copy)).catch(() => {});
      }
      return response;
    }))
  );
});

self.addEventListener("push", event => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (_error) {
    payload = { body: event.data?.text() || "You have a new Kwikkwash update." };
  }
  const data = payload.data || {};
  event.waitUntil(
    self.registration.showNotification(payload.title || "Kwikkwash", {
      body: payload.body || "You have a new Kwikkwash update.",
      icon: assetUrl(payload.icon || "icon-192.png"),
      badge: assetUrl(payload.badge || "icon-192.png"),
      tag: payload.tag || "kwikkwash-update",
      renotify: false,
      data: { url: data.url || assetUrl("product/"), event: data.event || "update" },
      actions: [{ action: "open", title: payload.action_label || "Open Kwikkwash" }],
    })
  );
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  let target = new URL(assetUrl("product/"));
  try {
    const requested = new URL(event.notification.data?.url || assetUrl("product/"), self.location.origin);
    if (requested.origin === self.location.origin) target = requested;
  } catch (_error) { /* safe fallback already selected */ }

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(windows => {
      const existing = windows.find(client => new URL(client.url).origin === self.location.origin);
      if (existing) {
        existing.navigate(target.href);
        return existing.focus();
      }
      return self.clients.openWindow(target.href);
    })
  );
});
