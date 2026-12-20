import { supabase } from "@/integrations/supabase/client";
import type { Movie } from "@/lib/movies";
import type { MovieSource } from "@/lib/movie-sources";
import { toast } from "sonner";

const R2_DOWNLOAD_ROUTE = "/api/movie-download";

type WritableFile = {
  write: (data: Uint8Array) => Promise<void>;
  close: () => Promise<void>;
  abort?: () => Promise<void>;
};

type SaveFileHandle = { createWritable: () => Promise<WritableFile> };

type PickerWindow = Window & {
  showSaveFilePicker?: (options: { suggestedName: string }) => Promise<SaveFileHandle>;
};

export type DownloadSelection = {
  movie: Movie;
  source: MovieSource;
};

function safeBaseName(value: string) {
  return value
    .normalize("NFKC")
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100) || "movie";
}

function mediaExtension(url: string) {
  try {
    const extension = new URL(url).pathname.match(/\.(mp4|mkv|webm|m4v)$/i)?.[1];
    return extension?.toLowerCase() ?? "mp4";
  } catch {
    return "mp4";
  }
}

export function downloadFileName(movie: Movie, source: MovieSource) {
  const episodeTag = source.season != null
    ? `-S${String(source.season).padStart(2, "0")}${source.episode != null ? `E${String(source.episode).padStart(2, "0")}` : ""}`
    : "";
  return `${safeBaseName(movie.title)}${episodeTag}-${safeBaseName(source.quality)}.${mediaExtension(source.url)}`;
}

export function movieDownloadUrl(sourceUrl: string, fileName: string) {
  const query = new URLSearchParams({ url: sourceUrl, filename: fileName });
  return `${R2_DOWNLOAD_ROUTE}?${query.toString()}`;
}

function startBrowserDownload(url: string, fileName: string) {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = "noopener noreferrer";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

function isAbortError(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

async function updateDownload(
  id: string,
  patch: {
    status?: string;
    progress?: number;
    downloaded_bytes?: number;
    total_bytes?: number | null;
    updated_at: string;
  },
) {
  const { error } = await supabase.from("download_items").update(patch).eq("id", id);
  if (error) throw error;
}

async function streamToDevice(
  id: string,
  url: string,
  handle: SaveFileHandle,
) {
  let writer: WritableFile | undefined;
  try {
    const response = await fetch(url);
    if (!response.ok || !response.body) {
      throw new Error(`The movie file could not be opened (HTTP ${response.status}).`);
    }

    const total = Number(response.headers.get("content-length")) || null;
    writer = await handle.createWritable();
    const reader = response.body.getReader();
    let received = 0;
    let lastSavedAt = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (!value) continue;

        await writer.write(value);
        received += value.byteLength;
        const now = Date.now();
        if (now - lastSavedAt >= 1500) {
          const progress = total ? Math.min(99, Math.floor((received / total) * 100)) : 0;
          await updateDownload(id, {
            status: "downloading",
            progress,
            downloaded_bytes: received,
            total_bytes: total,
            updated_at: new Date().toISOString(),
          });
          lastSavedAt = now;
        }
      }
    } finally {
      reader.releaseLock();
    }

    await writer.close();
    await updateDownload(id, {
      status: "complete",
      progress: 100,
      downloaded_bytes: received,
      total_bytes: total,
      updated_at: new Date().toISOString(),
    });
    toast.success("Movie saved to your device");
  } catch (error) {
    try {
      await writer?.abort?.();
    } catch {
      // The writer can already be closed when an update fails.
    }
    const message = error instanceof Error ? error.message : "The movie download failed.";
    await updateDownload(id, {
      status: "failed",
      updated_at: new Date().toISOString(),
    }).catch(() => undefined);
    toast.error(message);
  }
}

export async function startMovieDownload(
  selection: DownloadSelection,
  userId: string,
): Promise<"device" | "browser" | "cancelled"> {
  const { movie, source } = selection;
  const fileName = downloadFileName(movie, source);
  const url = movieDownloadUrl(source.url, fileName);
  const picker = (window as PickerWindow).showSaveFilePicker;
  let handle: SaveFileHandle | undefined;

  if (picker) {
    try {
      handle = await picker.call(window, { suggestedName: fileName });
    } catch (error) {
      if (isAbortError(error)) return "cancelled";
      throw error;
    }
  } else {
    // Let the browser own the large-file transfer; this avoids buffering it in app memory.
    startBrowserDownload(url, fileName);
  }

  const season = source.season ?? null;
  const episode = source.episode ?? null;
  const assetKey = `${source.quality}|${season ?? 0}|${episode ?? 0}`;
  const { data, error } = await supabase
    .from("download_items")
    .upsert(
      {
        user_id: userId,
        movie_id: movie.dbId,
        asset_key: assetKey,
        source_url: source.url,
        quality: source.quality,
        season,
        episode,
        file_name: fileName,
        status: handle ? "downloading" : "browser",
        progress: 0,
        downloaded_bytes: 0,
        total_bytes: null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,movie_id,asset_key" },
    )
    .select("id")
    .single();

  if (error) throw error;
  if (!data) throw new Error("The download could not be added to your library.");

  if (handle) {
    void streamToDevice(data.id, url, handle);
    return "device";
  }

  return "browser";
}