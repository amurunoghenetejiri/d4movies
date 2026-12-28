import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { PLACEHOLDER_BACKDROP, PLACEHOLDER_POSTER } from "./placeholders";

export const TMDB_KEY = (import.meta.env.VITE_TMDB_API_KEY as string | undefined) ?? "";
export const TMDB_ENABLED = TMDB_KEY.length > 0;

const IMG = "https://image.tmdb.org/t/p";
export const tmdbPoster = (p: string | null, size: "w342" | "w500" | "original" = "w500") =>
  p ? `${IMG}/${size}${p}` : PLACEHOLDER_POSTER;
export const tmdbBackdrop = (p: string | null, size: "w780" | "w1280" | "original" = "w1280") =>
  p ? `${IMG}/${size}${p}` : PLACEHOLDER_BACKDROP;
export const tmdbProfile = (p: string | null, size: "w185" | "h632" = "w185") =>
  p ? `${IMG}/${size}${p}` : "";

export type TmdbItem = {
  id: number;
  title: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  vote_average: number;
  release_date?: string;
  first_air_date?: string;
  genre_ids?: number[];
  media_type?: "movie" | "tv";
};

async function tmdbFetch<T>(path: string, params: Record<string, string | number> = {}): Promise<T> {
  if (!TMDB_ENABLED) throw new Error("TMDB key missing");
  const url = new URL(`https://api.themoviedb.org/3${path}`);
  url.searchParams.set("api_key", TMDB_KEY);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const r = await fetch(url.toString());
  if (!r.ok) throw new Error(`TMDB ${r.status}`);
  return r.json();
}

const list = (path: string, params: Record<string, string | number> = {}) => ({
  queryKey: ["tmdb", path, params] as const,
  queryFn: async () => {
    const d = await tmdbFetch<{ results: TmdbItem[] }>(path, params);
    return d.results ?? [];
  },
  enabled: TMDB_ENABLED,
  staleTime: 5 * 60_000,
});

export const useTmdbTrending = () => useQuery(list("/trending/movie/week"));
export const useTmdbPopular = () => useQuery(list("/movie/popular"));
export const useTmdbTopRated = () => useQuery(list("/movie/top_rated"));
export const useTmdbNowPlaying = () => useQuery(list("/movie/now_playing"));
export const useTmdbUpcoming = () => useQuery(list("/movie/upcoming"));
export const useTmdbTvPopular = () => useQuery(list("/tv/popular"));
export const useTmdbByGenre = (genreId: number | undefined) =>
  useQuery({
    ...list("/discover/movie", { with_genres: genreId ?? 28, sort_by: "popularity.desc" }),
    enabled: genreId != null && genreId > 0,
  });

/** Infinite paginated discovery — used for the home page endless feed. */
export function useTmdbInfiniteDiscover() {
  return useInfiniteQuery({
    queryKey: ["tmdb", "infinite", "discover"],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      const d = await tmdbFetch<{ results: TmdbItem[]; page: number; total_pages: number }>(
        "/discover/movie",
        { sort_by: "popularity.desc", page: pageParam as number, "vote_count.gte": 50 },
      );
      return d;
    },
    getNextPageParam: (last) => (last.page < Math.min(last.total_pages, 500) ? last.page + 1 : undefined),
    enabled: TMDB_ENABLED,
    staleTime: 5 * 60_000,
  });
}

// Common TMDb genre IDs

/** Japanese anime — TV series (Animation + original language ja). */
export function useTmdbAnime(limitPages = 3) {
  return useQuery({
    queryKey: ["tmdb", "anime", "tv", limitPages],
    queryFn: async () => {
      const out: TmdbItem[] = [];
      const seen = new Set<number>();
      for (let page = 1; page <= limitPages; page++) {
        const d = await tmdbFetch<{ results: TmdbItem[] }>("/discover/tv", {
          with_genres: 16,
          with_original_language: "ja",
          sort_by: "popularity.desc",
          "first_air_date.gte": "2015-01-01",
          "vote_count.gte": 30,
          page,
        });
        for (const it of d.results ?? []) {
          if (!it?.id || seen.has(it.id)) continue;
          seen.add(it.id);
          out.push({ ...it, media_type: "tv", title: (it as any).name || it.title });
        }
      }
      // Top anime films (Japanese animation movies)
      const films = await tmdbFetch<{ results: TmdbItem[] }>("/discover/movie", {
        with_genres: 16,
        with_original_language: "ja",
        sort_by: "popularity.desc",
        page: 1,
      });
      for (const it of films.results ?? []) {
        if (!it?.id || seen.has(it.id)) continue;
        seen.add(it.id);
        out.push({ ...it, media_type: "movie" });
      }
      return out;
    },
    enabled: TMDB_ENABLED,
    staleTime: 30 * 60_000,
  });
}

