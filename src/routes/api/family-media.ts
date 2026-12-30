import { createFileRoute } from "@tanstack/react-router";

function absUrl(base: string, href: string): string | null {
  try {
    return new URL(href, base).toString();
  } catch {
    return null;
  }
}

function isMediaHref(href: string) {
  return /\.(mp4|m4v|webm|mov|ogg|mkv|m3u8)(\?|#|$)/i.test(href);
}

function isBlockedHost(hostname: string) {
  const h = hostname.toLowerCase();
  if (h === "localhost" || h === "127.0.0.1" || h === "0.0.0.0" || h === "::1") return true;
  if (/^10\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)) return true;
  if (h.endsWith(".local") || h.endsWith(".internal")) return true;
  return false;
}

function extractMediaUrls(html: string, base: string): string[] {
  const found: string[] = [];
  const push = (raw?: string | null) => {
    if (!raw) return;
    const full = absUrl(base, raw.trim());
    if (!full || found.includes(full)) return;
    if (isMediaHref(full) || /\/download\/|\/media\/|\/uploads?\//i.test(full)) found.push(full);
  };

  for (const m of html.matchAll(/<(?:video|source)[^>]+src=["']([^"']+)["']/gi)) push(m[1]);
  for (const m of html.matchAll(/property=["']og:video(?::url)?["'][^>]*content=["']([^"']+)["']/gi))
    push(m[1]);
  for (const m of html.matchAll(/content=["']([^"']+)["'][^>]*property=["']og:video(?::url)?["']/gi))
    push(m[1]);
  for (const m of html.matchAll(/(?:href|src|data-src|data-url|data-video)=["']([^"']+)["']/gi)) {
    if (isMediaHref(m[1]) || /\/uploads?\/|\/media\//i.test(m[1])) push(m[1]);
  }
  // file: "...." patterns in JS
  for (const m of html.matchAll(/(?:file|src|url|source|videoUrl|mediaUrl)\s*[:=]\s*["']([^"']+\.(?:mp4|webm|m4v|mov|m3u8)[^"']*)["']/gi))
    push(m[1]);
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(m[1]);
      const list = Array.isArray(data) ? data : data["@graph"] ? data["@graph"] : [data];
      for (const item of list) {
        if (!item) continue;
        for (const key of ["contentUrl", "embedUrl", "url"]) {
          if (typeof item[key] === "string") push(item[key]);
        }
        if (Array.isArray(item.encoding)) {
          for (const e of item.encoding) if (e?.contentUrl) push(e.contentUrl);
        }
      }
    } catch {
      /* ignore */
    }
  }
  return found;
}

async function fetchHtml(url: string): Promise<string> {
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
        Accept: "text/html,application/xhtml+xml,*/*;q=0.8",
      },
      redirect: "follow",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } catch {
    const proxies = [
      `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
      `https://corsproxy.io/?${encodeURIComponent(url)}`,
    ];
    for (const p of proxies) {
      try {
        const res = await fetch(p, { redirect: "follow" });
        if (res.ok) {
          const text = await res.text();
          if (text.length > 50) return text;
        }
      } catch {
        /* next */
      }
    }
    throw new Error("Could not load page");
  }
}

async function resolveMedia(pageOrFile: string): Promise<{ mediaUrl: string; pageUrl: string } | null> {
  let target: URL;
  try {
    target = new URL(pageOrFile);
  } catch {
    return null;
  }
  if (target.protocol !== "https:" && target.protocol !== "http:") return null;
  if (isBlockedHost(target.hostname)) return null;

  // Already a media file
  if (isMediaHref(target.pathname + target.search)) {
    return { mediaUrl: target.toString(), pageUrl: target.toString() };
  }

  const html = await fetchHtml(target.toString());
  const media = extractMediaUrls(html, target.origin);
  if (!media.length) return null;
  return { mediaUrl: media[0], pageUrl: target.toString() };
}

export const Route = createFileRoute("/api/family-media")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const u = new URL(request.url);
        const resolve = u.searchParams.get("resolve");
        const stream = u.searchParams.get("stream") || u.searchParams.get("url");

        // Resolve page → direct media URL (JSON)
        if (resolve) {
          try {
            const found = await resolveMedia(resolve);
            if (!found) {
              return Response.json(
                { error: "No playable video file found on that page. Ask the site owner to link a direct .mp4/.webm file." },
                { status: 404 },
              );
            }
            return Response.json(found);
          } catch (e: any) {
            return Response.json({ error: e?.message || "Resolve failed" }, { status: 502 });
          }
        }

        // Proxy stream for in-app playback (Range supported)
        if (!stream) {
          return Response.json({ error: "resolve or stream required" }, { status: 400 });
        }

        let source: URL;
        try {
          source = new URL(stream);
        } catch {
          return new Response("Invalid media URL", { status: 400 });
        }
        if (source.protocol !== "https:" && source.protocol !== "http:") {
          return new Response("Only http(s) media allowed", { status: 400 });
        }
        if (isBlockedHost(source.hostname)) {
          return new Response("Host not allowed", { status: 403 });
        }

        const range = request.headers.get("range");
        const buildHeaders = (url: URL) => {
          const headers = new Headers({
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
            Accept: "*/*",
            "Accept-Encoding": "identity",
          });
          if (url.hostname.includes("archive.org")) {
            headers.set("Referer", "https://archive.org/");
          } else {
            headers.set("Referer", url.origin + "/");
          }
          if (range) headers.set("Range", range);
          return headers;
        };

        // Follow redirects manually (archive.org → ia*.archive.org)
        let upstream: Response | null = null;
        let current = source.toString();
        try {
          for (let i = 0; i < 6; i++) {
            const curUrl = new URL(current);
            if (isBlockedHost(curUrl.hostname)) {
              return new Response("Host not allowed", { status: 403 });
            }
            const res = await fetch(current, {
              headers: buildHeaders(curUrl),
              redirect: "manual",
            });
            if (res.status >= 300 && res.status < 400) {
              const loc = res.headers.get("location");
              if (!loc) break;
              current = new URL(loc, current).toString();
              continue;
            }
            upstream = res;
            break;
          }
        } catch {
          return new Response("Could not reach media host", { status: 502 });
        }
        if (!upstream) {
          return new Response("Too many redirects", { status: 502 });
        }
        if (!upstream.ok && upstream.status !== 206) {
          return new Response("Media unavailable", { status: upstream.status >= 400 ? upstream.status : 502 });
        }

        const out = new Headers({
          "Content-Type": upstream.headers.get("content-type") || "video/mp4",
          "Accept-Ranges": upstream.headers.get("accept-ranges") || "bytes",
          "Cache-Control": "private, max-age=3600",
          "Access-Control-Allow-Origin": "*",
        });
        for (const h of ["content-length", "content-range", "etag", "last-modified"]) {
          const v = upstream.headers.get(h);
          if (v) out.set(h, v);
        }
        // Inline for player (not attachment)
        const name = source.pathname.split("/").pop() || "video.mp4";
        out.set("Content-Disposition", `inline; filename="${name.replace(/[^\w.\-]+/g, "_")}"`);

        return new Response(upstream.body, { status: upstream.status, headers: out });
      },
    },
  },
});
