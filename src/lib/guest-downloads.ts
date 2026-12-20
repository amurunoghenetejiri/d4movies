/**
 * Guest (no-login) download queue with progress — stored in localStorage.
 * Works for R2 links via /api/movie-download proxy.
 */

export type GuestDownload = {
  id: string;
  title: string;
  poster: string;
  year: number | null;
  quality: string;
  sourceUrl: string;
  fileName: string;
  status: "queued" | "downloading" | "ready" | "error";
  progress: number; // 0-100
  downloadedBytes: number;
  totalBytes: number | null;
  error?: string;
  createdAt: string;
  blobUrl?: string; // only in memory while session alive
};

const KEY = "d4movies_guest_downloads_v1";
const listeners = new Set<() => void>();

function read(): GuestDownload[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    return JSON.parse(raw) as GuestDownload[];
  } catch {
    return [];
  }
}

function write(items: GuestDownload[]) {
  // Don't persist blobUrl
  const safe = items.map(({ blobUrl, ...rest }) => rest);
  localStorage.setItem(KEY, JSON.stringify(safe));
  listeners.forEach((fn) => fn());
}

export function subscribeGuestDownloads(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function listGuestDownloads(): GuestDownload[] {
  return read();
}

export function removeGuestDownload(id: string) {
  const items = read().filter((x) => x.id !== id);
  write(items);
  // abort in-flight if any
  const ctrl = controllers.get(id);
  if (ctrl) {
    ctrl.abort();
    controllers.delete(id);
  }
  const blob = blobUrls.get(id);
  if (blob) {
    URL.revokeObjectURL(blob);
    blobUrls.delete(id);
  }
}

const controllers = new Map<string, AbortController>();
const blobUrls = new Map<string, string>();

export function getGuestBlobUrl(id: string): string | undefined {
  return blobUrls.get(id);
}

function patch(id: string, partial: Partial<GuestDownload>) {
  const items = read();
  const i = items.findIndex((x) => x.id === id);
  if (i < 0) return;
  items[i] = { ...items[i], ...partial };
  write(items);
}

export function enqueueGuestDownload(input: {
  title: string;
  poster?: string;
  year?: number | null;
  quality?: string;
  sourceUrl: string;
  fileName?: string;
}): string {
  const ext = input.sourceUrl.match(/\.(mp4|mkv|webm|m4v)(?:\?|$)/i)?.[1]?.toLowerCase() || "mp4";
  const fileName =
    input.fileName ||
    `${(input.title || "movie").replace(/[^\w\s-]/g, "").trim() || "movie"}.${ext}`;

  const id = `gd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const item: GuestDownload = {
    id,
    title: input.title,
    poster: input.poster || "",
    year: input.year ?? null,
    quality: input.quality || "HD",
    sourceUrl: input.sourceUrl,
    fileName,
    status: "queued",
    progress: 0,
    downloadedBytes: 0,
    totalBytes: null,
    createdAt: new Date().toISOString(),
  };
  const items = [item, ...read()].slice(0, 40);
  write(items);
  void runDownload(id);
  return id;
}

function proxyUrl(sourceUrl: string, fileName: string) {
  const isR2 = /pub-fefee38fa20a4246bdb8706ddf95c26b\.r2\.dev/i.test(sourceUrl);
  if (isR2) {
    return `/api/movie-download?url=${encodeURIComponent(sourceUrl)}&filename=${encodeURIComponent(fileName)}`;
  }
  return sourceUrl;
}

async function runDownload(id: string) {
  const items = read();
  const item = items.find((x) => x.id === id);
  if (!item) return;

  const ctrl = new AbortController();
  controllers.set(id, ctrl);
  patch(id, { status: "downloading", progress: 0, error: undefined });

  try {
    const url = proxyUrl(item.sourceUrl, item.fileName);
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const total = Number(res.headers.get("content-length") || 0) || null;
    patch(id, { totalBytes: total });

    const reader = res.body?.getReader();
    if (!reader) {
      const blob = await res.blob();
      finishWithBlob(id, blob, item.fileName);
      return;
    }

    const chunks: Uint8Array[] = [];
    let received = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.length;
        const progress = total ? Math.min(99, Math.round((received / total) * 100)) : Math.min(95, Math.round(received / 1_000_000));
        patch(id, { downloadedBytes: received, progress, totalBytes: total });
      }
    }

    // Merge chunks
    const merged = new Uint8Array(received);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.length;
    }
    const blob = new Blob([merged], { type: "video/mp4" });
    finishWithBlob(id, blob, item.fileName);
  } catch (e: any) {
    if (e?.name === "AbortError") {
      patch(id, { status: "error", error: "Cancelled" });
    } else {
      patch(id, { status: "error", error: String(e?.message || e), progress: 0 });
    }
  } finally {
    controllers.delete(id);
  }
}

function finishWithBlob(id: string, blob: Blob, fileName: string) {
  const objectUrl = URL.createObjectURL(blob);
  blobUrls.set(id, objectUrl);
  patch(id, { status: "ready", progress: 100, downloadedBytes: blob.size });

  // Trigger browser save
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = fileName;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function formatBytes(n: number) {
  if (!n) return "0 B";
  const u = ["B", "KB", "MB", "GB"];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${u[i]}`;
}
