import { useQuery } from "@tanstack/react-query";
import { PLACEHOLDER_POSTER, PLACEHOLDER_BACKDROP } from "./placeholders";

/** OMDb fallback when TMDB has no hit (Nollywood, some anime, regional titles). */
export const OMDB_KEY =
  (import.meta.env.VITE_OMDB_API_KEY as string | undefined)?.trim() ||
  (typeof process !== "undefined" ? (process.env?.OMDB_API_KEY as string | undefined)?.trim() : "") ||
  "e931dd6b";

export const OMDB_ENABLED = Boolean(OMDB_KEY);

export type OmdbSearchItem = {
  Title: string;
  Year: string;
  imdbID: string;
  Type: string;
  Poster: string;
};

export type OmdbDetail = {
  Title: string;
  Year: string;
  Rated: string;
  Released: string;
  Runtime: string;
  Genre: string;
  Director: string;
  Writer: string;
  Actors: string;
  Plot: string;
  Language: string;
  Country: string;
  Awards: string;
  Poster: string;
  Ratings?: { Source: string; Value: string }[];
  imdbRating: string;
  imdbID: string;
  Type: string;
  Response: string;
  Error?: string;
};

export function omdbPoster(url: string | null | undefined) {
  if (!url || url === "N/A") return PLACEHOLDER_POSTER;
  return url;
}

async function omdbFetch(params: Record<string, string>): Promise<Record<string, unknown>> {
  const url = new URL("https://www.omdbapi.com/");
  url.searchParams.set("apikey", OMDB_KEY);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const r = await fetch(url.toString());
  if (!r.ok) throw new Error(`OMDb ${r.status}`);
  return r.json() as Promise<Record<string, unknown>>;
}

export async function omdbSearch(query: string, type?: "movie" | "series" | "episode") {
  if (!OMDB_ENABLED || !query.trim()) return [] as OmdbSearchItem[];
  const params: Record<string, string> = { s: query.trim() };
  if (type) params.type = type;
  const d = await omdbFetch(params);
  if (d.Response === "False") return [];
  return (d.Search as OmdbSearchItem[]) ?? [];
}

export async function omdbById(imdbId: string) {
  if (!OMDB_ENABLED || !imdbId) return null;
  const d = (await omdbFetch({ i: imdbId, plot: "full" })) as unknown as OmdbDetail;
  if (d.Response === "False") return null;
  return d;
}

export async function omdbByTitle(title: string, year?: string) {
  if (!OMDB_ENABLED || !title.trim()) return null;
  const params: Record<string, string> = { t: title.trim(), plot: "full" };
  if (year) params.y = year;
  const d = (await omdbFetch(params)) as unknown as OmdbDetail;
  if (d.Response === "False") return null;
  return d;
}

/** Curated search seeds for regional catalogs that TMDB under-represents. */
const NOLLYWOOD_QUERIES = [
  "Nollywood",
  "Living in Bondage",
  "The Wedding Party",
  "Chief Daddy",
  "Omo Ghetto",
  "Sugar Rush",
  "King of Boys",
  "Citation",
  "Anikulapo",
  "Battle on Buka Street",
  "A Tribe Called Judah",
  "The Black Book",
  "Funke Akindele",
  "Genevieve Nnaji",
  "Ramsey Nouah",
];

const ANIME_QUERIES = [
  "Anime",
  "Naruto",
  "One Piece",
  "Attack on Titan",
  "Demon Slayer",
  "Jujutsu Kaisen",
  "My Hero Academia",
  "Death Note",
  "Spirited Away",
  "Your Name",
  "Cowboy Bebop",
  "Dragon Ball",
];

async function multiSearch(queries: string[], type?: "movie" | "series") {
  const seen = new Set<string>();
  const out: OmdbSearchItem[] = [];
  for (const q of queries) {
    try {
      const batch = await omdbSearch(q, type);
      for (const item of batch) {
        if (seen.has(item.imdbID)) continue;
        seen.add(item.imdbID);
        out.push(item);
      }
    } catch {
      /* ignore single query failure */
    }
    if (out.length >= 48) break;
  }
  return out;
}

export function useOmdbNollywood() {
  return useQuery({
    queryKey: ["omdb", "nollywood"],
    queryFn: () => multiSearch(NOLLYWOOD_QUERIES, "movie"),
    enabled: OMDB_ENABLED,
    staleTime: 30 * 60_000,
  });
}

export function useOmdbAnime() {
  return useQuery({
    queryKey: ["omdb", "anime"],
    queryFn: () => multiSearch(ANIME_QUERIES),
    enabled: OMDB_ENABLED,
    staleTime: 30 * 60_000,
  });
}

export function useOmdbSearch(query: string) {
  const q = query.trim();
  return useQuery({
    queryKey: ["omdb", "search", q],
    queryFn: () => omdbSearch(q),
    enabled: OMDB_ENABLED && q.length >= 2,
    staleTime: 5 * 60_000,
  });
}

export function useOmdbDetail(imdbId: string | undefined) {
  return useQuery({
    queryKey: ["omdb", "detail", imdbId],
    queryFn: () => omdbById(imdbId!),
    enabled: OMDB_ENABLED && Boolean(imdbId),
    staleTime: 30 * 60_000,
  });
}

export function mapOmdbToCard(item: OmdbSearchItem) {
  return {
    id: item.imdbID,
    title: item.Title,
    year: item.Year,
    poster: omdbPoster(item.Poster),
    type: item.Type,
  };
}

export { PLACEHOLDER_BACKDROP };
