import { idbDeleteVideo, idbGetVideo, idbPutVideo } from "@/lib/offline-db";
import { isBrowserOffline } from "@/components/offline/OfflineProvider";

/**
 * Guest download queue — no login, up to 7 concurrent, pause/resume/retry from byte offset.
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
  void idbDeleteVideo(id);
  pumpQueue();
}

export function getGuestBlobUrl(id: string) {
  return blobUrls.get(id);
}

function safeName(title: string, url: string) {
  let ext = url.match(/\.(mp4|mkv|webm|m4v)(?:\?|$)/i)?.[1]?.toLowerCase() || "mp4";
  if (ext === "mkv") ext = "mp4";
  const base = (title || "movie").replace(/[^\w\s-]/g, "").trim() || "movie";
  return `${base}.${ext}`;
}

function mimeForName(fileName: string) {
  const ext = fileName.split(".").pop()?.toLowerCase();
  if (ext === "webm") return "video/webm";
  // Prefer video/mp4 for in-browser playback (including partial downloads).
  // Many hosts send .mkv names for H.264 content; browsers need mp4 mime to try decode.
  if (ext === "mp4" || ext === "m4v" || ext === "mkv" || !ext) return "video/mp4";
  return "video/mp4";
}

/** MIME used specifically for <video> blob playback */
function playableMime(_fileName: string) {
  return "video/mp4";
}

function proxyUrl(sourceUrl: string, fileName: string) {
  try {
    const u = new URL(sourceUrl, typeof window !== "undefined" ? window.location.origin : "https://local");
    if (u.hostname.includes("r2.dev") || u.hostname.includes("archive.org")) {
      const params = new URLSearchParams({ url: sourceUrl, filename: fileName });
      return `/api/movie-download?${params.toString()}`;
    }
  } catch {
    /* fall through */
  }
  return `/api/family-media?stream=${encodeURIComponent(sourceUrl)}`;
}


const DIR_HANDLE_DB = "d4movies_fs";
const DIR_HANDLE_STORE = "handles";
const DIR_HANDLE_KEY = "d4movies_folder";

