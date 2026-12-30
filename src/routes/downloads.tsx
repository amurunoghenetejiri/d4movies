import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import {
  Download, Trash2, Loader2, Pause, Play, MoreVertical,
  Info, ExternalLink, Star,
} from "lucide-react";
import {
    listGuestDownloads,
  removeGuestDownload,
  subscribeGuestDownloads,
  enqueueGuestDownload,
  pauseGuestDownload,
  resumeGuestDownload,
  getGuestBlobUrl,
  getPlayableGuestUrl,
  type GuestDownload,
} from "@/lib/guest-downloads";
import { isBrowserOffline } from "@/components/offline/OfflineProvider";
import { toast } from "sonner";
import { useAllMovies } from "@/lib/movies";

function formatBytes(n: number) {
  if (!n || n <= 0) return "0 B";
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
function formatSpeed(bps: number) {
  if (!bps || bps <= 0) return "0 B/s";
  if (bps < 1024) return `${Math.round(bps)} B/s`;
  if (bps < 1024 * 1024) return `${(bps / 1024).toFixed(1)} KB/s`;
  return `${(bps / (1024 * 1024)).toFixed(2)} MB/s`;
}

function formatEta(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "—";
  if (seconds < 60) return `~${Math.round(seconds)}s`;
  if (seconds < 3600) return `~${Math.floor(seconds / 60)}m ${Math.round(seconds % 60)}s`;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `~${h}h ${m}m`;
}

/** Play local/partial blob offline-first; never put blob: URLs in the query string. */
async function playGuestItem(item: GuestDownload, readyIds: string[]) {
  const offline = isBrowserOffline();
  // Wait for IDB / memory blob (partial downloads must play from disk cache)
  let url: string | null = null;
  for (let i = 0; i < 8; i++) {
    url = await getPlayableGuestUrl(item.id);
    if (url) break;
    await new Promise((r) => setTimeout(r, 150));
  }

  const hasLocalData = !!url || item.downloadedBytes >= 80_000 || item.progress >= 2;

  if (hasLocalData) {
    if (!url) {
      toast.error("Downloaded data is still saving — wait a second and tap Play again.");
      return;
    }
    const params = new URLSearchParams({
      guestId: item.id,
      blob: item.id,
      title: item.title,
    });
    if (item.progress > 0 && item.progress < 100) {
      params.set("partial", String(Math.round(item.progress)));
    }
    const playlist = readyIds.filter(Boolean).join(",");
    if (playlist) params.set("playlist", playlist);
    // Only guestId — watch page loads blob from IDB (survives offline + reload)
    window.location.href = `/watch/play?${params.toString()}`;
    return;
  }

  if (offline) {
    toast.error("Need a bit more downloaded before offline play.");
    return;
  }
  // Online only: fall back to network stream if nothing local yet
  if (item.movieId) {
    const q = new URLSearchParams({ url: item.sourceUrl });
    window.location.href = `/watch/${item.movieId}?${q.toString()}`;
  } else {
    window.location.href = `/watch/play?url=${encodeURIComponent(item.sourceUrl)}&title=${encodeURIComponent(item.title)}`;
  }
}


/** Keep one entry per title+quality — prefer ready > downloading > others */
function dedupeDownloads(items: GuestDownload[]): GuestDownload[] {
  const rank = (s: GuestDownload["status"]) =>
    s === "ready" ? 0 : s === "downloading" ? 1 : s === "queued" ? 2 : s === "paused" ? 3 : 4;
  const map = new Map<string, GuestDownload>();
  for (const d of items) {
    const key = `${(d.movieId || d.title).toLowerCase()}|${(d.quality || "HD").toLowerCase()}`;
    const prev = map.get(key);
    if (!prev || rank(d.status) < rank(prev.status)) map.set(key, d);
  }
  return [...map.values()].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}


type Search = {
  start?: string;
  title?: string;
  url?: string;
  poster?: string;
  year?: string;
  quality?: string;
  movieId?: string;
};

export const Route = createFileRoute("/downloads")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    start: typeof s.start === "string" ? s.start : undefined,
    title: typeof s.title === "string" ? s.title : undefined,
    url: typeof s.url === "string" ? s.url : undefined,
    poster: typeof s.poster === "string" ? s.poster : undefined,
    year: typeof s.year === "string" ? s.year : undefined,
    quality: typeof s.quality === "string" ? s.quality : undefined,
    movieId: typeof s.movieId === "string" ? s.movieId : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Downloads — D4MOVIES" },
      { name: "description", content: "Manage downloads with live progress — no account required." },
    ],
  }),
  component: Downloads,
});