/** Nollywood-leaning discover: English + Nigeria keywords via multi search batches */
export function useTmdbNollywood() {
  return useQuery({
    queryKey: ["tmdb", "nollywood"],
    queryFn: async () => {
      const queries = ["nollywood", "nigeria movie", "funke akindele", "genevieve nnaji", "ramsey noah"];
      const out: TmdbItem[] = [];
      const seen = new Set<number>();
      for (const q of queries) {
        const d = await tmdbFetch<{ results: TmdbItem[] }>("/search/multi", {
          query: q,
          include_adult: "false",
        });
        for (const it of d.results ?? []) {
          if (!it?.id || seen.has(it.id)) continue;
          if ((it.media_type as string) === "person") continue;
          seen.add(it.id);
          out.push({
            ...it,
            media_type: it.media_type === "tv" ? "tv" : "movie",
            title: (it as any).title || (it as any).name,
          });
        }
      }
      return out;
    },
    enabled: TMDB_ENABLED,
    staleTime: 30 * 60_000,
  });
}

export const TMDB_GENRES = {
  Action: 28, Adventure: 12, Animation: 16, Comedy: 35, Crime: 80,
  Documentary: 99, Drama: 18, Family: 10751, Fantasy: 14, History: 36,
  Horror: 27, Music: 10402, Mystery: 9648, Romance: 10749, "Sci-Fi": 878,
  Thriller: 53, War: 10752, Western: 37,
} as const;

export type TmdbDetail = TmdbItem & {
  runtime: number;
  genres: { id: number; name: string }[];
  tagline: string;
  original_language: string;
  original_title: string;
  production_countries: { name: string }[];
  spoken_languages?: { english_name: string; name: string }[];
  videos?: { results: { key: string; site: string; type: string; official: boolean }[] };
  credits?: {
    cast: { id: number; name: string; character: string; profile_path: string | null; order?: number }[];
    crew: { id: number; name: string; job: string; department: string; profile_path: string | null }[];
  };
};

export const useTmdbDetail = (
  id: string | number | undefined,
  mediaType: "movie" | "tv" = "movie",
) =>
  useQuery({
    queryKey: ["tmdb", "detail", mediaType, id],
    queryFn: async () => {
      try {
        return await tmdbFetch<TmdbDetail>(`/${mediaType}/${id}`, { append_to_response: "videos,credits" });
      } catch {
        // Wrong type (movie vs tv share different id spaces) — try the other
        const other = mediaType === "movie" ? "tv" : "movie";
        return await tmdbFetch<TmdbDetail>(`/${other}/${id}`, { append_to_response: "videos,credits" });
      }
    },
    enabled: TMDB_ENABLED && !!id,
    staleTime: 10 * 60_000,
  });

export const useTmdbSearch = (q: string) =>
  useQuery({
    queryKey: ["tmdb", "search", q],
    queryFn: async () => {
      const d = await tmdbFetch<{ results: TmdbItem[] }>("/search/multi", { query: q, include_adult: "false" });
      return (d.results ?? []).filter((r) => (r.media_type as string) !== "person");
    },
    enabled: TMDB_ENABLED && q.trim().length >= 2,
    staleTime: 60_000,
  });

export const useTmdbRecommendations = (id: string | number | undefined) =>
  useQuery({
    queryKey: ["tmdb", "rec", id],
    queryFn: async () => {
      const d = await tmdbFetch<{ results: TmdbItem[] }>(`/movie/${id}/recommendations`);
      return d.results ?? [];
    },
    enabled: TMDB_ENABLED && !!id,
    staleTime: 10 * 60_000,
  });

export function tmdbYouTubeKey(detail: TmdbDetail | undefined): string | null {
  const vids = detail?.videos?.results ?? [];
  const yt = vids.filter((v) => v.site === "YouTube");
  const trailer = yt.find((v) => v.type === "Trailer" && v.official) ?? yt.find((v) => v.type === "Trailer") ?? yt[0];
  return trailer?.key ?? null;
}

