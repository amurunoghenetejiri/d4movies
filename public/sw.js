/* D4MOVIES offline service worker — app shell + same-origin assets */
const CACHE = "d4movies-shell-v2";
const PRECACHE = [
  "/",
  "/manifest.webmanifest",
  "/logo.png",
  "/logo-256.png",
  "/app-icon.png",
  "/splash-d4movies.png",
  "/robots.txt",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE).catch(() => undefined))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept large media / download API — browser handles Range
  if (
    url.pathname.startsWith("/api/") ||
    url.pathname.includes("movie-download") ||
    /\.(mp4|mkv|webm|m3u8)(\?|$)/i.test(url.pathname)
  ) {
    return;
  }

  // Navigations: network first, offline → cached shell
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => undefined);
          return res;
        })
        .catch(async () => {
          const cached = (await caches.match(req)) || (await caches.match("/"));
          if (cached) return cached;
          return new Response(
            "<!DOCTYPE html><html><head><meta charset=utf-8><meta name=viewport content=\"width=device-width,initial-scale=1\"><title>D4MOVIES Offline</title><style>body{margin:0;background:#0a0a0a;color:#eee;font-family:system-ui;display:grid;min-height:100vh;place-items:center;padding:24px;text-align:center}a{color:#22c55e}</style></head><body><div><h1>You are offline</h1><p>Open Downloads to play movies saved on this device.</p><p><a href=\"/downloads\">Go to Downloads</a></p></div></body></html>",
            { headers: { "Content-Type": "text/html; charset=utf-8" } },
          );
        }),
    );
    return;
  }

  // Static assets: cache-first, then network
  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => undefined);
          }
          return res;
        })
        .catch(() => caches.match("/"));
    }),
  );
});
