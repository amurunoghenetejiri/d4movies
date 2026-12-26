import { createFileRoute } from "@tanstack/react-router";

type Hit = {
  title: string;
  url: string;
  poster?: string;
  year?: string;
  overview?: string;
  from?: "source" | "tmdb" | "hybrid";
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

function parseHits(html: string, base: string, limit = 30): Hit[] {
  const hits: Hit[] = [];
  const seen = new Set<string>();

  const ogImage =
    html.match(/property=["']og:image["'][^>]*content=["']([^"']+)["']/i)?.[1] ||
    html.match(/content=["']([^"']+)["'][^>]*property=["']og:image["']/i)?.[1];

  // JSON-LD movie items
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(m[1]);
      const list = Array.isArray(data) ? data : data["@graph"] ? data["@graph"] : [data];
      for (const item of list) {
        if (!item || typeof item !== "object") continue;
        const type = String(item["@type"] || "");
        if (!/Movie|TVSeries|TVEpisode|CreativeWork/i.test(type) && !item.name) continue;
        const title = String(item.name || item.headline || "").trim();
        if (!title) continue;
        const url = item.url ? absUrl(base, String(item.url)) : base;
        const poster =
          typeof item.image === "string"
            ? item.image
            : Array.isArray(item.image)
              ? item.image[0]
              : item.image?.url;
        if (url && !seen.has(url + title)) {
          seen.add(url + title);
          hits.push({
            title,
            url,
            poster: poster ? String(poster) : undefined,
            year: String(item.datePublished || "").slice(0, 4) || undefined,
            from: "source",
          });
        }
      }
    } catch {
      /* ignore bad json-ld */
    }
  }

  const linkRe = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = linkRe.exec(html)) && hits.length < limit) {
    const href = m[1];
    const inner = m[2];
    if (!href || href.startsWith("#") || href.startsWith("javascript:")) continue;
    if (/login|register|contact|about|privacy|terms|cdn-cgi|wp-admin|facebook|twitter/i.test(href)) continue;

    const full = absUrl(base, href);
    if (!full || seen.has(full)) continue;

    const pathScore = /info\/|movie|film|watch|title|series|tv|episode|download|play|film\//i.test(href)
      ? 3
      : /\d{4}/.test(href)
        ? 1
        : 0;

    const img =
      inner.match(/<img[^>]+(?:src|data-src|data-lazy-src|data-original)=["']([^"']+)["']/i)?.[1];
    const titleAttr = inner.match(/title=["']([^"']+)["']/i)?.[1];
    const alt = inner.match(/alt=["']([^"']+)["']/i)?.[1];
    let title = stripTags(titleAttr || alt || inner).slice(0, 140);
    if (!title || title.length < 2) continue;
    if (/home|menu|login|sign|search|facebook|twitter|instagram|subscribe/i.test(title) && pathScore === 0)
      continue;
    if (!img && pathScore < 2) continue;

    const year = title.match(/\b(19|20)\d{2}\b/)?.[0];
    seen.add(full);
    hits.push({
      title,
      url: full,
      poster: img ? absUrl(base, img) || undefined : undefined,
      year,
      from: "source",
    });
  }

  if (hits.length < 2 && ogImage) {
    const pageTitle =
      stripTags(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "") ||
      stripTags(html.match(/property=["']og:title["'][^>]*content=["']([^"']+)/i)?.[1] || "");
    if (pageTitle) {
      hits.push({
        title: pageTitle.slice(0, 140),
        url: base,
        poster: absUrl(base, ogImage) || ogImage,
        from: "source",
      });
    }
  }

  const byTitle = new Map<string, Hit>();
  for (const h of hits) {
    const k = h.title.toLowerCase().replace(/\s+/g, " ");
    if (!byTitle.has(k)) byTitle.set(k, h);
  }
  return [...byTitle.values()].slice(0, limit);
}

async function fetchHtmlDirect(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
      "Cache-Control": "no-cache",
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
      const res = await fetch(p, {
        headers: { Accept: "text/html,*/*" },
        redirect: "follow",
      });
      if (!res.ok) {
        lastErr = `proxy HTTP ${res.status}`;
        continue;
      }
      const text = await res.text();
      if (text && text.length > 200) return text;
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

async function tmdbSearch(q: string, apiKey: string): Promise<Hit[]> {
  if (!apiKey) return [];
  const url = new URL("https://api.themoviedb.org/3/search/multi");
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("query", q);
  url.searchParams.set("include_adult", "false");
  const res = await fetch(url.toString());
  if (!res.ok) return [];
  const data = (await res.json()) as {
    results?: Array<{
      id: number;
      media_type?: string;
      title?: string;
      name?: string;
      poster_path?: string | null;
      release_date?: string;
      first_air_date?: string;
      overview?: string;
    }>;
  };
  return (data.results || [])
    .filter((r) => r.media_type === "movie" || r.media_type === "tv")
    .slice(0, 20)
    .map((r) => {
      const title = r.title || r.name || "Untitled";
      const year = (r.release_date || r.first_air_date || "").slice(0, 4);
      return {
        title,
        url: `https://www.themoviedb.org/${r.media_type}/${r.id}`,
        poster: r.poster_path ? `https://image.tmdb.org/t/p/w500${r.poster_path}` : undefined,
        year: year || undefined,
        overview: r.overview?.slice(0, 180),
        from: "tmdb" as const,
      };
    });
}

function sourceDeepLinks(base: string, q: string, tmdbHits: Hit[]): Hit[] {
  const slug = q.trim().replace(/\s+/g, " ");
  const encoded = encodeURIComponent(slug);
  const slugPath = slug.replace(/\s+/g, "-");
  const candidates = [
    `${base}/info/${encoded}`,
    `${base}/info/${slugPath}`,
    `${base}/movie/${slugPath}`,
    `${base}/film/${slugPath}`,
    `${base}/?s=${encoded}`,
  ];
  // Prefer pairing TMDB metadata with source watch/info URLs
  if (tmdbHits.length) {
    return tmdbHits.slice(0, 12).map((h, i) => ({
      ...h,
      url: candidates[Math.min(i, candidates.length - 1)] || candidates[0],
      from: "hybrid" as const,
    }));
  }
  return candidates.slice(0, 3).map((url) => ({
    title: q,
    url,
    from: "source" as const,
  }));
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

        const tmdbKey = process.env.VITE_TMDB_API_KEY || process.env.TMDB_API_KEY || "";
        const errors: string[] = [];
        let sourceHits: Hit[] = [];

        // 1) Analyze a specific page (MovieBox-style)
        if (analyzeUrl) {
          try {
            const html = await fetchHtml(analyzeUrl);
            sourceHits = parseHits(html, base);
            if (!sourceHits.length) {
              const title =
                stripTags(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "") ||
                stripTags(html.match(/og:title["'][^>]*content=["']([^"']+)/i)?.[1] || "") ||
                q ||
                "Title";
              const poster =
                html.match(/og:image["'][^>]*content=["']([^"']+)/i)?.[1] ||
                html.match(/content=["']([^"']+)["'][^>]*og:image/i)?.[1];
              sourceHits = [
                {
                  title: title.slice(0, 140),
                  url: analyzeUrl,
                  poster: poster ? absUrl(base, poster) || poster : undefined,
                  from: "source",
                },
              ];
            }
          } catch (e: any) {
            errors.push(`analyze: ${e?.message || "failed"}`);
          }
        }

        // 2) Search paths on the source
        if (!sourceHits.length && q) {
          const encoded = encodeURIComponent(q);
          const slug = q.trim().replace(/\s+/g, "-");
          const paths = customPath
            ? [customPath.replace(/\{q\}/gi, encoded)]
            : [
                `/?s=${encoded}`,
                `/search?q=${encoded}`,
                `/search?s=${encoded}`,
                `/search/${encoded}`,
                `/info/${encoded}`,
                `/info/${slug}`,
                `/?q=${encoded}`,
              ];

          for (const path of paths) {
            try {
              const target = new URL(path.startsWith("http") ? path : path, base).toString();
              const html = await fetchHtml(target);
              const hits = parseHits(html, base);
              if (hits.length) {
                sourceHits = hits;
                break;
              }
              errors.push(`${path}: no titles found`);
            } catch (e: any) {
              errors.push(`${path}: ${e?.message || "fetch failed"}`);
            }
          }
        }

        // 3) TMDB metadata always (posters + clean titles)
        let tmdbHits: Hit[] = [];
        if (q) {
          try {
            tmdbHits = await tmdbSearch(q, tmdbKey);
          } catch (e: any) {
            errors.push(`tmdb: ${e?.message || "failed"}`);
          }
        }

        // 4) Hybrid: if source blocked, still return TMDB cards linked to source info URLs
        let hits: Hit[] = sourceHits;
        if (!hits.length && tmdbHits.length) {
          hits = sourceDeepLinks(base, q, tmdbHits);
          errors.push("Source site blocked server fetch — showing TMDB details with source links");
        } else if (hits.length && tmdbHits.length) {
          // Enrich missing posters from TMDB by fuzzy title match
          hits = hits.map((h) => {
            if (h.poster) return h;
            const key = h.title.toLowerCase().slice(0, 18);
            const match = tmdbHits.find((t) => t.title.toLowerCase().includes(key) || key.includes(t.title.toLowerCase().slice(0, 12)));
            return match?.poster ? { ...h, poster: match.poster, year: h.year || match.year, overview: match.overview, from: "hybrid" as const } : h;
          });
        } else if (!hits.length && !tmdbHits.length) {
          hits = sourceDeepLinks(base, q || "search", []);
        }

        return Response.json({
          hits,
          source: base,
          errors: errors.slice(0, 8),
          mode: sourceHits.length ? "source" : tmdbHits.length ? "hybrid" : "fallback",
        });
      },
    },
  },
});
