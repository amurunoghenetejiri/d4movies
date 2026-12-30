/** Same-origin stream URL when the host needs a proxy (referrer / CORS). */
export function toPlayableStreamUrl(raw: string | null | undefined): string {
  if (!raw) return "";
  const url = raw.trim();
  if (!url) return "";
  if (url.startsWith("/api/")) return url;
  if (url.startsWith("blob:")) return url;

  try {
    const u = new URL(url, typeof window !== "undefined" ? window.location.origin : "https://local.invalid");
    if (u.protocol !== "http:" && u.protocol !== "https:") return url;

    const host = u.hostname.toLowerCase();

    // Our R2 public files play fine cross-origin
    if (host.includes("r2.dev") || host.includes("cloudflarestorage.com")) {
      return url;
    }

    // archive.org often blocks hotlinking by Referer — always proxy
    if (host === "archive.org" || host.endsWith(".archive.org")) {
      return `/api/family-media?stream=${encodeURIComponent(url)}`;
    }

    // Other direct media files — try proxy for reliability
    if (/\.(mp4|m4v|webm|mov|mkv|m3u8)(\?|$)/i.test(u.pathname)) {
      return `/api/family-media?stream=${encodeURIComponent(url)}`;
    }
  } catch {
    /* keep original */
  }
  return url;
}