/** Extract common crew roles from TMDb credits. */
export function extractCrew(detail: TmdbDetail | undefined) {
  const crew = detail?.credits?.crew ?? [];
  const byJob = (job: string) => crew.filter((c) => c.job === job).map((c) => c.name);
  return {
    directors: byJob("Director"),
    writers: [...new Set([...byJob("Writer"), ...byJob("Screenplay"), ...byJob("Story")])],
    producers: byJob("Producer"),
  };
}

/** Browse modes with multi-page fetch (~20 items per TMDB page). */
export type TmdbBrowseMode = "tv" | "anime" | "trending" | "latest" | "genre-movie" | "genre-tv";

export async function tmdbBrowsePage(
  mode: TmdbBrowseMode,
  page: number,
  genreId?: number,
): Promise<{ results: TmdbItem[]; page: number; total_pages: number }> {
  if (!TMDB_ENABLED) return { results: [], page: 1, total_pages: 0 };
  const year = new Date().getFullYear(); // 2026 when current

  if (mode === "tv") {
    return tmdbFetch("/discover/tv", {
      sort_by: "popularity.desc",
      page,
      "vote_count.gte": 20,
    }).then((d: any) => ({
      results: (d.results || []).map((r: any) => ({ ...r, media_type: "tv" as const, title: r.name || r.title })),
      page: d.page,
      total_pages: d.total_pages,
    }));
  }
  if (mode === "anime") {
    // Recent popular Japanese anime (filter out classic kids reboots like old Pokémon)
    const isMovie = page % 2 === 0;
    const apiPage = Math.ceil(page / 2);
    const skip = /pokemon|pokémon|digimon|yugi-?oh|beyblade|doraemon|crayon shin/i;
    const filterResults = (results: any[], media_type: string) =>
      (results || [])
        .map((r: any) => ({
          ...r,
          media_type,
          title: r.name || r.title,
        }))
        .filter((r: any) => {
          const title = String(r.title || r.name || "");
          if (skip.test(title)) return false;
          const date = r.first_air_date || r.release_date || "";
          if (date && date < "2015-01-01") return false;
          return true;
        });
    if (isMovie) {
      return tmdbFetch("/discover/movie", {
        with_genres: 16,
        with_original_language: "ja",
        sort_by: "popularity.desc",
        "primary_release_date.gte": "2015-01-01",
        "vote_count.gte": 20,
        page: apiPage,
      }).then((d: any) => ({
        results: filterResults(d.results, "movie"),
        page,
        total_pages: Math.max(d.total_pages * 2, 500),
      }));
    }
    return tmdbFetch("/discover/tv", {
      with_genres: 16,
      with_original_language: "ja",
      sort_by: "popularity.desc",
      "first_air_date.gte": "2015-01-01",
      "vote_count.gte": 30,
      page: apiPage,
    }).then((d: any) => ({
      results: filterResults(d.results, "tv"),
      page,
      total_pages: Math.max(d.total_pages * 2, 500),
    }));
  }
  if (mode === "trending") {
    // 2026 (current year) releases + trending week mixed by page
    if (page === 1) {
      return tmdbFetch("/trending/movie/week", { page: 1 }).then((d: any) => ({
        results: (d.results || []).map((r: any) => ({ ...r, media_type: "movie" as const })),
        page: 1,
        total_pages: 500,
      }));
    }
    return tmdbFetch("/discover/movie", {
      primary_release_year: year,
      sort_by: "popularity.desc",
      page: page - 1,
      "vote_count.gte": 5,
    }).then((d: any) => ({
      results: (d.results || []).map((r: any) => ({ ...r, media_type: "movie" as const })),
      page,
      total_pages: Math.min(d.total_pages + 1, 500),
    }));
  }
  if (mode === "latest") {
    return tmdbFetch("/discover/movie", {
      sort_by: "primary_release_date.desc",
      "primary_release_date.lte": new Date().toISOString().slice(0, 10),
      "vote_count.gte": 5,
      page,
    }).then((d: any) => ({
      results: (d.results || []).map((r: any) => ({ ...r, media_type: "movie" as const })),
      page: d.page,
      total_pages: d.total_pages,
    }));
  }
  if (mode === "genre-movie" && genreId) {
    return tmdbFetch("/discover/movie", {
      with_genres: genreId,
      sort_by: "popularity.desc",
      page,
    }).then((d: any) => ({
      results: (d.results || []).map((r: any) => ({ ...r, media_type: "movie" as const })),
      page: d.page,
      total_pages: d.total_pages,
    }));
  }
  if (mode === "genre-tv" && genreId) {
    return tmdbFetch("/discover/tv", {
      with_genres: genreId,
      sort_by: "popularity.desc",
      page,
    }).then((d: any) => ({
      results: (d.results || []).map((r: any) => ({ ...r, media_type: "tv" as const, title: r.name || r.title })),
      page: d.page,
      total_pages: d.total_pages,
    }));
  }
  return { results: [], page: 1, total_pages: 0 };
}

