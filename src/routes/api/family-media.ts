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

function isPlayableHref(href: string) {
  if (isMediaHref(href)) return true;
  if (/\.m3u8(\?|#|$)/i.test(href)) return true;
  // Common CMS / host paths that often stream even without extension in the path
  if (/\/(uploads?|media|videos?|files?|download|stream)\//i.test(href) && /\.(mp4|webm|m4v|mov|mkv|m3u8)/i.test(href))
    return true;
  return false;
}

function extractMediaUrls(html: string, base: string): string[] {
  const found: string[] = [];
  const push = (raw?: string | null) => {
    if (!raw) return;
    let s = raw.trim().replace(/\\\//g, "/");
    if (!s || s.startsWith("blob:") || s.startsWith("data:")) return;
    const full = absUrl(base, s);
    if (!full || found.includes(full)) return;
    if (isPlayableHref(full) || isMediaHref(full)) found.push(full);
  };

  // <video src> / <source src>
  for (const m of html.matchAll(/<(?:video|source)[^>]+src=["']([^"']+)["']/gi)) push(m[1]);
  // data-* video attributes
  for (const m of html.matchAll(/data-(?:src|video|file|mp4|url|stream|media)=["']([^"']+)["']/gi)) push(m[1]);
  // iframe embeds (often hold the real player page)
  for (const m of html.matchAll(/<iframe[^>]+src=["']([^"']+)["']/gi)) push(m[1]);
  // poster is not media — skip; bare paths in download buttons
  for (const m of html.matchAll(/href=["']([^"']*download[^"']*)["']/gi)) push(m[1]);
  for (const m of html.matchAll(/href=["']([^"']+(?:\.mp4|\.webm|\.m4v|\.mov|\.mkv|\.m3u8)[^"']*)["']/gi)) push(m[1]);

  // og:video
  for (const m of html.matchAll(/property=["']og:video(?::url)?["'][^>]*content=["']([^"']+)["']/gi))
    push(m[1]);
  for (const m of html.matchAll(/content=["']([^"']+)["'][^>]*property=["']og:video(?::url)?["']/gi))
    push(m[1]);
  // Any quoted URL with media extension (HTML + inline JS)
  for (const m of html.matchAll(/["'](https?:\/\/[^"']+\.(?:mp4|m4v|webm|mov|mkv|m3u8)[^"']*)["']/gi))
    push(m[1]);
  for (const m of html.matchAll(/["'](\/[^"']+\.(?:mp4|m4v|webm|mov|mkv|m3u8)[^"']*)["']/gi))
    push(m[1]);
  // JS config: file/src/url/source/videoUrl/…
  for (const m of html.matchAll(
    /(?:file|src|url|source|videoUrl|mediaUrl|file_url|stream_url|playbackUrl)\s*[:=]\s*["']([^"']+)["']/gi,
  ))
    push(m[1]);
  // WordPress / typical upload paths
  for (const m of html.matchAll(/["']([^"']*\/wp-content\/uploads\/[^"']+\.(?:mp4|webm|m4v|mov)[^"']*)["']/gi))
    push(m[1]);
  // JSON-LD VideoObject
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
  // Prefer progressive mp4 before m3u8
  found.sort((a, b) => {
    const ap = /\.mp4/i.test(a) ? 0 : /\.m3u8/i.test(a) ? 2 : 1;
    const bp = /\.mp4/i.test(b) ? 0 : /\.m3u8/i.test(b) ? 2 : 1;
    return ap - bp;
  });
  return found;
}

/** Links that might be video detail pages (no extension). */
function extractCandidatePages(html: string, base: string, query?: string): string[] {
  const pages: string[] = [];
  const q = (query || "").toLowerCase().trim();
  for (const m of html.matchAll(/<a[^>]+href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const href = m[1];
    const text = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
    const full = absUrl(base, href);
    if (!full || pages.includes(full)) continue;
    if (isMediaHref(full)) continue;
    if (/\.(css|js|json|xml|jpg|jpeg|png|gif|webp|svg)(\?|$)/i.test(full)) continue;
    if (q && !(text.includes(q) || full.toLowerCase().includes(q.replace(/\s+/g, "-")))) {
      if (!/video|watch|play|gallery|media|clip|movie/i.test(href + text)) continue;
    }
    pages.push(full);
    if (pages.length >= 8) break;
  }
  return pages;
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

async function resolveMedia(
  pageOrFile: string,
  titleHint?: string,
): Promise<{ mediaUrl: string; pageUrl: string } | null> {
  let target: URL;
  try {
    target = new URL(pageOrFile);
  } catch {
    return null;
  }
  if (target.protocol !== "https:" && target.protocol !== "http:") return null;
  if (isBlockedHost(target.hostname)) return null;

  // Already a media file
  if (isMediaHref(target.pathname + target.search) || /\.m3u8(\?|$)/i.test(target.pathname)) {
    return { mediaUrl: target.toString(), pageUrl: target.toString() };
  }

  const visited = new Set<string>();
  const queue: string[] = [target.toString()];

  while (queue.length && visited.size < 12) {
    const current = queue.shift()!;
    if (visited.has(current)) continue;
    visited.add(current);
    let html = "";
    try {
      html = await fetchHtml(current);
    } catch {
      continue;
    }

    // Direct media in page / scripts / iframes attributes
    const media = extractMediaUrls(html, current).filter((u) => {
      try {
        const h = new URL(u).hostname;
        // Keep same-site or known media hosts; still allow absolute media files
        return true;
      } catch {
        return false;
      }
    });
    // Prefer real files over iframe HTML pages
    const files = media.filter((u) => isMediaHref(u) || /\.m3u8/i.test(u));
    if (files.length) {
      return { mediaUrl: files[0], pageUrl: current };
    }

    // iframe pages → dig next
    for (const m of html.matchAll(/<iframe[^>]+src=["']([^"']+)["']/gi)) {
      const full = absUrl(current, m[1]);
      if (full && !visited.has(full) && !isBlockedHost(new URL(full).hostname)) {
        queue.push(full);
      }
    }

    // Candidate internal links (title-aware)
    for (const page of extractCandidatePages(html, current, titleHint).slice(0, 6)) {
      if (!visited.has(page)) queue.push(page);
    }
  }
  return null;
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
            const titleHint = u.searchParams.get("title") || undefined;
            const found = await resolveMedia(resolve, titleHint || undefined);
            if (!found) {
              return Response.json(
                {
                  error:
                    "Still no playable file on this family page after a deep search. The site may load video only after login or with a private player. Add a direct file link on that page, or upload the video to D4MOVIES.",
                },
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
        const buildHeaders = (url: URL, withRange: boolean) => {
          const headers = new Headers({
            "User-Agent":
              "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
            Accept: "*/*",
            "Accept-Encoding": "identity",
          });
          if (url.hostname.includes("archive.org")) {
            headers.set("Referer", "https://archive.org/");
            headers.set("Origin", "https://archive.org");
          } else {
            headers.set("Referer", url.origin + "/");
          }
          // Only attach Range on the final hop (after redirects) so Archive honors it
          if (withRange && range) headers.set("Range", range);
          return headers;
        };

        // Follow redirects manually (archive.org → ia*.archive.org), then Range on final
        let upstream: Response | null = null;
        let current = source.toString();
        try {
          for (let i = 0; i < 8; i++) {
            const curUrl = new URL(current);
            if (isBlockedHost(curUrl.hostname)) {
              return new Response("Host not allowed", { status: 403 });
            }
            // First hops: no Range (redirect only). Last attempt includes Range.
            const isLikelyFinal = curUrl.hostname.startsWith("ia") && curUrl.hostname.includes("archive.org");
            const res = await fetch(current, {
              headers: buildHeaders(curUrl, isLikelyFinal || i === 7),
              redirect: "manual",
            });
            if (res.status >= 300 && res.status < 400) {
              const loc = res.headers.get("location");
              if (!loc) break;
              current = new URL(loc, current).toString();
              continue;
            }
            // If we got 200 on a non-final host without Range, but client asked Range, re-request
            if (range && res.status === 200 && !isLikelyFinal) {
              // still use body if it's the file
              upstream = res;
              break;
            }
            if (range && res.status === 200 && isLikelyFinal) {
              // Server ignored Range — accept 200 (browser can still play progressive)
              upstream = res;
              break;
            }
            upstream = res;
            break;
          }
          // If final URL known but last response missing Range 206, one explicit Range GET
          if (
            upstream &&
            range &&
            upstream.status === 200 &&
            current.includes("archive.org")
          ) {
            try {
              const ranged = await fetch(current, {
                headers: buildHeaders(new URL(current), true),
                redirect: "manual",
              });
              if (ranged.status === 206 || ranged.ok) {
                upstream = ranged;
              }
            } catch {
              /* keep previous */
            }
          }
        } catch (e: any) {
          return new Response("Could not reach media host: " + (e?.message || "error"), { status: 502 });
        }
        if (!upstream) {
          return new Response("Too many redirects", { status: 502 });
        }
        if (!upstream.ok && upstream.status !== 206) {
          return new Response("Media unavailable (" + upstream.status + ")", {
            status: upstream.status >= 400 ? upstream.status : 502,
          });
        }

        const out = new Headers({
          "Content-Type": upstream.headers.get("content-type") || "video/mp4",
          "Accept-Ranges": "bytes",
          "Cache-Control": "private, max-age=120",
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges",
        });
        for (const h of ["content-length", "content-range", "etag", "last-modified"]) {
          const v = upstream.headers.get(h);
          if (v) out.set(h, v);
        }
        const name = source.pathname.split("/").pop() || "video.mp4";
        out.set("Content-Disposition", `inline; filename="${name.replace(/[^\w.\-]+/g, "_")}"`);

        return new Response(upstream.body, { status: upstream.status, headers: out });
      },
    },
  },
});
