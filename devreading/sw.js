const CACHE_NAME = "devreading-shell-v1";
const APP_FILES = [
  "./index.html",
  "./styles.css",
  "./app.js",
  "./manifest.webmanifest",
  "./articles.json"
];

const appUrl = path => new URL(path, self.registration.scope).href;
const articlesUrl = appUrl("./articles.json");
const indexUrl = appUrl("./index.html");

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_FILES.map(appUrl)))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => key.startsWith("devreading-shell-") && key !== CACHE_NAME)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  const scopeUrl = new URL(self.registration.scope);
  if (url.origin !== scopeUrl.origin || !url.pathname.startsWith(scopeUrl.pathname)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const isArticles = url.pathname.endsWith("/articles.json");

    try {
      const response = await fetch(request);
      if (response.ok) {
        const cacheKey = isArticles ? articlesUrl :
          (request.mode === "navigate" ? indexUrl : request);
        await cache.put(cacheKey, response.clone());
      }
      return response;
    } catch {
      const cacheKey = isArticles ? articlesUrl :
        (request.mode === "navigate" ? indexUrl : request);
      return (await caches.match(cacheKey)) || Response.error();
    }
  })());
});
