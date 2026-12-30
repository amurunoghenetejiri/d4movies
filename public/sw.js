/* D4MOVIES offline shell — cache pages & assets while online for offline use */
const CACHE = "d4movies-shell-v9";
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

  // Never intercept media / download / stream APIs (Range requests break if SW caches them)
  if (
    url.pathname.startsWith("/api/movie-download") ||
    url.pathname.startsWith("/api/family-media") ||
    url.pathname.startsWith("/api/resolve-media") ||
    url.pathname.startsWith("/api/source-search") ||
    url.pathname.startsWith("/api/stream") ||
    url.pathname.startsWith("/api/") ||
    /\.(mp4|mkv|webm|m3u8|m4v)(\?|$)/i.test(url.pathname)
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
            `<!DOCTYPE html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>No connection — D4MOVIES</title>
            <style>
              body{margin:0;background:#090909;color:#eee;font-family:system-ui,sans-serif;min-height:100vh;display:grid;place-items:center;padding:24px;text-align:center}
              .icon{width:88px;height:88px;margin:0 auto 20px;border-radius:999px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);display:grid;place-items:center;position:relative}
              .dot{position:absolute;top:12px;right:8px;width:10px;height:10px;border-radius:999px;background:#ef4444}
              h1{font-size:1.35rem;margin:0 0 8px}
              p{color:#a3a3a3;font-size:.9rem;line-height:1.5;max-width:320px;margin:0 auto 24px}
              a{display:inline-block;margin:4px;padding:10px 18px;border-radius:999px;text-decoration:none;font-size:.875rem;font-weight:600}
              .p{background:#00c853;color:#041}
              .g{border:1px solid rgba(255,255,255,.15);color:#eee}
            </style></head>
            <body><div>
              <div class="icon"><svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,.7)" stroke-width="1.5"><path d="M1 1l22 22"/><path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"/><path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"/><path d="M10.71 5.05A16 16 0 0 1 22.58 9"/><path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></svg><span class="dot"></span></div>
              <h1>No internet connection</h1>
              <p>Check your Wi‑Fi or mobile data. You can still open Downloads for movies saved on this device.</p>
              <a class="p" href="/downloads">Downloads</a>
              <a class="g" href="/">Home</a>
            </div></body></html>`,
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
