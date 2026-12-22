const CACHE_PREFIX = "salisu-static-";
const CACHE_NAME = `${CACHE_PREFIX}v2`;
const OFFLINE_URL = "/offline.html";
const STATIC_DESTINATIONS = new Set(["font", "image", "manifest", "script", "style"]);

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.add(OFFLINE_URL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map(key => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const offlinePage = await caches.match(OFFLINE_URL);
        return offlinePage || new Response("Sei offline.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      }),
    );
    return;
  }

  const isNextStaticAsset = url.pathname.startsWith("/_next/static/");
  if (!isNextStaticAsset && !STATIC_DESTINATIONS.has(request.destination)) return;

  const cachePromise = caches.open(CACHE_NAME);
  const networkRequest = cachePromise.then(cache => fetch(request).then(response => {
      if (response.ok && response.type === "basic") {
        return cache.put(request, response.clone()).then(() => response);
      }
      return response;
    }));
  event.waitUntil(networkRequest.catch(error => {
    console.warn("Aggiornamento asset in cache non riuscito:", error);
  }));

  event.respondWith(cachePromise.then(async cache => {
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      return await networkRequest;
    } catch (error) {
      console.warn("Asset non disponibile online:", error);
      const fallback = await cache.match(request);
      return fallback || new Response("", { status: 504 });
    }
  }));
});
