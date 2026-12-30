/**
 * Client-side catalog fetchers (same pattern as src/lib/tmdb.ts).
 * Uses VITE_TMDB_API_KEY — the normal TMDB v3 API key.
 */
import { TMDB_KEY, TMDB_ENABLED, type TmdbItem } from "./tmdb";
import {
  mapTmdbToCatalog,
  mapAnilistToCatalog,
  type CatalogItem,
  type CatalogSlug,
} from "./catalog-categories";

async function tmdbDiscover(
  path: "/discover/movie" | "/discover/tv",
  params: Record<string, string>,
): Promise<CatalogItem[]> {
  if (!TMDB_ENABLED) return [];
  const url = new URL(`https://api.themoviedb.org/3${path}`);
  url.searchParams.set("api_key", TMDB_KEY);
  url.searchParams.set("page", "1");
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error(`TMDB ${res.status}`);
  const data = (await res.json()) as { results?: TmdbItem[] };
  const kind = path.includes("/tv") ? "tv" : "movie";
  return mapTmdbToCatalog((data.results ?? []) as unknown as Record<string, unknown>[], kind);
}


async function fetchAnimeAnilistPages(pages = 3): Promise<CatalogItem[]> {
  const { fetchAnilistAnimePage, fetchAnilistPopularPage } = await import("./anilist");
  const { mapAnilistToCatalog } = await import("./catalog-categories");
  const seen = new Set<number>();
  const out: CatalogItem[] = [];
  for (let page = 1; page <= pages; page++) {
    const batch =
      page <= 2
        ? await fetchAnilistAnimePage(page, 30)
        : await fetchAnilistPopularPage(page - 2, 30);
    for (const m of batch) {
      if (!m?.id || seen.has(m.id)) continue;
      seen.add(m.id);
      out.push(...mapAnilistToCatalog([m as unknown as Record<string, unknown>]));
    }
  }
  return out;
}

async function fetchAnimeJikan(): Promise<CatalogItem[]> {
  const res = await fetch("https://api.jikan.moe/v4/top/anime?filter=bypopularity&limit=25");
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
    overview: (a.synopsis || "").slice(0, 400),
    type: "Anime" as const,
    playable: false,
    mediaType: "anime" as const,
  }));
}

/** Japanese anime — AniList is the primary metadata source. */
async function fetchAnimeCatalog(): Promise<CatalogItem[]> {
  try {
    const items = await fetchAnimeAnilistPages(4);
    if (items.length > 0) return items;
  } catch {
    /* fall through */
  }
  try {
    return await fetchAnimeJikan();
  } catch {
    return [];
  }
}


export async function fetchCatalogSlug(slug: CatalogSlug): Promise<CatalogItem[]> {
  const today = new Date().toISOString().slice(0, 10);
  if (slug === "nollywood") {
    return tmdbDiscover("/discover/movie", {
      with_origin_country: "NG",
      sort_by: "primary_release_date.desc",
      "primary_release_date.lte": today,
      "vote_count.gte": "0",
    });
  }
  if (slug === "k-drama") {
    return tmdbDiscover("/discover/tv", {
      with_origin_country: "KR",
      with_original_language: "ko",
      sort_by: "first_air_date.desc",
      "first_air_date.lte": today,
    });
  }
  if (slug === "c-drama") {
    return tmdbDiscover("/discover/tv", {
      with_origin_country: "CN",
      with_original_language: "zh",
      sort_by: "first_air_date.desc",
      "first_air_date.lte": today,
    });
  }
  // anime — Japanese animation from TMDB (real IDs so detail pages open)
  try {
    const [tv, films] = await Promise.all([
      tmdbDiscover("/discover/tv", {
        with_genres: "16",
        with_original_language: "ja",
        sort_by: "popularity.desc",
        "first_air_date.gte": "2015-01-01",
        "vote_count.gte": "30",
      }),
      tmdbDiscover("/discover/movie", {
        with_genres: "16",
        with_original_language: "ja",
        sort_by: "popularity.desc",
        "primary_release_date.gte": "2015-01-01",
        "vote_count.gte": "20",
      }),
    ]);
    const seen = new Set<number>();
    const out: CatalogItem[] = [];
    for (const it of [...tv, ...films]) {
      const id = it.tmdbId;
      if (id == null || seen.has(id)) continue;
      seen.add(id);
      out.push({ ...it, type: "Anime" });
    }
    if (out.length > 0) return out;
  } catch {
    /* fall through */
  }
  try {
    return await fetchAnimeAnilist();
  } catch {
    return fetchAnimeJikan();
  }
}
