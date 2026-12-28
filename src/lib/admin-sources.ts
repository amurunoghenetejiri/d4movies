/** Admin family/site sources — search for videos + direct media links. */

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

/** Search all enabled sources in parallel and merge hits (media first). */
export async function searchAdminSourcesFirst(query: string): Promise<{
  hits: SourceHit[];
  winner?: AdminSource;
  errors: { source: string; error: string }[];
}> {
  const q = query.trim();
  if (!q) return { hits: [], errors: [] };
  const sources = read().filter((s) => s.enabled);
  if (!sources.length) return { hits: [], errors: [{ source: "—", error: "Add at least one family site first" }] };

  const errors: { source: string; error: string }[] = [];
  const settled = await Promise.all(
    sources.map(async (src) => {
      try {
        const params = new URLSearchParams({ q, base: src.baseUrl, name: src.name, id: src.id });
        if (src.searchPath) params.set("path", src.searchPath);
        const res = await fetch(`/api/source-search?${params}`);
        const data = (await res.json()) as { hits?: Omit<SourceHit, "sourceId" | "sourceName">[]; errors?: string[] };
        const hits = (data.hits || []).map((h) => ({
          ...h,
          sourceId: src.id,
          sourceName: src.name,
        }));
        if (!hits.length) {
          errors.push({ source: src.name, error: (data.errors || []).slice(0, 2).join("; ") || "No videos found" });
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
  merged.sort((a, b) => (a.mediaUrl ? 0 : 1) - (b.mediaUrl ? 0 : 1));
  const winner = settled.find((s) => s.hits.some((h) => h.mediaUrl))?.src || settled.find((s) => s.hits.length)?.src;

  return { hits: merged, winner, errors };
}
