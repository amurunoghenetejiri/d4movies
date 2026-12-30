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
  let sources: AdminSource[] = [];
  try {
    sources = await loadSharedFamilySources();
  } catch {
    sources = read().filter((s) => s.enabled);
  }
  if (!sources.length) sources = read().filter((s) => s.enabled);
  if (!sources.length) return { hits: [], errors: [{ source: "—", error: "Add at least one family source in Admin → Sources" }] };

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


/** Try load sources from Supabase so all visitors can use family sites (admin still edits locally). */
export async function loadSharedFamilySources(): Promise<AdminSource[]> {
  const local = typeof window !== "undefined" ? read() : [];
  try {
    const { supabase } = await import("@/integrations/supabase/client");
    const { data, error } = await supabase
      .from("family_sources")
      .select("id, name, base_url, search_path, enabled, created_at")
      .eq("enabled", true)
      .order("created_at", { ascending: false })
      .limit(40);
    if (error || !data?.length) return local.filter((s) => s.enabled);
    const remote: AdminSource[] = data.map((r: any) => ({
      id: String(r.id),
      name: r.name || "Family site",
      baseUrl: String(r.base_url || "").replace(/\/+$/, ""),
      searchPath: r.search_path || undefined,
      enabled: r.enabled !== false,
      createdAt: r.created_at || new Date().toISOString(),
    }));
    // Prefer union: remote first, then local-only
    const seen = new Set(remote.map((s) => s.baseUrl));
    for (const s of local.filter((x) => x.enabled)) {
      if (!seen.has(s.baseUrl)) remote.push(s);
    }
    return remote;
  } catch {
    return local.filter((s) => s.enabled);
  }
}

/** Admin: push current local sources to Supabase (best-effort). */
export async function syncFamilySourcesToCloud(): Promise<{ ok: boolean; message: string }> {
  const items = read();
  try {
    const { supabase } = await import("@/integrations/supabase/client");
    // Replace strategy: upsert by base_url
    for (const s of items) {
      await supabase.from("family_sources").upsert(
        {
          id: s.id,
          name: s.name,
          base_url: s.baseUrl,
          search_path: s.searchPath || null,
          enabled: s.enabled,
          created_at: s.createdAt,
        },
        { onConflict: "id" },
      );
    }
    return { ok: true, message: "Family sources synced" };
  } catch (e: any) {
    return {
      ok: false,
      message: e?.message || "Could not sync — run the family_sources SQL in Supabase",
    };
  }
}

/**
 * Search all family sources for a title and return the best media URL for download/play.
 * Used when a movie has no uploaded file yet.
 */
export async function findFamilyMediaForTitle(
  title: string,
): Promise<{ mediaUrl: string; title: string; poster?: string; sourceName: string } | null> {
  const q = title.trim();
  if (!q) return null;

  // Temporarily search using shared + local sources
  const shared = await loadSharedFamilySources();
  if (!shared.length) {
    // still try searchAdminSourcesFirst with local only
    const { hits } = await searchAdminSourcesFirst(q);
    const best = hits.find((h) => h.mediaUrl) || hits.find((h) => h.movieSlug);
    if (!best?.mediaUrl) return null;
    return {
      mediaUrl: best.mediaUrl,
      title: best.title || q,
      poster: best.poster,
      sourceName: best.sourceName,
    };
  }

  // Use searchAdminSourcesFirst but inject sources into storage briefly is messy —
  // call search with each shared source via same logic as searchAdminSourcesFirst
  const { hits, errors } = await searchAdminSourcesFirst(q);
  void errors;
  // Prefer exact/close title match with mediaUrl
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const nq = norm(q);
  const scored = hits
    .filter((h) => h.mediaUrl)
    .map((h) => {
      const nt = norm(h.title);
      let score = 0;
      if (nt === nq) score = 100;
      else if (nt.includes(nq) || nq.includes(nt)) score = 70;
      else {
        const qw = nq.split(" ").filter(Boolean);
        score = qw.filter((w) => nt.includes(w)).length * 10;
      }
      return { h, score };
    })
    .sort((a, b) => b.score - a.score);

  const best = scored[0]?.h || hits.find((h) => h.mediaUrl);
  if (!best?.mediaUrl) return null;
  return {
    mediaUrl: best.mediaUrl,
    title: best.title || q,
    poster: best.poster,
    sourceName: best.sourceName,
  };
}