/** Load several TMDB pages per "Show more" (~60–80 cards). */
export function useTmdbBrowse(mode: TmdbBrowseMode, genreId?: number, pagesPerLoad = 4) {
  return useInfiniteQuery({
    queryKey: ["tmdb-browse", mode, genreId, pagesPerLoad],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      const start = pageParam as number;
      const all: TmdbItem[] = [];
      let lastPage = start;
      let totalPages = 1;
      for (let i = 0; i < pagesPerLoad; i++) {
        const p = start + i;
        const batch = await tmdbBrowsePage(mode, p, genreId);
        totalPages = batch.total_pages;
        lastPage = batch.page;
        for (const r of batch.results) {
          if (r?.id) all.push(r);
        }
        if (p >= batch.total_pages) break;
      }
      return { results: all, nextStart: lastPage + 1, total_pages: totalPages, start };
    },
    getNextPageParam: (last) =>
      last.nextStart <= Math.min(last.total_pages, 500) ? last.nextStart : undefined,
    enabled: TMDB_ENABLED && (mode !== "genre-movie" && mode !== "genre-tv" ? true : !!genreId),
    staleTime: 10 * 60_000,
  });
}

export const TMDB_GENRE_LIST: { id: number; name: string; kind: "movie" | "tv" | "both" }[] = [
  { id: 28, name: "Action", kind: "movie" },
  { id: 12, name: "Adventure", kind: "movie" },
  { id: 16, name: "Animation", kind: "both" },
  { id: 35, name: "Comedy", kind: "both" },
  { id: 80, name: "Crime", kind: "both" },
  { id: 99, name: "Documentary", kind: "both" },
  { id: 18, name: "Drama", kind: "both" },
  { id: 10751, name: "Family", kind: "both" },
  { id: 14, name: "Fantasy", kind: "movie" },
  { id: 36, name: "History", kind: "movie" },
  { id: 27, name: "Horror", kind: "movie" },
  { id: 10402, name: "Music", kind: "movie" },
  { id: 9648, name: "Mystery", kind: "both" },
  { id: 10749, name: "Romance", kind: "movie" },
  { id: 878, name: "Sci-Fi", kind: "movie" },
  { id: 53, name: "Thriller", kind: "movie" },
  { id: 10752, name: "War", kind: "movie" },
  { id: 37, name: "Western", kind: "movie" },
  { id: 10759, name: "Action & Adventure", kind: "tv" },
  { id: 10765, name: "Sci-Fi & Fantasy", kind: "tv" },
  { id: 10766, name: "Soap", kind: "tv" },
  { id: 10767, name: "Talk", kind: "tv" },
  { id: 10768, name: "War & Politics", kind: "tv" },
];



