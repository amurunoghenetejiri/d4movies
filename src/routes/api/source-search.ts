import { createFileRoute } from "@tanstack/react-router";

type Hit = { title: string; url: string; poster?: string; year?: string };

function absUrl(base: string, href: string): string | null {
  try {
    return new URL(href, base).toString();
  } catch {
    return null;
  }
}

function stripTags(s: string) {
  return s.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function parseHits(html: string, base: string, limit = 24): Hit[] {
  const hits: Hit[] = [];
  const seen = new Set<string>();

  // og:image as page-level poster fallback
  const ogImage = html.match(/property=["']og:image["']\s+content=["']([^"']+)["']/i)?.[1]
    || html.match(/content=["']([^"']+)["']\s+property=["']og:image["']/i)?.[1];

  // Anchor-heavy card patterns: <a href="..."><img ...><...title...>
  const linkRe = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = linkRe.exec(html)) && hits.length < limit) {
    const href = m[1];
    const inner = m[2];
    if (!href || href.startsWith("#") || href.startsWith("javascript:")) continue;
    if (/login|register|contact|about|privacy|terms|cdn-cgi/i.test(href)) continue;

    const full = absUrl(base, href);
    if (!full || seen.has(full)) continue;

    // Prefer media-like paths
    const pathScore =
      /movie|film|watch|title|series|tv|episode|download|play/i.test(href) ? 2 :
      /\d{4}/.test(href) ? 1 : 0;

    const img = inner.match(/<img[^>]+(?:src|data-src|data-lazy-src)=["']([^"']+)["']/i)?.[1];
    const titleAttr = inner.match(/title=["']([^"']+)["']/i)?.[1];
    const alt = inner.match(/alt=["']([^"']+)["']/i)?.[1];
    let title = stripTags(titleAttr || alt || inner).slice(0, 120);
    if (!title || title.length < 2) continue;
    if (/home|menu|login|sign|search|facebook|twitter|instagram/i.test(title) && pathScore === 0) continue;

    // Skip pure nav noise without image
    if (!img && pathScore === 0) continue;

    const year = title.match(/\b(19|20)\d{2}\b/)?.[0];
    const poster = img ? absUrl(base, img) || undefined : undefined;
    seen.add(full);
    hits.push({ title, url: full, poster, year });
  }

  // If almost empty, try title tags on listing
  if (hits.length < 3) {
    const titles = [...html.matchAll(/<(?:h[1-3]|h2)[^>]*>([\s\S]*?)<\/h[1-3]>/gi)].slice(0, 12);
    for (const t of titles) {
      const title = stripTags(t[1]).slice(0, 120);
      if (title.length < 3) continue;
      hits.push({ title, url: base, poster: ogImage ? absUrl(base, ogImage) || undefined : undefined });
    }
  }

  // Dedupe by title
  const byTitle = new Map<string, Hit>();
  for (const h of hits) {
    const k = h.title.toLowerCase();
    if (!byTitle.has(k)) byTitle.set(k, h);
  }
  return [...byTitle.values()].slice(0, limit);
}

async function fetchHtml(url: string, signal?: AbortSignal): Promise<string> {
  const res = await fetch(url, {
    signal,
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
      Accept: "text/html,application/xhtml+xml",
    },
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`Fetch ${res.status}`);
  const ct = res.headers.get("content-type") || "";
  if (ct && !/html|text|xml/i.test(ct)) throw new Error("Not HTML");
  return await res.text();
}

export const Route = createFileRoute("/api/source-search")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const u = new URL(request.url);
        const q = (u.searchParams.get("q") || "").trim();
        const baseRaw = (u.searchParams.get("base") || "").trim();
        const customPath = (u.searchParams.get("path") || "").trim();
        if (!q || !baseRaw) {
          return Response.json({ error: "q and base required" }, { status: 400 });
        }

        let base: string;
        try {
          const b = new URL(/^https?:\/\//i.test(baseRaw) ? baseRaw : `https://${baseRaw}`);
          base = b.origin;
        } catch {
          return Response.json({ error: "Invalid base URL" }, { status: 400 });
        }

        const encoded = encodeURIComponent(q);
        const paths = customPath
          ? [customPath.replace(/\{q\}/gi, encoded)]
          : [
              `/?s=${encoded}`,
              `/search?q=${encoded}`,
              `/search?s=${encoded}`,
              `/search/${encoded}`,
              `/?q=${encoded}`,
            ];

        const errors: string[] = [];
        for (const path of paths) {
          try {
            const target = new URL(path.startsWith("http") ? path : path, base).toString();
            const html = await fetchHtml(target);
            const hits = parseHits(html, base);
            if (hits.length) {
              return Response.json({ hits, source: base, via: target });
            }
            errors.push(`${path}: empty`);
          } catch (e: any) {
            errors.push(`${path}: ${e?.message || "fail"}`);
          }
        }

        return Response.json({ hits: [], errors }, { status: 404 });
      },
    },
  },
});
