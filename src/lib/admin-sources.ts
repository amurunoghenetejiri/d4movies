/** Admin-configured scrape/search sources (client-persisted). */

export type AdminSource = {
  id: string;
  name: string;
  baseUrl: string;
  /** Optional template with {q} — default tries common patterns server-side */
  searchPath?: string;
  enabled: boolean;
  createdAt: string;
};

export type SourceHit = {
  title: string;
  url: string;
  poster?: string;
  year?: string;
  sourceId: string;
  sourceName: string;
  overview?: string;
  from?: string;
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

/** Race enabled sources — returns the first successful non-empty result set. */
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
  const controllers = sources.map(() => new AbortController());

  const tasks = sources.map((src, i) =>
    (async () => {
      const params = new URLSearchParams({
        q,
        base: src.baseUrl,
        name: src.name,
        id: src.id,
      });
      if (src.searchPath) params.set("path", src.searchPath);
      const res = await fetch(`/api/source-search?${params}`, { signal: controllers[i].signal });
      if (!res.ok) {
        const text = await res.text().catch(() => res.statusText);
        throw new Error(text || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as { hits?: SourceHit[]; errors?: string[]; mode?: string };
      const hits = (data.hits || []).map((h) => ({
        ...h,
        sourceId: src.id,
        sourceName: src.name,
      }));
      if (!hits.length) {
        const detail = (data.errors || []).slice(0, 2).join("; ") || "No results";
        throw new Error(detail);
      }
      return { hits, winner: src, mode: data.mode };
    })().catch((e: any) => {
      errors.push({ source: src.name, error: e?.message || "Failed" });
      throw e;
    }),
  );

  try {
    const first = await Promise.any(tasks);
    // cancel slower sources
    controllers.forEach((c) => c.abort());
    return { hits: first.hits, winner: first.winner, errors };
  } catch {
    return { hits: [], errors };
  }
}
