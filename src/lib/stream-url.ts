/**
 * Build a URL the <video> element can play reliably inside D4MOVIES.
 * archive.org works via same-origin proxy (Range/206) — direct play was flaky
 * when the service worker or referrer interfered.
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

    // Public R2 — browser can hit directly
    if (host.includes("r2.dev") || host.includes("cloudflarestorage.com")) {
      return url;
    }

    // Internet Archive's canonical download URLs are designed to be loaded
    // directly by media elements. A <video> element does not need CORS access
    // to draw the video, and Archive.org redirects these URLs to its storage
    // nodes. Prefer the canonical URL first; CustomVideoPlayer retries through
    // /api/family-media if the browser cannot load it.
    if (host === "archive.org" || host.endsWith(".archive.org")) {
      return url;
    }

    // Other external media files use the same-origin range-aware proxy.
    if (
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
