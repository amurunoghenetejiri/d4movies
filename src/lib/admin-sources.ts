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
export type FamilyMediaHit = {
  mediaUrl: string;
  title: string;
  poster?: string;
  sourceName: string;
  pageUrl?: string;
};

/**
 * Search family sources for a title. Digs into result pages when .mp4 is not exposed
 * on the listing (via /api/family-media?resolve=).
 * onStatus: optional UI callback e.g. "Loading from Brother's site…"
 */
export async function findFamilyMediaForTitle(
  title: string,
  onStatus?: (msg: string) => void,
): Promise<FamilyMediaHit | null> {
  const q = title.trim();
  if (!q) return null;

  onStatus?.("Searching family sources…");
  const { hits, errors, winner } = await searchAdminSourcesFirst(q);
  void errors;

  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const nq = norm(q);
  const scoreHit = (title: string) => {
    const nt = norm(title);
    if (nt === nq) return 100;
    if (nt.includes(nq) || nq.includes(nt)) return 70;
    const qw = nq.split(" ").filter(Boolean);
    return qw.filter((w) => nt.includes(w)).length * 10;
  };

  const ranked = [...hits].sort((a, b) => {
    const am = a.mediaUrl ? 0 : 1;
    const bm = b.mediaUrl ? 0 : 1;
    if (am !== bm) return am - bm;
    return scoreHit(b.title) - scoreHit(a.title);
  });

  for (const h of ranked) {
    const srcName = h.sourceName || winner?.name || "family source";
    if (h.mediaUrl) {
      onStatus?.(`Loading from ${srcName}…`);
      return {
        mediaUrl: h.mediaUrl,
        title: h.title || q,
        poster: h.poster,
        sourceName: srcName,
        pageUrl: h.url,
      };
    }
    // Page hit only — dig for embedded / JS / nested video URL
    if (h.url) {
      onStatus?.(`Loading from ${srcName}…`);
      try {
        const res = await fetch(`/api/family-media?resolve=${encodeURIComponent(h.url)}`);
        const data = (await res.json()) as { mediaUrl?: string; error?: string };
        if (data.mediaUrl) {
          return {
            mediaUrl: data.mediaUrl,
            title: h.title || q,
            poster: h.poster,
            sourceName: srcName,
            pageUrl: h.url,
          };
        }
      } catch {
        /* try next hit */
      }
    }
  }

  onStatus?.("");
  return null;
}

export type FamilyAnalyseEvent =
  | { type: "start"; sources: AdminSource[] }
  | { type: "analysing"; source: AdminSource; index: number; total: number }
  | { type: "hit"; source: AdminSource; hit: SourceHit; mediaUrl: string }
  | { type: "source_empty"; source: AdminSource }
  | { type: "done"; found: boolean };

/**
 * MovieBox-style sequential analyse: try each family source in order.
 * First source that yields a real media URL wins.
 * onEvent drives the "Analysing from https://…" UI.
 */
export async function analyseFamilySourcesForTitle(
  title: string,
  onEvent?: (e: FamilyAnalyseEvent) => void,
): Promise<FamilyMediaHit | null> {
  const q = title.trim();
  if (!q) return null;

  let sources = await loadSharedFamilySources();
  if (!sources.length) sources = read().filter((s) => s.enabled);
  if (!sources.length) {
    onEvent?.({ type: "done", found: false });
    return null;
  }

  onEvent?.({ type: "start", sources });

  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const nq = norm(q);

  for (let i = 0; i < sources.length; i++) {
    const src = sources[i];
    onEvent?.({ type: "analysing", source: src, index: i, total: sources.length });

    try {
      const hits = await searchOneFamilySource(src, q);
      const ranked = hits
        .map((h) => {
          const nt = norm(h.title);
          let score = h.mediaUrl ? 50 : 0;
          if (nt === nq) score += 100;
          else if (nt.includes(nq) || nq.includes(nt)) score += 40;
          else score += nq.split(" ").filter((w) => w && nt.includes(w)).length * 8;
          return { h, score };
        })
        .sort((a, b) => b.score - a.score);

      for (const { h } of ranked) {
        let mediaUrl = h.mediaUrl || "";
        if (!mediaUrl && h.url) {
          const params = new URLSearchParams({ resolve: h.url, title: q });
          const res = await fetch(`/api/family-media?${params.toString()}`);
          const data = (await res.json()) as { mediaUrl?: string };
          if (data.mediaUrl) mediaUrl = data.mediaUrl;
        }
        if (mediaUrl) {
          onEvent?.({ type: "hit", source: src, hit: h, mediaUrl });
          onEvent?.({ type: "done", found: true });
          return {
            mediaUrl,
            title: h.title || q,
            poster: h.poster,
            sourceName: src.name,
            pageUrl: h.url,
          };
        }
      }
      onEvent?.({ type: "source_empty", source: src });
    } catch {
      onEvent?.({ type: "source_empty", source: src });
    }
  }

  onEvent?.({ type: "done", found: false });
  return null;
}

/** Search a single family source (same rules as searchAdminSourcesFirst for one site). */
async function searchOneFamilySource(src: AdminSource, query: string): Promise<SourceHit[]> {
  const q = query.trim();
  if (!q) return [];

  // Local D4MOVIES host → catalog
  try {
    const h = new URL(src.baseUrl).hostname.toLowerCase();
    const isLocal =
      (typeof window !== "undefined" && h === window.location.hostname) ||
      h.includes("d4movies") ||
      h.includes("localhost");
    if (isLocal) {
      const { supabase } = await import("@/integrations/supabase/client");
      const { data: movies } = await supabase
        .from("movies")
        .select("id, slug, title, poster, release_year, description, movie_url")
        .or(`title.ilike.%${q}%,description.ilike.%${q}%`)
        .limit(20);
      if (!movies?.length) return [];
      const ids = movies.map((m) => m.id);
      const { data: sources } = await supabase
        .from("movie_sources")
        .select("movie_id, url")
        .in("movie_id", ids);
      const byMovie = new Map<string, string>();
      for (const s of sources || []) {
        if (s.url && !byMovie.has(s.movie_id)) byMovie.set(s.movie_id, s.url);
      }
      return movies.map((m) => ({
        title: m.title,
        url: byMovie.get(m.id) || m.movie_url || `${window.location.origin}/movie/${m.slug}`,
        mediaUrl: byMovie.get(m.id) || m.movie_url || undefined,
        poster: m.poster || undefined,
        year: m.release_year ? String(m.release_year) : undefined,
        sourceId: src.id,
        sourceName: src.name,
        movieSlug: m.slug,
        movieId: m.id,
      }));
    }
  } catch {
    /* external */
  }

  // External family site via source-search API
  try {
    const params = new URLSearchParams({
      base: src.baseUrl,
      q,
    });
    if (src.searchPath) params.set("path", src.searchPath);
    const res = await fetch(`/api/source-search?${params.toString()}`);
    if (!res.ok) return [];
    const data = (await res.json()) as {
      hits?: Array<{ title: string; url: string; mediaUrl?: string; poster?: string }>;
    };
    return (data.hits || []).map((h) => ({
      ...h,
      sourceId: src.id,
      sourceName: src.name,
    }));
  } catch {
    return [];
  }
}
