/**
 * Build a URL the <video> element can play reliably inside D4MOVIES.
 *
 * Internet Archive large files (100MB–GB) must NOT go through the Vercel
 * serverless proxy — the function times out. Resolve redirect to ia*.archive.org
 * and play that URL directly (Archive sends Access-Control-Allow-Origin: *).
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

    // archive.org / ia*.archive.org — always direct (no Vercel body proxy)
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

/** Prefer final ia*.archive.org URL for large Archive items. */
export async function preparePlayableUrl(raw: string | null | undefined): Promise<string> {
  if (!raw) return "";
  const url = raw.trim();
  if (!url) return "";
  if (url.startsWith("/api/") || url.startsWith("blob:") || url.startsWith("data:")) return url;
  try {
    const u = new URL(url, typeof window !== "undefined" ? window.location.origin : "https://local.invalid");
    if (u.hostname.toLowerCase().includes("archive.org")) {
      const final = await resolveFinalMediaUrl(url);
      return final || url;
    }
  } catch {
    /* */
  }
  return toPlayableStreamUrl(url) || url;
}
