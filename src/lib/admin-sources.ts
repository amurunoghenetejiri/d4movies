/** Admin family/site sources — search local D4MOVIES catalog + external family sites. */

export type AdminSource = {
  id: string;
  name: string;
  baseUrl: string;
  searchPath?: string;
  enabled: boolean;
  createdAt: string;
};

export type SourceHit = {
  title: string;
  url: string;
  mediaUrl?: string;
  poster?: string;
  year?: string;
  sourceId: string;
  sourceName: string;
  overview?: string;
  from?: string;
  /** Local movie slug for in-app navigation */
  movieSlug?: string;
  movieId?: string;
};

const KEY = "d4movies_admin_sources_v1";

function read(): AdminSource[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]") as AdminSource[];
  } catch {
    return [];
  }
}

function write(items: AdminSource[]) {
  localStorage.setItem(KEY, JSON.stringify(items.slice(0, 40)));
}

export function listAdminSources(): AdminSource[] {
  if (typeof window === "undefined") return [];
  return read();
}

export function addAdminSource(input: { name: string; baseUrl: string; searchPath?: string }): AdminSource {
  let base = input.baseUrl.trim();
  if (!/^https?:\/\//i.test(base)) base = `https://${base}`;
  base = base.replace(/\/+$/, "");
  const item: AdminSource = {
    id: `src_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: input.name.trim() || new URL(base).hostname,
    baseUrl: base,
    searchPath: input.searchPath?.trim() || undefined,
    enabled: true,
    createdAt: new Date().toISOString(),
  };
  write([item, ...read().filter((s) => s.baseUrl !== item.baseUrl)]);
  return item;
}

export function removeAdminSource(id: string) {
  write(read().filter((s) => s.id !== id));
}

export function toggleAdminSource(id: string, enabled: boolean) {
  write(read().map((s) => (s.id === id ? { ...s, enabled } : s)));
}

function isLocalD4MoviesHost(baseUrl: string): boolean {
  try {
    const h = new URL(baseUrl).hostname.toLowerCase();
    if (typeof window !== "undefined" && h === window.location.hostname) return true;
    return (
      h.includes("d4movies") ||
      h.includes("localhost") ||
      h === "127.0.0.1"
    );
  } catch {
    return false;
  }
}

/** Search movies already on this D4MOVIES app (Supabase + movie_sources). */
async function searchLocalCatalog(q: string, src: AdminSource): Promise<SourceHit[]> {
  const { supabase } = await import("@/integrations/supabase/client");
  const term = q.trim();
  if (!term) return [];

  const { data: movies, error } = await supabase
    .from("movies")
    .select("id, slug, title, poster, release_year, description, movie_url")
    .or(`title.ilike.%${term}%,description.ilike.%${term}%`)
    .limit(30);

  if (error) throw new Error(error.message);
  if (!movies?.length) return [];

  const ids = movies.map((m) => m.id);
  const { data: sources } = await supabase
    .from("movie_sources")
    .select("movie_id, url, quality, label")
    .in("movie_id", ids);

  const byMovie = new Map<string, { url: string; quality?: string }[]>();
  for (const s of sources || []) {
    const list = byMovie.get(s.movie_id) || [];
    list.push({ url: s.url, quality: s.quality });
    byMovie.set(s.movie_id, list);
  }

  return movies.map((m) => {
    const srcs = byMovie.get(m.id) || [];
    const mediaUrl = srcs[0]?.url || m.movie_url || undefined;
    return {
      title: m.title,
      url: mediaUrl || `${typeof window !== "undefined" ? window.location.origin : ""}/movie/${m.slug}`,
      mediaUrl: mediaUrl || undefined,
      poster: m.poster || undefined,
      year: m.release_year ? String(m.release_year) : undefined,
      overview: (m.description || "").slice(0, 180),
      sourceId: src.id,
      sourceName: src.name,
      from: mediaUrl ? "media" : "source",
      movieSlug: m.slug,
      movieId: m.id,
    } as SourceHit;
  });
}

/** Search all enabled sources in parallel and merge hits (media first). */
export async function searchAdminSourcesFirst(query: string): Promise<{
  hits: SourceHit[];
  winner?: AdminSource;
  errors: { source: string; error: string }[];
}> {
  const q = query.trim();
  if (!q) return { hits: [], errors: [] };
  const sources = read().filter((s) => s.enabled);
  if (!sources.length) return { hits: [], errors: [{ source: "—", error: "Add at least one source first" }] };

  const errors: { source: string; error: string }[] = [];
  const settled = await Promise.all(
    sources.map(async (src) => {
      try {
        // Own D4MOVIES site → search catalog DB (real playable URLs)
        if (isLocalD4MoviesHost(src.baseUrl)) {
          const hits = await searchLocalCatalog(q, src);
          if (!hits.length) {
            errors.push({ source: src.name, error: "No matching titles in D4MOVIES library" });
          }
          return { src, hits };
        }

        const params = new URLSearchParams({ q, base: src.baseUrl, name: src.name, id: src.id });
        if (src.searchPath) params.set("path", src.searchPath);
        const res = await fetch(`/api/source-search?${params}`);
        const data = (await res.json()) as {
          hits?: Omit<SourceHit, "sourceId" | "sourceName">[];
          errors?: string[];
        };
        const hits = (data.hits || []).map((h) => ({
          ...h,
          sourceId: src.id,
          sourceName: src.name,
        }));
        if (!hits.length) {
          errors.push({
            source: src.name,
            error: (data.errors || []).slice(0, 2).join("; ") || "No videos found",
          });
        }
        return { src, hits };
      } catch (e: any) {
        errors.push({ source: src.name, error: e?.message || "Failed" });
        return { src, hits: [] as SourceHit[] };
      }
    }),
  );

  const merged: SourceHit[] = [];
  const seen = new Set<string>();
  for (const { hits } of settled) {
    for (const h of hits) {
      const key = (h.mediaUrl || h.url) + "|" + h.title;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(h);
    }
  }
  merged.sort((a, b) => (a.mediaUrl || a.movieSlug ? 0 : 1) - (b.mediaUrl || b.movieSlug ? 0 : 1));
  const winner =
    settled.find((s) => s.hits.some((h) => h.mediaUrl || h.movieSlug))?.src ||
    settled.find((s) => s.hits.length)?.src;

  return { hits: merged, winner, errors };
}
