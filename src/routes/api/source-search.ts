import { createFileRoute } from "@tanstack/react-router";

export type SourceHit = {
  title: string;
  url: string;
  /** Direct media file if found (.mp4, .webm, etc.) — usable for Play/Download */
  mediaUrl?: string;
  poster?: string;
  year?: string;
  overview?: string;
  from?: "source" | "media" | "hybrid";
};

function absUrl(base: string, href: string): string | null {
  try {
    return new URL(href, base).toString();
  } catch {
    return null;
  }
}

function stripTags(s: string) {
  return s
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function isMediaHref(href: string) {
  return /\.(mp4|m4v|webm|mov|ogg|mp3|m4a|mkv)(\?|#|$)/i.test(href);
}

function isProbablyPage(href: string) {
  if (isMediaHref(href)) return false;
  if (/^mailto:|^tel:|^javascript:/i.test(href)) return false;
  return true;
}

/** Pull direct video / download URLs from HTML */
function extractMediaUrls(html: string, base: string): string[] {
  const found: string[] = [];
  const push = (raw?: string | null) => {
    if (!raw) return;
    const full = absUrl(base, raw.trim());
    if (!full || found.includes(full)) return;
    if (isMediaHref(full) || /\/download\//i.test(full)) found.push(full);
  };

  // <video src> / <source src>
  for (const m of html.matchAll(/<(?:video|source)[^>]+src=["']([^"']+)["']/gi)) push(m[1]);
  // og:video
  for (const m of html.matchAll(/property=["']og:video(?::url)?["'][^>]*content=["']([^"']+)["']/gi))
    push(m[1]);
  for (const m of html.matchAll(/content=["']([^"']+)["'][^>]*property=["']og:video(?::url)?["']/gi))
    push(m[1]);
  // Any href/src ending in media extension
  for (const m of html.matchAll(/(?:href|src|data-src|data-url)=["']([^"']+\.(?:mp4|m4v|webm|mov|ogg|mkv)[^"']*)["']/gi))
    push(m[1]);
  // JSON-LD VideoObject
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(m[1]);
      const list = Array.isArray(data) ? data : data["@graph"] ? data["@graph"] : [data];
      for (const item of list) {
        if (!item) continue;
        const content =
          item.contentUrl || item.embedUrl || item.url || item.encoding?.contentUrl;
        if (typeof content === "string") push(content);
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

function parseHits(html: string, base: string, query: string, limit = 40): SourceHit[] {
  const hits: SourceHit[] = [];
  const seen = new Set<string>();
  const qLower = query.toLowerCase();

  const pageMedia = extractMediaUrls(html, base);
  const ogImage =
    html.match(/property=["']og:image["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
    html.match(/content=["']([^"']+)["'][^>]*property=["']og:image["']/i)?.[1];

  // Direct media links with nearby text as title
  for (const media of pageMedia) {
    const name = decodeURIComponent(media.split("/").pop() || "Video")
      .replace(/\.[a-z0-9]+$/i, "")
      .replace(/[_\-\.]+/g, " ")
      .trim();
    const title = name || "Family video";
    if (qLower && !title.toLowerCase().includes(qLower) && pageMedia.length > 3) {
      // keep if few results overall; filter only when many files
    }
    const key = media;
    if (seen.has(key)) continue;
    seen.add(key);
    hits.push({
      title,
      url: media,
      mediaUrl: media,
      poster: ogImage ? absUrl(base, ogImage) || undefined : undefined,
      from: "media",
    });
  }

  // Anchors: pages or download links
  const linkRe = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = linkRe.exec(html)) && hits.length < limit) {
    const href = m[1];
    const inner = m[2];
    if (!href || href.startsWith("#") || href.startsWith("javascript:")) continue;
    if (/login|register|privacy|terms|cdn-cgi|wp-admin|facebook|twitter/i.test(href)) continue;

    const full = absUrl(base, href);
    if (!full || seen.has(full)) continue;

    const media = isMediaHref(href) ? full : undefined;
    const img =
      inner.match(/<img[^>]+(?:src|data-src|data-lazy-src)=["']([^"']+)["']/i)?.[1];
    const titleAttr = inner.match(/title=["']([^"']+)["']/i)?.[1];
    const alt = inner.match(/alt=["']([^"']+)["']/i)?.[1];
    let title = stripTags(titleAttr || alt || inner).slice(0, 140);
    if (!title || title.length < 2) {
      if (media) title = decodeURIComponent(media.split("/").pop() || "Video").replace(/\.[a-z0-9]+$/i, " ");
      else continue;
    }
    if (/home|menu|login|sign|search|subscribe/i.test(title) && !media) continue;

    // Prefer query match when searching
    if (qLower && title.toLowerCase().includes(qLower) === false && !media) {
      if (!/video|watch|download|gallery|media|clip/i.test(href + title)) continue;
    }

    seen.add(full);
    hits.push({
      title: title.trim(),
      url: full,
      mediaUrl: media,
      poster: img ? absUrl(base, img) || undefined : undefined,
      from: media ? "media" : "source",
    });
  }

  // Sort: direct media first, then title match
  hits.sort((a, b) => {
    const am = a.mediaUrl ? 0 : 1;
    const bm = b.mediaUrl ? 0 : 1;
    if (am !== bm) return am - bm;
    const aq = a.title.toLowerCase().includes(qLower) ? 0 : 1;
    const bq = b.title.toLowerCase().includes(qLower) ? 0 : 1;
    return aq - bq;
  });

  return hits.slice(0, limit);
}

async function fetchHtmlDirect(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
    },
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.text();
}

async function fetchHtmlProxy(url: string): Promise<string> {
  const proxies = [
    `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`,
    `https://corsproxy.io/?${encodeURIComponent(url)}`,
  ];
  let lastErr = "proxy failed";
  for (const p of proxies) {
    try {
      const res = await fetch(p, { headers: { Accept: "text/html,*/*" }, redirect: "follow" });
      if (!res.ok) {
        lastErr = `proxy HTTP ${res.status}`;
        continue;
      }
      const text = await res.text();
      if (text && text.length > 80) return text;
      lastErr = "empty proxy body";
    } catch (e: any) {
      lastErr = e?.message || "proxy error";
    }
  }
  throw new Error(lastErr);
}

async function fetchHtml(url: string): Promise<string> {
  try {
    return await fetchHtmlDirect(url);
  } catch {
    return await fetchHtmlProxy(url);
  }
}

/** Fetch a detail page and try to discover a direct media URL */
async function enrichWithMedia(hit: SourceHit, base: string): Promise<SourceHit> {
  if (hit.mediaUrl) return hit;
  if (!isProbablyPage(hit.url)) return hit;
  try {
    const html = await fetchHtml(hit.url);
    const media = extractMediaUrls(html, base);
    if (media[0]) {
      return {
        ...hit,
        mediaUrl: media[0],
        from: "media",
        poster:
          hit.poster ||
          absUrl(
            base,
            html.match(/property=["']og:image["'][^>]*content=["']([^"']+)["']/i)?.[1] || "",
          ) ||
          hit.poster,
      };
    }
  } catch {
    /* keep page-only hit */
  }
  return hit;
}

export const Route = createFileRoute("/api/source-search")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const u = new URL(request.url);
        const q = (u.searchParams.get("q") || "").trim();
        const baseRaw = (u.searchParams.get("base") || "").trim();
        const customPath = (u.searchParams.get("path") || "").trim();
        const analyzeUrl = (u.searchParams.get("analyze") || "").trim();

        if (!q && !analyzeUrl) {
          return Response.json({ error: "q or analyze required" }, { status: 400 });
        }
        if (!baseRaw && !analyzeUrl) {
          return Response.json({ error: "base required" }, { status: 400 });
        }

        let base = "";
        try {
          if (baseRaw) {
            const b = new URL(/^https?:\/\//i.test(baseRaw) ? baseRaw : `https://${baseRaw}`);
            base = b.origin;
          } else if (analyzeUrl) {
            base = new URL(analyzeUrl).origin;
          }
        } catch {
          return Response.json({ error: "Invalid URL" }, { status: 400 });
        }

        const errors: string[] = [];
        let hits: SourceHit[] = [];

        if (analyzeUrl) {
          try {
            const html = await fetchHtml(analyzeUrl);
            hits = parseHits(html, base, q || "");
            if (!hits.length) {
              const media = extractMediaUrls(html, base);
              const title =
                stripTags(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "") ||
                "Video";
              hits = media.length
                ? media.map((mediaUrl) => ({
                    title,
                    url: mediaUrl,
                    mediaUrl,
                    from: "media" as const,
                  }))
                : [{ title, url: analyzeUrl, from: "source" as const }];
            }
          } catch (e: any) {
            errors.push(`analyze: ${e?.message || "failed"}`);
          }
        }

        if (!hits.length && q) {
          const encoded = encodeURIComponent(q);
          const slug = q.trim().replace(/\s+/g, "-");
          const paths = customPath
            ? [customPath.replace(/\{q\}/gi, encoded)]
            : [
                `/?s=${encoded}`,
                `/search?q=${encoded}`,
                `/search?s=${encoded}`,
                `/?q=${encoded}`,
                `/videos?q=${encoded}`,
                `/gallery?s=${encoded}`,
                `/media?q=${encoded}`,
                `/${slug}`,
                `/`,
              ];

          for (const path of paths) {
            try {
              const target = new URL(path.startsWith("http") ? path : path, base).toString();
              const html = await fetchHtml(target);
              const parsed = parseHits(html, base, q);
              if (parsed.length) {
                hits = parsed;
                // Enrich first few page hits with media from detail pages
                const top = hits.slice(0, 8);
                const enriched = await Promise.all(top.map((h) => enrichWithMedia(h, base)));
                hits = [...enriched, ...hits.slice(8)];
                break;
              }
              errors.push(`${path}: no videos found`);
            } catch (e: any) {
              errors.push(`${path}: ${e?.message || "fetch failed"}`);
            }
          }
        }

        // Last resort: open homepage and filter by query in titles
        if (!hits.length && q) {
          try {
            const html = await fetchHtml(base + "/");
            hits = parseHits(html, base, q).filter(
              (h) =>
                h.mediaUrl ||
                h.title.toLowerCase().includes(q.toLowerCase()) ||
                /video|clip|christmas|family|gallery/i.test(h.title + h.url),
            );
          } catch (e: any) {
            errors.push(`home: ${e?.message || "failed"}`);
          }
        }

        return Response.json({
          hits,
          source: base,
          errors: errors.slice(0, 10),
          mode: hits.some((h) => h.mediaUrl) ? "media" : hits.length ? "pages" : "empty",
        });
      },
    },
  },
});
