/**
 * Stream URL helpers for D4MOVIES.
 *
 * CRITICAL: Internet Archive large MP4s must play DIRECTLY in the <video>
 * element (same as pasting the link in Chrome). Proxying ~400MB+ through
 * Vercel serverless times out and shows "Could not load this stream".
 */
export function isArchiveUrl(url: string): boolean {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return h === "archive.org" || h.endsWith(".archive.org");
  } catch {
    return /archive\.org/i.test(url);
  }
}

export function toPlayableStreamUrl(raw: string | null | undefined): string {
  if (!raw) return "";
  const url = raw.trim();
  if (!url) return "";
  if (url.startsWith("/api/") || url.startsWith("blob:") || url.startsWith("data:")) return url;

  try {
    const u = new URL(url, typeof window !== "undefined" ? window.location.origin : "https://local.invalid");
    if (u.protocol !== "http:" && u.protocol !== "https:") return url;
    const host = u.hostname.toLowerCase();

    // R2 public
    if (host.includes("r2.dev") || host.includes("cloudflarestorage.com")) return url;

    // Archive: ALWAYS direct (Chrome-tab behavior)
    if (host === "archive.org" || host.endsWith(".archive.org")) return url;

    // Other remote media → optional same-origin proxy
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

/** Archive → resolve to ia* node, still return DIRECT url (no proxy). */
export async function preparePlayableUrl(raw: string | null | undefined): Promise<string> {
  if (!raw) return "";
  const url = raw.trim();
  if (!url) return "";
  if (url.startsWith("/api/") || url.startsWith("blob:") || url.startsWith("data:")) return url;
  if (isArchiveUrl(url)) {
    try {
      const final = await resolveFinalMediaUrl(url);
      return final || url;
    } catch {
      return url;
    }
  }
  return toPlayableStreamUrl(url) || url;
}
