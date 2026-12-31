import { createFileRoute } from "@tanstack/react-router";

type FreeSource = {
  id: string;
  title: string;
  year?: string;
  provider: string;
  url: string;
  pageUrl: string;
  license: string;
  attribution?: string;
};

const ALLOWED_LICENSES = new Set([
  "Public domain",
  "CC0",
  "CC BY 4.0",
  "CC BY-SA 4.0",
  "CC BY 3.0",
  "CC BY-SA 3.0",
]);

function clean(value: string) {
  return value.replace(/[<>"]/g, "").replace(/\s+/g, " ").trim().slice(0, 100);
}

async function searchPrelinger(title: string): Promise<FreeSource[]> {
  const q = `collection:prelinger AND title:("${title.replace(/["\\]/g, " ")}")`;
  const search = new URL("https://archive.org/advancedsearch.php");
  search.searchParams.set("q", q);
  search.searchParams.append("fl[]", "identifier");
  search.searchParams.append("fl[]", "title");
  search.searchParams.append("fl[]", "year");
  search.searchParams.set("rows", "8");
  search.searchParams.set("output", "json");
  const response = await fetch(search, { headers: { "User-Agent": "D4MOVIES/1.0 (legal public-domain source search)" }, signal: AbortSignal.timeout(12000) });
  if (!response.ok) return [];
  const data = await response.json() as { response?: { docs?: Array<{ identifier: string; title?: string; year?: string }> } };
  const docs = data.response?.docs ?? [];
  const results = await Promise.all(docs.slice(0, 5).map(async (doc) => {
    try {
      const metaRes = await fetch(`https://archive.org/metadata/${encodeURIComponent(doc.identifier)}`, { signal: AbortSignal.timeout(10000) });
      if (!metaRes.ok) return null;
      const meta = await metaRes.json() as { metadata?: { collection?: string[]; title?: string; year?: string }; files?: Array<{ name?: string; format?: string; size?: string }> };
      const collections = meta.metadata?.collection ?? [];
      if (!collections.includes("prelinger")) return null;
      const file = (meta.files ?? []).find((f) => /\.mp4$/i.test(f.name ?? "") && /mpeg4|h\.264|mp4/i.test(f.format ?? ""));
      if (!file?.name) return null;
      return {
        id: `ia-${doc.identifier}`,
        title: meta.metadata?.title || doc.title || doc.identifier,
        year: meta.metadata?.year || doc.year,
        provider: "Internet Archive · Prelinger",
        url: `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${file.name.split("/").map(encodeURIComponent).join("/")}`,
        pageUrl: `https://archive.org/details/${encodeURIComponent(doc.identifier)}`,
        license: "Prelinger collection public-domain grant",
      } satisfies FreeSource;
    } catch {
      return null;
    }
  }));
  return results.filter((item): item is FreeSource => Boolean(item));
}

async function searchCommons(title: string): Promise<FreeSource[]> {
  const api = new URL("https://commons.wikimedia.org/w/api.php");
  api.searchParams.set("action", "query");
  api.searchParams.set("generator", "search");
  api.searchParams.set("gsrsearch", `filetype:video "${title}"`);
  api.searchParams.set("gsrnamespace", "6");
  api.searchParams.set("gsrlimit", "12");
  api.searchParams.set("prop", "imageinfo");
  api.searchParams.set("iiprop", "url|extmetadata");
  api.searchParams.set("format", "json");
  api.searchParams.set("origin", "*");
  const response = await fetch(api, { headers: { "User-Agent": "D4MOVIES/1.0 (https://d4movies.vercel.app; source discovery)" }, signal: AbortSignal.timeout(12000) });
  if (!response.ok) return [];
  const data = await response.json() as { query?: { pages?: Record<string, { pageid: number; title: string; imageinfo?: Array<{ url?: string; descriptionurl?: string; extmetadata?: Record<string, { value?: string }> }> }> } };
  const pages = Object.values(data.query?.pages ?? {});
  return pages.flatMap((page) => {
    const info = page.imageinfo?.[0];
    const url = info?.url ?? "";
    const license = clean(info?.extmetadata?.LicenseShortName?.value ?? "");
    if (!/^https:\/\//i.test(url) || !/\.(webm|ogv|ogg|mp4)(\?|$)/i.test(url) || !ALLOWED_LICENSES.has(license)) return [];
    const attribution = clean(info?.extmetadata?.Artist?.value?.replace(/<[^>]*>/g, "") ?? "");
    return [{
      id: `commons-${page.pageid}`,
      title: page.title.replace(/^File:/, ""),
      provider: "Wikimedia Commons",
      url,
      pageUrl: info?.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, "_"))}`,
      license,
      attribution: attribution || undefined,
    }];
  });
}

export const Route = createFileRoute("/api/free-sources")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const params = new URL(request.url).searchParams;
        const title = clean(params.get("title") || "");
        if (title.length < 2) return Response.json({ error: "Enter a movie title with at least 2 characters." }, { status: 400 });
        try {
          const [archive, commons] = await Promise.allSettled([searchPrelinger(title), searchCommons(title)]);
          const sources = [
            ...(archive.status === "fulfilled" ? archive.value : []),
            ...(commons.status === "fulfilled" ? commons.value : []),
          ];
          return Response.json({
            title,
            sources,
            checked: ["Internet Archive · Prelinger", "Wikimedia Commons"],
            note: sources.length
              ? "Only sources with an explicit public-domain or approved open licence are returned. Check the source page and licence before commercial redistribution."
              : "No verified free full-film copy was found. Metadata results and trailers are not treated as full movie streams.",
          }, { headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600" } });
        } catch {
          return Response.json({ error: "Free-source search is temporarily unavailable." }, { status: 502 });
        }
      },
    },
  },
});
