const CACHE_NAME = "bright-stop-static-v2";
const APP_BASE = new URL("./", self.registration.scope);
const APP_SHELL = new URL("index.html", APP_BASE).href;
const STATIC_FILES = [
  APP_SHELL,
  new URL("manifest.webmanifest", APP_BASE).href,
  new URL("pwa-192.svg", APP_BASE).href,
  new URL("pwa-512.svg", APP_BASE).href,
];
const STATIC_FILE_PATTERN = /\.(?:css|js|svg|png|ico|webmanifest|woff2?)$/i;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(STATIC_FILES);
      await self.skipWaiting();
    }),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then(async (keys) => {
      await Promise.all(
        keys
          .filter((key) => key.startsWith("bright-stop-static-") && key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    }),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const requestUrl = new URL(request.url);

  if (
    request.method !== "GET" ||
    requestUrl.origin !== self.location.origin ||
    !requestUrl.pathname.startsWith(APP_BASE.pathname) ||
    requestUrl.pathname.includes("/_serverFn/")
  ) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(() => caches.match(APP_SHELL)));
    return;
  }

  if (!STATIC_FILE_PATTERN.test(requestUrl.pathname)) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) return cached;

      const response = await fetch(request);
      if (response.ok && response.type === "basic") await cache.put(request, response.clone());
      return response;
    }),
  );
});