async function idbOpenFs(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DIR_HANDLE_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DIR_HANDLE_STORE)) db.createObjectStore(DIR_HANDLE_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function storeDirHandle(handle: any) {
  const db = await idbOpenFs();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(DIR_HANDLE_STORE, "readwrite");
    tx.objectStore(DIR_HANDLE_STORE).put(handle, DIR_HANDLE_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function loadDirHandle(): Promise<any | null> {
  try {
    const db = await idbOpenFs();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(DIR_HANDLE_STORE, "readonly");
      const req = tx.objectStore(DIR_HANDLE_STORE).get(DIR_HANDLE_KEY);
      req.onsuccess = () => resolve((req.result as any) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

/** Ask user once for a folder (ideally named d4movies) — remembered for later saves. */
export async function pickD4MoviesSaveFolder(): Promise<boolean> {
  const w = window as any;
  if (!w.showDirectoryPicker) return false;
  try {
    const handle = await w.showDirectoryPicker({
      id: "d4movies-saves",
      mode: "readwrite",
      startIn: "downloads",
    });
    await storeDirHandle(handle);
    return true;
  } catch {
    return false;
  }
}

async function ensurePermission(handle: any): Promise<boolean> {
  const h = handle as any;
  if (!h.queryPermission) return true;
  let state = await h.queryPermission({ mode: "readwrite" });
  if (state === "granted") return true;
  if (h.requestPermission) {
    state = await h.requestPermission({ mode: "readwrite" });
  }
  return state === "granted";
}

/** Write finished file into chosen folder, or trigger browser download into Downloads. */
async function saveBlobToDevice(blob: Blob, fileName: string) {
  const safe = (fileName || "movie.mp4").replace(/[\\/:*?"<>|]+/g, "_").trim() || "movie.mp4";

  // 1) File System Access API — save into user-picked folder (e.g. d4movies)
  try {
    const dir = await loadDirHandle();
    if (dir && (await ensurePermission(dir))) {
      // Prefer a subfolder named d4movies if we're not already inside one
      let target = dir;
      try {
        if (dir.name.toLowerCase() !== "d4movies") {
          target = await dir.getDirectoryHandle("d4movies", { create: true });
        }
      } catch {
        target = dir;
      }
      const fileHandle = await target.getFileHandle(safe, { create: true });
      const writable = await (fileHandle as any).createWritable();
      await writable.write(blob);
      await writable.close();
      return "folder" as const;
    }
  } catch {
    /* fall through to anchor download */
  }

  // 2) Standard download — goes to device Downloads (browser may group by site)
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = safe;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 4_000);
    return "download" as const;
  } catch {
    return "failed" as const;
  }
}

function finishWithBlob(id: string, blob: Blob, fileName: string) {
  const typed =
    blob.type && blob.type.startsWith("video/")
      ? blob
      : new Blob([blob], { type: playableMime(fileName) });
  blob = typed;
  const url = URL.createObjectURL(blob);
  const prev = blobUrls.get(id);
  if (prev) URL.revokeObjectURL(prev);
  blobUrls.set(id, url);
  void idbPutVideo(id, blob).catch(() => undefined);
  patch(id, {
    status: "ready",
    progress: 100,
    downloadedBytes: blob.size,
    totalBytes: blob.size,
    speedBps: 0,
    error: undefined,
  });
  chunksStore.delete(id);
  controllers.delete(id);
  pumpQueue();

  // Auto-save to device (d4movies folder when permission granted, else Downloads)
  void saveBlobToDevice(blob, fileName).catch(() => undefined);
}

/** Build / refresh a playable blob URL from in-memory chunks (partial OK). */
function rebuildPlayableFromChunks(id: string, fileName: string) {
  const chunks = chunksStore.get(id);
  if (!chunks || chunks.length === 0) return null;
  // Always video/mp4 so <video> can attempt partial progressive play
  const blob = new Blob(chunks as BlobPart[], { type: playableMime(fileName) });
  const url = URL.createObjectURL(blob);
  const prev = blobUrls.get(id);
  if (prev) URL.revokeObjectURL(prev);
  blobUrls.set(id, url);
  void idbPutVideo(id, blob).catch(() => undefined);
  return url;
}

/** Play URL for ready OR in-progress downloads (partial file). */
export async function getPlayableGuestUrl(id: string): Promise<string | null> {
  // Prefer live memory blob
  const live = blobUrls.get(id);
  if (live) return live;

  const item = read().find((x) => x.id === id);
  if (!item) return null;

  // Rebuild from in-flight chunks
  if (chunksStore.has(id)) {
    const u = rebuildPlayableFromChunks(id, item.fileName);
    if (u) return u;
  }

  // Restore from IndexedDB (offline / after refresh)
  const stored = await idbGetVideo(id);
  if (stored && stored.size > 0) {
    // Normalize type for <video>
    const playable =
      stored.type && stored.type.startsWith("video/")
        ? stored
        : new Blob([stored], { type: "video/mp4" });
    const url = URL.createObjectURL(playable);
    blobUrls.set(id, url);
    return url;
  }
  return null;
}

/** Hydrate blob URLs from IDB after app load */
export async function rehydrateGuestDownloadsFromIdb() {
  const items = read();
  for (const item of items) {
    if (blobUrls.has(item.id)) continue;
    if (item.status !== "ready" && item.progress < 2 && item.downloadedBytes < 200_000) continue;
    try {
      const blob = await idbGetVideo(item.id);
      if (blob && blob.size > 0) {
        blobUrls.set(item.id, URL.createObjectURL(blob));
      }
    } catch {
      /* ignore */
    }
  }
  listeners.forEach((fn) => fn());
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
  if (isBrowserOffline()) {
    throw new Error("You are offline — downloads need an internet connection.");
  }
  const quality = (input.quality || "HD").toLowerCase();
  const titleKey = (input.title || "").trim().toLowerCase();
  const movieKey = input.movieId || "";

  // One entry per title+quality (or movieId+quality) — never stack duplicates
  const sameTitle = (d: GuestDownload) => {
    const q = (d.quality || "HD").toLowerCase();
    if (q !== quality) return false;
    if (movieKey && d.movieId && d.movieId === movieKey) return true;
    if (titleKey && d.title.trim().toLowerCase() === titleKey) return true;
    if (d.sourceUrl === input.sourceUrl) return true;
    return false;
  };

  const existingReady = read().find((d) => d.status === "ready" && sameTitle(d));
  if (existingReady) {
    return existingReady.id; // already downloaded — do not enqueue again
  }

  const existingActive = read().find(
    (d) =>
      sameTitle(d) &&
      (d.status === "downloading" || d.status === "queued" || d.status === "paused" || d.status === "error"),
  );
  if (existingActive) {
    if (existingActive.status === "paused" || existingActive.status === "error") resumeGuestDownload(existingActive.id);
    return existingActive.id;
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
  patch(id, { status: "queued", error: undefined, speedBps: 0 });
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
  patch(id, { status: "downloading", error: undefined, speedBps: 0 });

  const url = proxyUrl(item.sourceUrl, item.fileName);
  let lastBytes = item.downloadedBytes;
  let lastTick = Date.now();

  try {
    const headers: HeadersInit = {};
    if (item.downloadedBytes > 0) {
      headers.Range = `bytes=${item.downloadedBytes}-`;
    }

    const res = await fetch(url, { signal: ctrl.signal, headers });

    // Network / HTTP failure — do NOT mark complete
    if (!res.ok && res.status !== 206) {
      throw new Error(`Download failed (${res.status})`);
    }

    // If we asked for a Range but server ignored it and sent full body, restart chunks
    const isPartial = res.status === 206;
    const contentRange = res.headers.get("content-range"); // bytes start-end/total
    let total: number | null = item.totalBytes;
    if (contentRange) {
      const m = contentRange.match(/\/(\d+)\s*$/);
      if (m) total = Number(m[1]);
    } else {
      const cl = Number(res.headers.get("content-length") || 0) || null;
      if (isPartial && cl != null) total = item.downloadedBytes + cl;
      else if (cl != null) total = cl;
    }
    patch(id, { totalBytes: total });

    const reader = res.body?.getReader();
    if (!reader) {
      // No streaming body — only accept as complete if full response OK
      if (isPartial && item.downloadedBytes > 0) {
        throw new Error("Connection lost — partial body unavailable");
      }
      const blob = await res.blob();
      if (!blob.size) throw new Error("Empty download");
      finishWithBlob(id, blob, item.fileName);
      return;
    }

    const prevChunks = chunksStore.get(id) || [];
    const chunks: Uint8Array[] = isPartial && item.downloadedBytes > 0 ? [...prevChunks] : [];
    let received = isPartial && item.downloadedBytes > 0 ? item.downloadedBytes : 0;
    if (!isPartial) {
      chunks.length = 0;
      received = 0;
    }

    let streamEndedClean = false;
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        streamEndedClean = true;
        break;
      }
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
        // Cap progress at 99 until we verify full size
        const progress = total
          ? Math.min(99, Math.round((received / total) * 100))
          : Math.min(95, Math.round(received / 500_000));
        patch(id, {
          downloadedBytes: received,
          progress,
          totalBytes: total,
          ...(speed > 0 ? { speedBps: speed } : {}),
        });
        // Refresh playable partial blob often so 50% downloads can play offline
        const shouldRebuild =
          received >= 100_000 &&
          (!blobUrls.has(id) || received % 256_000 < (value?.length || 1));
        if (shouldRebuild) {
          rebuildPlayableFromChunks(id, item.fileName);
        }
      }
    }

    if (!streamEndedClean) {
      throw new Error("Download interrupted");
    }

    // If we know total size, require ~full download (allow 1% slack for encoding)
    if (total != null && total > 0 && received < total * 0.98) {
      patch(id, {
        status: "error",
        progress: Math.min(99, Math.round((received / total) * 100)),
        downloadedBytes: received,
        totalBytes: total,
        speedBps: 0,
        error: "Download incomplete — connection lost. Tap Retry to continue.",
      });
      controllers.delete(id);
      pumpQueue();
      return;
    }

    if (received <= 0) {
      throw new Error("No data received");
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
      // paused
      patch(id, { status: "paused", speedBps: 0 });
      controllers.delete(id);
      pumpQueue();
      return;
    }
    const msg = e?.message || "Network error";
    const cur = read().find((x) => x.id === id);
    patch(id, {
      status: "error",
      speedBps: 0,
      // keep progress bytes for resume
      progress: cur?.totalBytes
        ? Math.min(99, Math.round(((cur.downloadedBytes || 0) / cur.totalBytes) * 100))
        : cur?.progress || 0,
      error: `${msg}. Tap Retry to continue from ${formatBytes(cur?.downloadedBytes || 0)}.`,
    });
    controllers.delete(id);
    pumpQueue();
  }
}

function formatBytes(n: number) {
  if (!n || n <= 0) return "0 B";
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

// Online recovery — requeue errors that look like network drops
if (typeof window !== "undefined") {
  window.addEventListener("online", () => {
    read()
      .filter((d) => d.status === "error")
      .forEach((d) => {
        // leave for manual retry — don't auto-spam
      });
  });
}


/** True if this movie+quality is already saved or in progress. */
export function findGuestDownload(opts: {
  movieId?: string;
  title?: string;
  quality?: string;
  sourceUrl?: string;
}): GuestDownload | undefined {
  const quality = (opts.quality || "HD").toLowerCase();
  const titleKey = (opts.title || "").trim().toLowerCase();
  return read().find((d) => {
    const q = (d.quality || "HD").toLowerCase();
    if (quality && q !== quality) return false;
    if (opts.movieId && d.movieId && d.movieId === opts.movieId) return true;
    if (titleKey && d.title.trim().toLowerCase() === titleKey) return true;
    if (opts.sourceUrl && d.sourceUrl === opts.sourceUrl) return true;
    return false;
  });
}


// Browser: restore offline videos after load
if (typeof window !== "undefined") {
  void rehydrateGuestDownloadsFromIdb();
  window.addEventListener("online", () => listeners.forEach((fn) => fn()));
  window.addEventListener("offline", () => listeners.forEach((fn) => fn()));
}
