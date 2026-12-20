import type { Movie } from "./movies";
import { normalizeTitle, titlesMatch, tmdbPosterUrl, titlePlaceholder, resolvePoster } from "./poster-resolver";

export type CatalogSlug = "nollywood" | "k-drama" | "c-drama" | "anime";

export type CatalogItem = {
  key: string;
  title: string;
  year: number | null;
  rating: number;
  poster: string;
  overview?: string;
  type: "Movie" | "Series" | "Anime";
  playable: boolean;
  /** Local slug if playable */
  localId?: string;
  /** External ids */
  tmdbId?: number | null;
  anilistId?: number | null;
  mediaType?: "movie" | "tv" | "anime";
};

export const CATALOG_META: Record<
  CatalogSlug,
  { title: string; subtitle: string; localCategories: string[]; keywords: RegExp }
> = {
  nollywood: {
    title: "Latest Nollywood Movies",
    subtitle: "Nigerian cinema",
    localCategories: ["Nollywood"],
    keywords: /nollywood|nigeria|yoruba|igbo/i,
  },
  "k-drama": {
    title: "Latest K-Drama",
    subtitle: "Korean series & films",
    localCategories: ["Korean Drama"],
    keywords: /k-?drama|korean|korea/i,
  },
  "c-drama": {
    title: "Latest C-Drama",
    subtitle: "Chinese series & films",
    localCategories: ["Chinese Drama"],
    keywords: /c-?drama|chinese|china|mandarin/i,
  },
  anime: {
    title: "Latest Anime",
    subtitle: "Japanese anime series & films",
    localCategories: ["Anime"],
    // Do NOT match generic "Animation" (Hollywood cartoons)
    keywords: /\banime\b|manga|japanese/i,
  },
};

export function isCatalogSlug(s: string): s is CatalogSlug {
  return s === "nollywood" || s === "k-drama" || s === "c-drama" || s === "anime";
}

export function matchLocalMovies(movies: Movie[], slug: CatalogSlug): Movie[] {
  const meta = CATALOG_META[slug];
  return movies.filter((m) => {
    // Strict anime: only Japanese anime — never Hollywood Animation (e.g. Wildwood)
    if (slug === "anime") {
      if (m.category === "Anime") return true;
      const text = `${m.language || ""} ${m.country || ""} ${m.genres.join(" ")} ${m.title}`;
      return /\banime\b/i.test(text) || /\bjapan(ese)?\b/i.test(m.country || "") || /\bjapanese\b/i.test(m.language || "");
    }
    if (meta.localCategories.includes(m.category)) return true;
    if (meta.keywords.test(m.category)) return true;
    if (m.genres.some((g) => meta.keywords.test(g))) return true;
    if (meta.keywords.test(m.country || "")) return true;
    return false;
  });
}

export function localToCatalogItem(m: Movie): CatalogItem {
  const type: CatalogItem["type"] =
    m.category === "Anime"
      ? "Anime"
      : /drama|series|tv/i.test(m.category)
        ? "Series"
        : "Movie";
  return {
    key: `local:${m.id}`,
    title: m.title,
    year: m.year || null,
    rating: m.rating || 0,
    poster: m.poster || titlePlaceholder(m.title, m.year),
    overview: m.description,
    type,
    playable: true,
    localId: m.id,
    tmdbId: m.tmdbId ?? null,
    mediaType: type === "Series" ? "tv" : type === "Anime" ? "anime" : "movie",
  };
}

export function mergeCatalog(
  local: Movie[],
  remote: CatalogItem[],
  limit = 24,
): CatalogItem[] {
  const out: CatalogItem[] = [];
  const seen = new Set<string>();

  const push = (item: CatalogItem) => {
    const n = `${normalizeTitle(item.title)}|${item.year || ""}`;
    if (seen.has(n)) return;
    // also block by local id / tmdb
    if (item.localId && seen.has(`id:${item.localId}`)) return;
    if (item.tmdbId && seen.has(`tmdb:${item.tmdbId}`)) return;
    if (item.anilistId && seen.has(`al:${item.anilistId}`)) return;
    seen.add(n);
    if (item.localId) seen.add(`id:${item.localId}`);
    if (item.tmdbId) seen.add(`tmdb:${item.tmdbId}`);
    if (item.anilistId) seen.add(`al:${item.anilistId}`);
    out.push(item);
  };

  for (const m of local) push(localToCatalogItem(m));

  for (const r of remote) {
    // skip if matches a local already added
    const dup = local.some((m) => titlesMatch(m.title, r.title, m.year, r.year));
    if (dup) continue;
    push(r);
    if (out.length >= limit) break;
  }

  return out.slice(0, limit);
}

export function mapTmdbToCatalog(
  rows: Array<Record<string, unknown>>,
  kind: "movie" | "tv",
): CatalogItem[] {
  const items: CatalogItem[] = [];
  for (const r of rows) {
    const title = String(r.title ?? r.name ?? "").trim();
    if (!title) continue;
    const date = String(r.release_date ?? r.first_air_date ?? "");
    const year = date ? Number(date.slice(0, 4)) || null : null;
    const posterPath = (r.poster_path as string | null) ?? null;
    const poster =
      tmdbPosterUrl(posterPath, "w342") ||
      titlePlaceholder(title, year);
    // Prefer items with posters
    items.push({
      key: `tmdb:${kind}:${r.id}`,
      title,
      year,
      rating: Number(r.vote_average || 0),
      poster,
      overview: String(r.overview || ""),
      type: kind === "tv" ? "Series" : "Movie",
      playable: false,
      tmdbId: Number(r.id),
      mediaType: kind,
    });
  }
  // Prefer posters when enough exist
  const withPoster = items.filter((i) => i.poster && !i.poster.startsWith("data:"));
  return (withPoster.length >= 12 ? withPoster : items).slice(0, 40);
}

export function mapAnilistToCatalog(
  media: Array<Record<string, unknown>>,
): CatalogItem[] {
  return media
    .map((m) => {
      const titleObj = (m.title as { romaji?: string; english?: string }) || {};
      const title = (titleObj.english || titleObj.romaji || "Anime").trim();
      const cover = m.coverImage as { extraLarge?: string; large?: string } | undefined;
      const poster =
        cover?.extraLarge ||
        cover?.large ||
        titlePlaceholder(title, (m.seasonYear as number) || null);
      const score = m.averageScore ? Number(m.averageScore) / 10 : 0;
      return {
        key: `anilist:${m.id}`,
        title,
        year: (m.seasonYear as number) || null,
        rating: score,
        poster,
        overview: String(m.description || "").replace(/<[^>]+>/g, "").slice(0, 400),
        type: "Anime" as const,
        playable: false,
        anilistId: Number(m.id),
        mediaType: "anime" as const,
      };
    })
    .filter((i) => i.title);
}
