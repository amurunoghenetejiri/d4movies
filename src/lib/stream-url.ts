/**
 * Resolve a URL the <video> element can play.
 * archive.org is played DIRECTLY (browser follows 302 → ia*.archive.org).
 * Proxying multi‑hundred‑MB files through serverless often fails → "Could not load this stream".
 */
export function toPlayableStreamUrl(raw: string | null | undefined): string {
  if (!raw) return "";
  const url = raw.trim();
  if (!url) return "";
  if (url.startsWith("/api/") || url.startsWith("blob:") || url.startsWith("data:")) return url;

  try {
    const u = new URL(url, typeof window !== "undefined" ? window.location.origin : "https://local.invalid");
    if (u.protocol !== "http:" && u.protocol !== "https:") return url;

    const host = u.hostname.toLowerCase();

    // Own R2 / already on archive derivatives → play as-is
    if (
      host.includes("r2.dev") ||
      host.includes("cloudflarestorage.com") ||
      host === "archive.org" ||
      host.endsWith(".archive.org")
    ) {
      return url;
    }

    // Other direct media files: try same-origin proxy (small/family hosts)
    if (/\.(mp4|m4v|webm|mov|mkv|m3u8)(\?|$)/i.test(u.pathname)) {
      return `/api/family-media?stream=${encodeURIComponent(url)}`;
    }
  } catch {
    /* keep */
  }
  return url;
}

/** Follow redirects server-side and return the final media URL (JSON). */
export async function resolveFinalMediaUrl(sourceUrl: string): Promise<string> {
  try {
    const res = await fetch(`/api/resolve-media?url=${encodeURIComponent(sourceUrl)}`);
    if (!res.ok) return sourceUrl;
    const data = (await res.json()) as { url?: string };
    return data.url || sourceUrl;
  } catch {
    return sourceUrl;
  }
}
