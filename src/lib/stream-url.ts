/**
 * Build a URL the <video> element can play reliably inside D4MOVIES.
 *
 * Archive.org: use same-origin /api/family-media?stream= so the browser sends
 * Range requests to our origin; the proxy forwards Range to ia* nodes.
 * (Direct cross-origin + referrerPolicy=no-referrer often fails in the in-app player
 * even when the same URL works in a plain Chrome tab.)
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

    if (host.includes("r2.dev") || host.includes("cloudflarestorage.com")) {
      return url;
    }

    // Archive + other remote progressive files → same-origin range proxy
    if (
      host === "archive.org" ||
      host.endsWith(".archive.org") ||
      /\.(mp4|m4v|webm|mov|mkv|m3u8)(\?|$)/i.test(u.pathname) ||
      u.pathname.includes("/download/")
    ) {
      return `/api/family-media?stream=${encodeURIComponent(url)}`;
    }
  } catch {
    /* keep */
  }
  return url;
}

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

/**
 * For Archive: resolve to ia* then still play via proxy (Range-safe).
 * Also expose the direct URL as fallback for the player error handler.
 */
export async function preparePlayableUrl(raw: string | null | undefined): Promise<string> {
  if (!raw) return "";
  const url = raw.trim();
  if (!url) return "";
  if (url.startsWith("/api/") || url.startsWith("blob:") || url.startsWith("data:")) return url;
  try {
    const u = new URL(url, typeof window !== "undefined" ? window.location.origin : "https://local.invalid");
    if (u.hostname.toLowerCase().includes("archive.org")) {
      const final = await resolveFinalMediaUrl(url);
      // Proxy the FINAL storage URL (fewer redirects per Range request)
      return `/api/family-media?stream=${encodeURIComponent(final || url)}`;
    }
  } catch {
    /* */
  }
  return toPlayableStreamUrl(url) || url;
}
