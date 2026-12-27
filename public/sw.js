/* D4MOVIES offline shell — cache pages & assets while online for offline use */
const CACHE = "d4movies-shell-v3";
const PRECACHE = [
  "/",
  "/downloads",
  "/movies",
  "/search",
  "/settings",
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
      .then((cache) =>
        Promise.all(
          PRECACHE.map((u) => cache.add(u).catch(() => undefined)),
        ),
      )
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

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  // Only same-origin
  if (url.origin !== self.location.origin) return;

  // Never intercept media / download APIs (Range requests, large files)
  if (
    url.pathname.startsWith("/api/movie-download") ||
    url.pathname.startsWith("/api/source-search") ||
    /\.(mp4|mkv|webm|m3u8)(\?|$)/i.test(url.pathname)
  ) {
    return;
  }

  // Navigations: network first, offline → cached page or home shell
  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => undefined);
          return res;
        } catch {
          const cached =
            (await caches.match(req)) ||
            (await caches.match(url.pathname)) ||
            (await caches.match("/downloads")) ||
            (await caches.match("/"));
          if (cached) return cached;
          return new Response(
            `<!DOCTYPE html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>D4MOVIES Offline</title>
            <style>body{margin:0;background:#0a0a0a;color:#eee;font-family:system-ui;min-height:100vh;display:grid;place-items:center;padding:24px;text-align:center}a{color:#22c55e}</style></head>
            <body><div><h1>You're offline</h1><p>Open Downloads to play saved or partially downloaded movies.</p>
            <p><a href="/downloads">Go to Downloads</a></p></div></body></html>`,
            { headers: { "Content-Type": "text/html; charset=utf-8" } },
          );
        }
      })(),
    );
    return;
  }

  // Static assets & JS/CSS: stale-while-revalidate
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(req);
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) cache.put(req, res.clone()).catch(() => undefined);
          return res;
        })
        .catch(() => null);
      if (hit) {
        network.catch(() => undefined);
        return hit;
      }
      const res = await network;
      if (res) return res;
      return (await caches.match("/")) || new Response("", { status: 503 });
    })(),
  );
});

// Optional: allow page to ask SW to precache routes
self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || data.type !== "PRECACHE_URLS" || !Array.isArray(data.urls)) return;
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.all(data.urls.map((u) => cache.add(u).catch(() => undefined))),
    ),
  );
});
