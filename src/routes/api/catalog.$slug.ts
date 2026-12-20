import { createFileRoute } from "@tanstack/react-router";
import {
  isCatalogSlug,
  mapTmdbToCatalog,
  mapAnilistToCatalog,
  type CatalogSlug,
  type CatalogItem,
} from "@/lib/catalog-categories";

type CacheEntry = { at: number; items: CatalogItem[] };
const memoryCache = new Map<string, CacheEntry>();
const TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

function tmdbKey(): string {
  return (
    process.env.TMDB_API_KEY ||
    process.env.VITE_TMDB_API_KEY ||
    process.env.TMDB_READ_TOKEN ||
    ""
  );
}

async function tmdbDiscover(path: string, params: Record<string, string>): Promise<CatalogItem[]> {
  const key = tmdbKey();
  if (!key) return [];
  const url = new URL(`https://api.themoviedb.org/3${path}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set("api_key", key);
  url.searchParams.set("page", "1");
  const res = await fetch(url.toString(), { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`TMDB ${res.status}`);
  const data = (await res.json()) as { results?: Record<string, unknown>[] };
  const kind = path.includes("/tv") ? "tv" : "movie";
  return mapTmdbToCatalog(data.results ?? [], kind as "movie" | "tv");
}

async function fetchNollywood(): Promise<CatalogItem[]> {
  const today = new Date().toISOString().slice(0, 10);
  return tmdbDiscover("/discover/movie", {
    with_origin_country: "NG",
    sort_by: "primary_release_date.desc",
    "primary_release_date.lte": today,
    "vote_count.gte": "0",
  });
}

async function fetchKDrama(): Promise<CatalogItem[]> {
  const today = new Date().toISOString().slice(0, 10);
  return tmdbDiscover("/discover/tv", {
    with_origin_country: "KR",
    with_original_language: "ko",
    sort_by: "first_air_date.desc",
    "first_air_date.lte": today,
  });
}

async function fetchCDrama(): Promise<CatalogItem[]> {
  const today = new Date().toISOString().slice(0, 10);
  return tmdbDiscover("/discover/tv", {
    with_origin_country: "CN",
    with_original_language: "zh",
    sort_by: "first_air_date.desc",
    "first_air_date.lte": today,
  });
}

async function fetchAnimeAnilist(): Promise<CatalogItem[]> {
  const query = `
    query ($page: Int) {
      Page(page: $page, perPage: 30) {
        media(type: ANIME, sort: [TRENDING_DESC, START_DATE_DESC], isAdult: false) {
          id
          title { romaji english }
          coverImage { extraLarge large }
          bannerImage
          averageScore
          seasonYear
          episodes
          genres
          description
          format
        }
      }
    }`;
  const res = await fetch("https://graphql.anilist.co", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ query, variables: { page: 1 } }),
  });
  if (!res.ok) throw new Error(`AniList ${res.status}`);
  const json = (await res.json()) as {
    data?: { Page?: { media?: Record<string, unknown>[] } };
  };
  return mapAnilistToCatalog(json.data?.Page?.media ?? []);
}

async function fetchAnimeJikan(): Promise<CatalogItem[]> {
  const res = await fetch("https://api.jikan.moe/v4/top/anime?filter=airing&limit=25");
  if (!res.ok) throw new Error(`Jikan ${res.status}`);
  const json = (await res.json()) as {
    data?: Array<{
      mal_id: number;
      title: string;
      title_english?: string;
      year?: number;
      score?: number;
      synopsis?: string;
      images?: { jpg?: { large_image_url?: string; image_url?: string } };
    }>;
  };
  return (json.data ?? []).map((a) => ({
    key: `mal:${a.mal_id}`,
    title: a.title_english || a.title,
    year: a.year ?? null,
    rating: a.score ?? 0,
    poster:
      a.images?.jpg?.large_image_url ||
      a.images?.jpg?.image_url ||
      "",
    overview: a.synopsis?.slice(0, 400),
    type: "Anime" as const,
    playable: false,
    anilistId: null,
    mediaType: "anime" as const,
  }));
}

async function loadSlug(slug: CatalogSlug): Promise<CatalogItem[]> {
  if (slug === "nollywood") return fetchNollywood();
  if (slug === "k-drama") return fetchKDrama();
  if (slug === "c-drama") return fetchCDrama();
  try {
    return await fetchAnimeAnilist();
  } catch {
    return fetchAnimeJikan();
  }
}

export const Route = createFileRoute("/api/catalog/$slug")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const slug = params.slug;
        if (!isCatalogSlug(slug)) {
          return Response.json({ error: "Unknown category" }, { status: 404 });
        }

        const cached = memoryCache.get(slug);
        const now = Date.now();
        if (cached && now - cached.at < TTL_MS) {
          return Response.json(
            { slug, items: cached.items, cached: true, ageMs: now - cached.at },
            {
              headers: {
                "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400",
              },
            },
          );
        }

        try {
          const items = await loadSlug(slug);
          memoryCache.set(slug, { at: now, items });
          return Response.json(
            { slug, items, cached: false },
            {
              headers: {
                "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400",
              },
            },
          );
        } catch (e) {
          // Serve stale if present
          if (cached?.items?.length) {
            return Response.json({
              slug,
              items: cached.items,
              cached: true,
              stale: true,
              error: String(e),
            });
          }
          return Response.json(
            { slug, items: [], error: String(e) },
            { status: 502 },
          );
        }
      },
    },
  },
});