function startFromPayload(payload: {
  title?: string;
  url?: string;
  poster?: string;
  year?: string;
  quality?: string;
  movieId?: string;
}) {
  if (!payload.url || !payload.title) return false;
  enqueueGuestDownload({
    title: payload.title,
    sourceUrl: payload.url,
    poster: payload.poster,
    year: payload.year ? Number(payload.year) : null,
    quality: payload.quality || "HD",
    movieId: payload.movieId,
  });
  toast.success("Download started");
  return true;
}

type Tab = "all" | "downloading" | "completed";

function Downloads() {
  const search = Route.useSearch();
  const [items, setItems] = useState<GuestDownload[]>([]);
  const [tab, setTab] = useState<Tab>(() => {
    try {
      const t = new URLSearchParams(window.location.search).get("tab");
      if (t === "downloading" || t === "completed" || t === "all") return t;
    } catch { /* ignore */ }
    return "downloading";
  });
  const [menuId, setMenuId] = useState<string | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const allMovies = useAllMovies();

  useEffect(() => {
    const refresh = () => setItems(dedupeDownloads(listGuestDownloads()));
    refresh();
    return subscribeGuestDownloads(refresh);
  }, []);

  useEffect(() => {
    let started = false;
    if (search.start === "1" && search.url && search.title) {
      started = startFromPayload(search);
    }
    if (!started) {
      try {
        const raw = sessionStorage.getItem("d4_pending_download");
        if (raw) {
          const payload = JSON.parse(raw);
          sessionStorage.removeItem("d4_pending_download");
          startFromPayload(payload);
        }
      } catch {
        /* ignore */
      }
    }
    if (search.start === "1") window.history.replaceState({}, "", "/downloads");
  }, [search.start, search.url, search.title, search.poster, search.year, search.quality]);

  const filtered = useMemo(() => {
    if (tab === "downloading") {
      return items.filter((i) => i.status === "downloading" || i.status === "queued" || i.status === "paused" || i.status === "error");
    }
    if (tab === "completed") return items.filter((i) => i.status === "ready");
    return items;
  }, [items, tab]);

  // Rotating recommendations — exclude already downloading / completed
  const interested = useMemo(() => {
    const busy = new Set(
      items.flatMap((d) => {
        const keys = [d.title.toLowerCase()];
        if (d.movieId) keys.push(d.movieId);
        return keys;
      }),
    );
    const bucket = Math.floor(Date.now() / (1000 * 60 * 20));
    const pool = allMovies.filter(
      (m) =>
        m.poster &&
        !m.isHidden &&
        m.movieUrl &&
        !busy.has(m.id) &&
        !busy.has(m.title.toLowerCase()),
    );
    if (!pool.length) return [];
    const start = (bucket * 11) % Math.max(1, pool.length);
    const out = [];
    for (let i = 0; i < 8 && i < pool.length; i++) out.push(pool[(start + i) % pool.length]);
    return out;
  }, [allMovies, items]);

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-6xl px-3 sm:px-4 pb-28 pt-14">
        {/* Compact header + segment tabs */}
        <div className="mb-2 pt-1">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h1 className="text-lg font-bold text-white tracking-tight">Downloads</h1>
            {selectMode ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="text-[11px] font-medium text-primary"
                  onClick={() => {
                    const ids = filtered.map((i) => i.id);
                    setSelectedIds(new Set(ids));
                  }}
                >
                  Select all
                </button>
                <button
                  type="button"
                  className="text-[11px] text-muted-foreground"
                  onClick={() => {
                    setSelectMode(false);
                    setSelectedIds(new Set());
                  }}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="text-[11px] text-muted-foreground"
                onClick={() => setSelectMode(true)}
              >
                Select
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-0.5 p-0.5 rounded-lg bg-white/[0.06] border border-white/10">
            {(
              [
                ["downloading", "Downloading"],
                ["completed", "Downloaded"],
                ["all", "All"],
              ] as const
            ).map(([id, label]) => {
              const count =
                id === "all"
                  ? items.length
                  : id === "downloading"
                    ? items.filter((i) => i.status === "downloading" || i.status === "queued" || i.status === "paused" || i.status === "error").length
                    : items.filter((i) => i.status === "ready").length;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`rounded-md py-1.5 text-xs font-semibold transition ${
                    tab === id
                      ? "bg-primary text-primary-foreground shadow"
                      : "text-muted-foreground"
                  }`}
                >
                  {label}
                  <span className={`ml-1 tabular-nums ${tab === id ? "opacity-90" : "opacity-50"}`}>{count}</span>
                </button>
              );
            })}
          </div>
          {selectMode && selectedIds.size > 0 && (
            <div className="mt-2 flex gap-2">
              <button
                type="button"
                className="flex-1 rounded-full bg-white/10 py-2 text-xs font-semibold"
                onClick={() => {
                  void (async () => {
                    for (const id of selectedIds) {
                      const it = items.find((x) => x.id === id);
                      if (!it || it.status !== "ready") continue;
                      const url = await getPlayableGuestUrl(it.id);
                      if (!url) continue;
                      const a = document.createElement("a");
                      a.href = url;
                      a.download = it.fileName || `${it.title}.mp4`;
                      document.body.appendChild(a);
                      a.click();
                      a.remove();
                    }
                    toast.success("Saving to phone…");
                  })();
                }}
              >
                Save to phone
              </button>
              <button
                type="button"
                className="flex-1 rounded-full bg-red-500/20 text-red-300 py-2 text-xs font-semibold"
                onClick={() => {
                  for (const id of selectedIds) removeGuestDownload(id);
                  setSelectedIds(new Set());
                  setSelectMode(false);
                  toast.message("Deleted");
                }}
              >
                Delete
              </button>
            </div>
          )}
        </div>

        {/* List */}
        <div className="space-y-1.5">
          {filtered.length === 0 && (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-10 text-center text-muted-foreground">
              <Download className="mx-auto size-10 opacity-40 mb-3" />
              <p className="font-medium text-foreground">No downloads here</p>
              <p className="text-sm mt-1">Open a movie and tap Download to start.</p>
              <Button asChild className="mt-4 rounded-full glow-emerald">
                <Link to="/">Browse movies</Link>
              </Button>
            </div>
          )}

          {filtered.map((it) => (
            <DownloadCard
              key={it.id}
              item={it}
              menuOpen={menuId === it.id}
              onMenu={() => setMenuId(menuId === it.id ? null : it.id)}
              onCloseMenu={() => setMenuId(null)}
              selectMode={selectMode}
              selected={selectedIds.has(it.id)}
              onToggleSelect={() => {
                setSelectedIds((prev) => {
                  const n = new Set(prev);
                  if (n.has(it.id)) n.delete(it.id);
                  else n.add(it.id);
                  return n;
                });
              }}
              onLongPress={() => {
                setSelectMode(true);
                setSelectedIds((prev) => new Set(prev).add(it.id));
              }}
            />
          ))}
        </div>

        {/* Interested in */}
        {interested.length > 0 && (
          <div className="mt-8">
            <div className="flex items-center gap-2 mb-3">
              <Star className="size-5 text-gold fill-gold" />
              <div>
                <h2 className="font-semibold text-white">Interested in</h2>
                <p className="text-xs text-muted-foreground">You might also like these movies</p>
              </div>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2 sm:gap-3">
              {interested.map((m) => (
                <div key={m.id} className="rounded-2xl overflow-hidden border border-white/10 bg-white/[0.03]">
                  <Link to="/movie/$id" params={{ id: m.id }} className="block">
                    <div className="relative aspect-[2/3] bg-muted">
                      <img src={m.poster} alt={m.title} className="absolute inset-0 w-full h-full object-cover" />
                    </div>
                    <div className="p-1.5 sm:p-2 pb-0">
                      <div className="font-semibold text-[11px] sm:text-sm truncate leading-tight text-white">{m.title}</div>
                      <div className="flex items-center gap-1 text-[10px] text-muted-foreground mt-0.5">
                        <span>{m.year}</span>
                        <Star className="size-2.5 text-gold fill-gold" />
                        <span>{m.rating?.toFixed?.(1) ?? m.rating}</span>
                      </div>
                    </div>
                  </Link>
                  <div className="p-1.5 sm:p-2 pt-1.5">
                    <Button
                      size="sm"
                      className="w-full rounded-full h-7 text-[10px] sm:text-xs glow-emerald"
                      disabled={!m.movieUrl}
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (!m.movieUrl) {
                          toast.error("No download link for this title");
                          return;
                        }
                        enqueueGuestDownload({
                          title: m.title,
                          sourceUrl: m.movieUrl,
                          poster: m.poster,
                          year: m.year,
                          quality: m.quality,
                          movieId: m.id,
                        });
                        toast.success("Download started");
                      }}
                    >
                      <Download className="size-3.5" /> Download
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

function DownloadCard({
  item,
  menuOpen,
  onMenu,
  onCloseMenu,
  selectMode,
  selected,
  onToggleSelect,
  onLongPress,
}: {
  item: GuestDownload;
  menuOpen: boolean;
  onMenu: () => void;
  onCloseMenu: () => void;
  selectMode?: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
  onLongPress?: () => void;
}) {
  const pct = Math.max(0, Math.min(100, item.progress));
  const remaining =
    item.totalBytes && item.speedBps > 0
      ? Math.max(0, (item.totalBytes - item.downloadedBytes) / item.speedBps)
      : null;
  const active = item.status === "downloading" || item.status === "queued" || item.status === "paused";
  const readyList = listGuestDownloads().filter((d) => d.status === "ready").map((d) => d.id);

  const longTimer = { current: 0 as any };
  return (
    <div
      className={`relative rounded-lg border p-1.5 sm:p-2 flex gap-2 ${
        selected ? "border-primary/50 bg-primary/10" : "border-white/10 bg-white/[0.04]"
      }`}
      onPointerDown={() => {
        longTimer.current = window.setTimeout(() => onLongPress?.(), 450);
      }}
      onPointerUp={() => clearTimeout(longTimer.current)}
      onPointerLeave={() => clearTimeout(longTimer.current)}
      onClick={() => {
        if (selectMode) onToggleSelect?.();
      }}
    >
      {/* Poster with play-while-download */}
      <div className="relative w-[56px] h-[80px] sm:w-[72px] sm:h-[100px] rounded-lg sm:rounded-xl overflow-hidden bg-muted shrink-0">
        {item.poster ? (
          <img src={item.poster} alt="" className="w-full h-full object-cover" />
        ) : null}
        <button
          type="button"
          className="absolute inset-0 grid place-items-center bg-black/35"
          onClick={() => {
            const ready = listGuestDownloads().filter((d) => d.status === "ready");
            void playGuestItem(item, readyList);
          }}
        >
          <span className="size-9 rounded-full bg-black/55 border border-white/30 grid place-items-center text-white">
            <Play className="size-4 fill-current ml-0.5" />
          </span>
        </button>
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <div className="font-semibold text-white truncate">{item.title}</div>
            <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px]">
              {item.year != null && (
                <span className="text-muted-foreground">{item.year}</span>
              )}
              <span className="rounded px-1.5 py-0.5 bg-primary/20 text-primary font-bold text-[10px]">
                {item.quality}
              </span>
              <span className="text-muted-foreground">
                {item.totalBytes != null
                  ? formatBytes(item.totalBytes)
                  : item.downloadedBytes
                    ? formatBytes(item.downloadedBytes)
                    : "—"}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <span className="text-lg font-bold text-primary tabular-nums">{pct}%</span>
            <button type="button" onClick={onMenu} className="p-1.5 text-muted-foreground" aria-label="Menu">
              <MoreVertical className="size-4" />
            </button>
          </div>
        </div>

        {/* Progress */}
        <div className="mt-2.5 h-2 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full transition-all"
            style={{
              width: `${pct}%`,
              background: "linear-gradient(90deg, #00e676, #ffd54f)",
            }}
          />
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1.5">
            {item.status === "downloading" && <Loader2 className="size-3 animate-spin text-primary" />}
            {item.status === "paused" && <Pause className="size-3 text-primary" />}
            <span className="capitalize">
              {item.status === "error"
                ? item.error || "Error"
                : item.status === "ready"
                  ? "Completed"
                  : item.status === "paused"
                    ? "Paused"
                    : item.status === "queued"
                      ? "Queued"
                      : "Downloading…"}
            </span>
            {item.status === "downloading" && item.speedBps > 0 && (
              <span className="text-primary font-medium">{formatSpeed(item.speedBps)}</span>
            )}
          </span>
          {remaining != null && item.status === "downloading" && item.speedBps > 0 && (
            <span>{formatEta(remaining)} Left</span>
          )}
        </div>

        {/* Quick pause/resume */}
        {active && (
          <div className="mt-2 flex gap-2">
            {item.status === "downloading" || item.status === "queued" ? (
              <button
                type="button"
                onClick={() => pauseGuestDownload(item.id)}
                className="size-9 rounded-full border border-primary/40 text-primary grid place-items-center"
                aria-label="Pause"
              >
                <Pause className="size-4 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => resumeGuestDownload(item.id)}
                className="size-9 rounded-full border border-primary/40 text-primary grid place-items-center"
                aria-label="Resume"
              >
                <Play className="size-4 fill-current ml-0.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Context menu */}
      {menuOpen && (
        <>
          <button type="button" className="fixed inset-0 z-40" aria-label="Close menu" onClick={onCloseMenu} />
          <div className="absolute right-2 top-12 z-50 w-56 rounded-2xl border border-white/10 bg-[#121212] shadow-2xl py-1.5 text-sm overflow-hidden">
            {item.status === "downloading" || item.status === "queued" ? (
              <MenuItem
                icon={<Pause className="size-4" />}
                label="Pause Download"
                onClick={() => {
                  pauseGuestDownload(item.id);
                  onCloseMenu();
                }}
              />
            ) : item.status === "paused" || item.status === "error" ? (
              <MenuItem
                icon={<Play className="size-4" />}
                label="Resume Download"
                onClick={() => {
                  resumeGuestDownload(item.id);
                  onCloseMenu();
                }}
              />
            ) : null}
            <MenuItem
              icon={<Play className="size-4 text-primary" />}
              label={item.status === "ready" ? "Play offline" : "Play downloaded portion"}
              onClick={() => {
                void playGuestItem(item, readyList);
                onCloseMenu();
              }}
            />
            <MenuItem
              icon={<Download className="size-4 text-primary" />}
              label="Save to Phone"
              onClick={() => {
                const name = item.fileName?.replace(/\.mkv$/i, ".mp4") || `${item.title || "movie"}.mp4`;
                const blobUrl = getGuestBlobUrl(item.id);
                const a = document.createElement("a");
                a.rel = "noopener";
                a.download = name.endsWith(".mp4") || name.endsWith(".webm") || name.endsWith(".m4v")
                  ? name
                  : `${name.replace(/\.[^.]+$/, "")}.mp4`;
                if (blobUrl) {
                  a.href = blobUrl;
                  a.type = "video/mp4";
                } else {
                  // Fall back to proxy / source so the phone still gets a file
                  const q = new URLSearchParams({
                    url: item.sourceUrl,
                    filename: a.download,
                  });
                  a.href = `/api/movie-download?${q.toString()}`;
                }
                document.body.appendChild(a);
                a.click();
                a.remove();
                toast.success("Saving to phone…");
                onCloseMenu();
              }}
            />
            {item.movieId && (
              <MenuItem
                icon={<Info className="size-4" />}
                label="Movie Page"
                onClick={() => {
                  window.location.href = `/movie/${item.movieId}`;
                  onCloseMenu();
                }}
              />
            )}
            <MenuItem
              icon={<Trash2 className="size-4 text-red-400" />}
              label="Remove"
              danger
              onClick={() => {
                removeGuestDownload(item.id);
                onCloseMenu();
              }}
            />
          </div>
        </>
      )}
    </div>
  );
}

function MenuItem({
  icon,
  label,
  onClick,
  danger,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-white/5 ${
        danger ? "text-red-400" : "text-white/90"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
