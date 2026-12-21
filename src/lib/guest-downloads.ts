/**
 * Guest download queue — no login, up to 7 concurrent, pause/resume.
 */

export type GuestDownload = {
  id: string;
  title: string;
  poster: string;
  year: number | null;
  quality: string;
  sourceUrl: string;
  fileName: string;
  movieId?: string;
  status: "queued" | "downloading" | "paused" | "ready" | "error";
  progress: number;
  downloadedBytes: number;
  totalBytes: number | null;
  speedBps: number;
  error?: string;
  createdAt: string;
};

const KEY = "d4movies_guest_downloads_v1";
const MAX_CONCURRENT = 7;
const listeners = new Set<() => void>();
const controllers = new Map<string, AbortController>();
const blobUrls = new Map<string, string>();
const chunksStore = new Map<string, Uint8Array[]>();

function read(): GuestDownload[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]") as GuestDownload[];
  } catch {
    return [];
  }
}

function write(items: GuestDownload[]) {
  localStorage.setItem(KEY, JSON.stringify(items));
  listeners.forEach((fn) => fn());
}

export function subscribeGuestDownloads(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function listGuestDownloads(): GuestDownload[] {
  return read();
}

function patch(id: string, partial: Partial<GuestDownload>) {
  const items = read();
  const i = items.findIndex((x) => x.id === id);
  if (i < 0) return;
  items[i] = { ...items[i], ...partial };
  write(items);
}

export function removeGuestDownload(id: string) {
  write(read().filter((x) => x.id !== id));
  controllers.get(id)?.abort();
  controllers.delete(id);
  chunksStore.delete(id);
  const blob = blobUrls.get(id);
  if (blob) {
    URL.revokeObjectURL(blob);
    blobUrls.delete(id);
  }
  pumpQueue();
}

export function getGuestBlobUrl(id: string) {
  return blobUrls.get(id);
}

function safeName(title: string, url: string) {
  // Prefer mp4 on phones — many Android/iOS players reject mkv / octet-stream
  let ext = url.match(/\.(mp4|mkv|webm|m4v)(?:\?|$)/i)?.[1]?.toLowerCase() || "mp4";
  if (ext === "mkv") ext = "mp4";
  const base = (title || "movie").replace(/[^\w\s-]/g, "").trim() || "movie";
  return `${base}.${ext}`;
}

function mimeForName(fileName: string) {
  const ext = fileName.split(".").pop()?.toLowerCase();
  if (ext === "mp4" || ext === "m4v") return "video/mp4";
  if (ext === "webm") return "video/webm";
  if (ext === "mkv") return "video/x-matroska";
  return "video/mp4";
}

function proxyUrl(sourceUrl: string, fileName: string) {
  if (/pub-fefee38fa20a4246bdb8706ddf95c26b\.r2\.dev/i.test(sourceUrl)) {
    return `/api/movie-download?url=${encodeURIComponent(sourceUrl)}&filename=${encodeURIComponent(fileName)}`;
  }
  return sourceUrl;
}

export function enqueueGuestDownload(input: {
  title: string;
  poster?: string;
  year?: number | null;
  quality?: string;
  sourceUrl: string;
  fileName?: string;
  movieId?: string;
}): string {
  const existing = read().find(
    (d) => d.sourceUrl === input.sourceUrl && (d.status === "downloading" || d.status === "queued" || d.status === "paused"),
  );
  if (existing) {
    if (existing.status === "paused") resumeGuestDownload(existing.id);
    return existing.id;
  }

  const fileName = input.fileName || safeName(input.title, input.sourceUrl);
  const id = `gd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const item: GuestDownload = {
    id,
    title: input.title,
    poster: input.poster || "",
    year: input.year ?? null,
    quality: input.quality || "HD",
    sourceUrl: input.sourceUrl,
    fileName,
    movieId: input.movieId,
    status: "queued",
    progress: 0,
    downloadedBytes: 0,
    totalBytes: null,
    speedBps: 0,
    createdAt: new Date().toISOString(),
  };
  write([item, ...read()].slice(0, 50));
  pumpQueue();
  return id;
}

function activeCount() {
  return read().filter((d) => d.status === "downloading").length;
}

function pumpQueue() {
  while (activeCount() < MAX_CONCURRENT) {
    const next = read().find((d) => d.status === "queued");
    if (!next) break;
    void runDownload(next.id);
  }
}

export function pauseGuestDownload(id: string) {
  const item = read().find((x) => x.id === id);
  if (!item || item.status !== "downloading") return;
  controllers.get(id)?.abort();
  controllers.delete(id);
  patch(id, { status: "paused", speedBps: 0 });
  pumpQueue();
}

export function resumeGuestDownload(id: string) {
  const item = read().find((x) => x.id === id);
  if (!item || (item.status !== "paused" && item.status !== "error" && item.status !== "queued")) return;
  patch(id, { status: "queued", error: undefined });
  pumpQueue();
}

async function runDownload(id: string) {
  const item = read().find((x) => x.id === id);
  if (!item) return;
  if (activeCount() >= MAX_CONCURRENT && item.status !== "downloading") {
    patch(id, { status: "queued" });
    return;
  }

  const ctrl = new AbortController();
  controllers.set(id, ctrl);
  patch(id, { status: "downloading", error: undefined });

  const url = proxyUrl(item.sourceUrl, item.fileName);
  let lastBytes = item.downloadedBytes;
  let lastTick = Date.now();

  try {
    const headers: HeadersInit = {};
    if (item.downloadedBytes > 0) {
      headers.Range = `bytes=${item.downloadedBytes}-`;
    }

    const res = await fetch(url, { signal: ctrl.signal, headers });
    if (!res.ok && res.status !== 206) throw new Error(`Download failed (${res.status})`);

    const totalHeader = Number(res.headers.get("content-length") || 0) || null;
    const total =
      res.status === 206 && totalHeader != null
        ? item.downloadedBytes + totalHeader
        : totalHeader ?? item.totalBytes;
    patch(id, { totalBytes: total });

    const reader = res.body?.getReader();
    if (!reader) {
      const blob = await res.blob();
      finishWithBlob(id, blob, item.fileName);
      return;
    }

    const prevChunks = chunksStore.get(id) || [];
    const chunks: Uint8Array[] = res.status === 206 ? [...prevChunks] : [];
    let received = res.status === 206 ? item.downloadedBytes : 0;
    if (res.status !== 206) chunks.length = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.length;
        chunksStore.set(id, chunks);
        const now = Date.now();
        const dt = (now - lastTick) / 1000;
        let speed = 0;
        if (dt >= 0.35) {
          speed = (received - lastBytes) / dt;
          lastBytes = received;
          lastTick = now;
        }
        const progress = total ? Math.min(99, Math.round((received / total) * 100)) : Math.min(95, Math.round(received / 500_000));
        patch(id, {
          downloadedBytes: received,
          progress,
          totalBytes: total,
          ...(speed > 0 ? { speedBps: speed } : {}),
        });
      }
    }

    const all = chunksStore.get(id) || chunks;
    let size = 0;
    for (const c of all) size += c.length;
    const out = new Uint8Array(size);
    let offset = 0;
    for (const c of all) {
      out.set(c, offset);
      offset += c.length;
    }
    const blob = new Blob([out], { type: mimeForName(item.fileName) });
    finishWithBlob(id, blob, item.fileName);
  } catch (e: any) {
    if (e?.name === "AbortError") {
      if (read().find((x) => x.id === id)?.status !== "paused") {
        patch(id, { status: "paused", speedBps: 0 });
      }
    } else {
      try {
        const a = document.createElement("a");
        a.href = url;
        a.download = item.fileName;
        a.rel = "noopener";
        document.body.appendChild(a);
        a.click();
        a.remove();
        patch(id, { status: "ready", progress: 100, speedBps: 0 });
        chunksStore.delete(id);
      } catch {
        patch(id, { status: "error", error: String(e?.message || e), speedBps: 0 });
      }
    }
  } finally {
    controllers.delete(id);
    pumpQueue();
  }
}

function finishWithBlob(id: string, blob: Blob, fileName: string) {
  // Always ship as video/mp4 + .mp4 so Android/iOS gallery & players accept the file
  const safeName = (fileName || "movie.mp4")
    .replace(/\.mkv$/i, ".mp4")
    .replace(/\.webm$/i, ".mp4");
  const finalName = /\.(mp4|m4v)$/i.test(safeName) ? safeName : `${safeName.replace(/\.[^.]+$/, "") || "movie"}.mp4`;
  const typed = new Blob([blob], { type: "video/mp4" });
  const objectUrl = URL.createObjectURL(typed);
  blobUrls.set(id, objectUrl);
  chunksStore.delete(id);
  patch(id, {
    status: "ready",
    progress: 100,
    downloadedBytes: typed.size,
    speedBps: 0,
    fileName: finalName,
  });
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = finalName;
  a.rel = "noopener";
  a.type = "video/mp4";
  a.setAttribute("type", "video/mp4");
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function formatBytes(n: number) {
  if (!n || n < 0) return "0 B";
  const u = ["B", "KB", "MB", "GB"];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${u[i]}`;
}

export function formatSpeed(bps: number) {
  if (!bps || bps < 1) return "—";
  return `${formatBytes(bps)}/s`;
}
