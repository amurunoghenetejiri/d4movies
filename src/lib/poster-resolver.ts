import { PLACEHOLDER_POSTER } from "./placeholders";

const TMDB_IMG = "https://image.tmdb.org/t/p";

/** Normalize titles for fuzzy dedupe / matching. */
export function normalizeTitle(raw: string): string {
  return (raw || "")
    .toLowerCase()
    .replace(/\b(19|20)\d{2}\b/g, " ")
    .replace(/\b(720p|1080p|2160p|4k|hdr|web-?dl|webrip|bluray|hdrip|x264|x265|hevc|aac|10bit)\b/gi, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function titlesMatch(a: string, b: string, yearA?: number | null, yearB?: number | null): boolean {
  const na = normalizeTitle(a);
  const nb = normalizeTitle(b);
  if (!na || !nb) return false;
  if (na !== nb && !na.includes(nb) && !nb.includes(na)) return false;
  if (yearA && yearB && Math.abs(yearA - yearB) > 1) return false;
  return true;
}

export function tmdbPosterUrl(path: string | null | undefined, size: "w342" | "w500" | "w780" = "w342"): string {
  if (!path) return PLACEHOLDER_POSTER;
  if (path.startsWith("http")) return path;
  return `${TMDB_IMG}/${size}${path.startsWith("/") ? path : `/${path}`}`;
}

/** SVG data-URI placeholder with title text (never a broken image). */
export function titlePlaceholder(title: string, year?: number | null): string {
  const label = (title || "Movie").slice(0, 42);
  const y = year ? String(year) : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="342" height="513" viewBox="0 0 342 513">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0%" stop-color="#0a7a2f"/><stop offset="100%" stop-color="#052e16"/>
  </linearGradient></defs>
  <rect width="342" height="513" fill="url(#g)"/>
  <text x="171" y="240" text-anchor="middle" fill="#ecfdf5" font-family="system-ui,sans-serif" font-size="18" font-weight="700">${escapeXml(label)}</text>
  <text x="171" y="270" text-anchor="middle" fill="#86efac" font-family="system-ui,sans-serif" font-size="14">${escapeXml(y)}</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function escapeXml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export type PosterSource = "tmdb" | "anilist" | "jikan" | "tvmaze" | "local" | "placeholder";

export function resolvePoster(candidates: Array<{ url?: string | null; source: PosterSource }>): {
  url: string;
  source: PosterSource;
} {
  for (const c of candidates) {
    if (c.url && typeof c.url === "string" && c.url.length > 8 && !c.url.includes("null")) {
      return { url: c.url, source: c.source };
    }
  }
  return { url: PLACEHOLDER_POSTER, source: "placeholder" };
}