/** Public TMDB CDN poster paths — work without API key as image URLs. */
export const GENRE_POSTER_FALLBACKS: Record<string, string> = {
  anime: "https://image.tmdb.org/t/p/w500/q719jXXEzOoYaps6babgKnONONX.jpg", // Your Name
  "both-16": "https://image.tmdb.org/t/p/w500/qJ2tW6WMUDux911r6m7haRef0WH.jpg", // The Dark Knight is action - use Coco-like
  "movie-28": "https://image.tmdb.org/t/p/w500/qJ2tW6WMUDux911r6m7haRef0WH.jpg", // Dark Knight action
  "movie-12": "https://image.tmdb.org/t/p/w500/9BUvBV7WztGsRjiMYSWbyFo5MsT.jpg", // Interstellar-ish adventure
  "both-35": "https://image.tmdb.org/t/p/w500/ulzhLuWrPK07P1Y1DaUp3B2xFhw.jpg", // comedy
  "both-80": "https://image.tmdb.org/t/p/w500/9gk7adHYeDvHkCSEqAvQNLV5Uge.jpg", // Inception crime-ish
  "both-99": "https://image.tmdb.org/t/p/w500/dZbj9OrAm6tg0RoSm4Tz67A1mYi.jpg",
  "both-18": "https://image.tmdb.org/t/p/w500/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg", // Oppenheimer drama
  "both-10751": "https://image.tmdb.org/t/p/w500/gKkl37BQuKTanygYQG1aiYvkI2T.jpg", // family
  "movie-14": "https://image.tmdb.org/t/p/w500/t6HIqrRAclMCA60NsSmeqd9BhP4.jpg", // Avatar fantasy
  "movie-36": "https://image.tmdb.org/t/p/w500/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg",
  "movie-27": "https://image.tmdb.org/t/p/w500/1mjQOWRTS77Efd8eqHvI8K7UbO1.jpg",
  "movie-10402": "https://image.tmdb.org/t/p/w500/5xKGk6q5tybmtl9jl7t4U3abTMq.jpg",
  "both-9648": "https://image.tmdb.org/t/p/w500/9gk7adHYeDvHkCSEqAvQNLV5Uge.jpg",
  "movie-10749": "https://image.tmdb.org/t/p/w500/5aGhaIHYuQbqlHWvWYpvj46jWw8.jpg", // romance
  "movie-878": "https://image.tmdb.org/t/p/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg", // Interstellar
  "movie-53": "https://image.tmdb.org/t/p/w500/d5NXSklXo0qyIYkgV94aKQenQ9i.jpg",
  "movie-10752": "https://image.tmdb.org/t/p/w500/qJ2tW6WMUDux911r6m7haRef0WH.jpg",
  "movie-37": "https://image.tmdb.org/t/p/w500/eCiD7ssgC5e4CQ5eUdT8s6YlODS.jpg",
  "tv-10759": "https://image.tmdb.org/t/p/w500/ggFHVNu6YYI5L9pCfOacjizRGt.jpg",
  "tv-10765": "https://image.tmdb.org/t/p/w500/u3bZgnGQ9T01sWNhyveQz0wH0Hl.jpg",
  "tv-10766": "https://image.tmdb.org/t/p/w500/49WJfeN0moxb9IPfGn8AIqMBnvB.jpg",
  "tv-10767": "https://image.tmdb.org/t/p/w500/49WJfeN0moxb9IPfGn8AIqMBnvB.jpg",
  "tv-10768": "https://image.tmdb.org/t/p/w500/ggFHVNu6YYI5L9pCfOacjizRGt.jpg",
  "movie-16": "https://image.tmdb.org/t/p/w500/q719jXXEzOoYaps6babgKnONONX.jpg",
  "both-16": "https://image.tmdb.org/t/p/w500/vxJ08SvwomfKbpmeHGiN58gs0MU.jpg", // animation (Up / cartoon style)
};


/** One popular poster per genre for the Genres grid (cached). */
export async function fetchGenreCovers(): Promise<Record<string, string>> {
  const out: Record<string, string> = { ...GENRE_POSTER_FALLBACKS };
  if (!TMDB_ENABLED) return out;
  const jobs = TMDB_GENRE_LIST.map(async (g) => {
    const key = `${g.kind}-${g.id}`;
    try {
      const path = g.kind === "tv" ? "/discover/tv" : "/discover/movie";
      const d = await tmdbFetch<{ results: TmdbItem[] }>(path, {
        with_genres: g.id,
        sort_by: "popularity.desc",
        page: 1,
      });
      const hit = (d.results || []).find((r) => r.poster_path) || d.results?.[0];
      if (hit?.poster_path) out[key] = tmdbPoster(hit.poster_path, "w500");
      else if (hit?.backdrop_path) out[key] = tmdbBackdrop(hit.backdrop_path, "w780");
    } catch {
      /* ignore single genre failure */
    }
  });
  // Anime (Japanese) cover — not a TMDB genre id
  jobs.push(
    (async () => {
      try {
        const d = await tmdbFetch<{ results: TmdbItem[] }>("/discover/tv", {
          with_genres: 16,
          with_original_language: "ja",
          sort_by: "popularity.desc",
          page: 1,
        });
        const hit = (d.results || []).find((r) => r.poster_path);
        if (hit?.poster_path) out["anime"] = tmdbPoster(hit.poster_path, "w500");
      } catch {
        /* ignore */
      }
    })(),
  );
  await Promise.all(jobs);
  return out;
}

export function useGenreCovers() {
  return useQuery({
    queryKey: ["tmdb", "genre-covers", "v2"],
    queryFn: fetchGenreCovers,
    staleTime: 24 * 60 * 60_000,
    gcTime: 7 * 24 * 60 * 60_000,
    placeholderData: GENRE_POSTER_FALLBACKS,
  });
}
