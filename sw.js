const CACHE_NAME = "rainbow-fingers-v1.9.0";
const PRECACHE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png"
];

self.addEventListener("install", (event) => {
  // Pre-cache core app shell assets (never version.json or sw.js).
  // Intentionally do NOT call self.skipWaiting() here so the app can
  // present its Update popup first and trigger SKIP_WAITING on user tap.
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;

  // Ignore non-GET and cross-origin requests.
  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) {
    return;
  }

  const pathname = url.pathname;

  // Always bypass cache for version.json and sw.js.
  if (pathname.endsWith("/version.json") || pathname.endsWith("/sw.js") || pathname.endsWith("/manifest.json")) {
    event.respondWith(fetch(request, { cache: "no-store" }));
    return;
  }

  // Network-first (no-store) for navigations and index.html so updates are
  // detected fast, falling back to cache when offline.
  const isNavigation =
    request.mode === "navigate" ||
    pathname.endsWith("/") ||
    pathname.endsWith("/index.html");

  if (isNavigation) {
    event.respondWith(
      fetch(request, { cache: "no-store" })
        .then((response) => {
          if (response && response.ok && response.type === "basic") {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put("./index.html", copy);
            });
          }
          return response;
        })
        .catch(() =>
          caches
            .match(request, { ignoreSearch: true })
            .then((cached) => cached || caches.match("./index.html"))
            .then((cached) => cached || caches.match("./"))
        )
    );
    return;
  }

  // Cache-first with network fallback for same-origin static assets.
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      if (cached) {
        return cached;
      }
      return fetch(request).then((response) => {
        if (response && response.ok && response.type === "basic") {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(request, copy);
          });
        }
        return response;
      });
    })
  );
});
