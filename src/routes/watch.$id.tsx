import { toPlayableStreamUrl } from "@/lib/stream-url";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { CustomVideoPlayer } from "@/components/player/CustomVideoPlayer";
import { useAllMovies, useMovieBySlug } from "@/lib/movies";
import { useMovieSources } from "@/lib/movie-sources";
import { MovieRow } from "@/components/movies/MovieRow";
import { getGuestBlobUrl, getPlayableGuestUrl, listGuestDownloads } from "@/lib/guest-downloads";
import { useMemo, useState, useEffect } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export const Route = createFileRoute("/watch/$id")({
  head: () => ({
    meta: [
      { title: `Watch — D4MOVIES` },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: WatchPage,
});

function WatchPage() {
  const { id } = Route.useParams();
  const m = useMovieBySlug(id === "play" ? "__none__" : id);
  const all = useAllMovies();
  const sourcesQ = useMovieSources(m?.dbId);
  const search =
    typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const directUrl = search?.get("url") || "";
  const qualityQ = search?.get("q") || "";
  const titleQ = search?.get("title") || "";
  const blobId = search?.get("blob") || search?.get("guestId") || "";
  const playlistIds = (search?.get("playlist") || "").split(",").filter(Boolean);
  const partialPct = search?.get("partial") || "";

  const [blobUrl, setBlobUrl] = useState<string>("");
  const [blobReady, setBlobReady] = useState(!blobId);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (blobId) {
        setBlobReady(false);
        // Retry a few times — IDB rehydrate may still be running
        let u = "";
        for (let i = 0; i < 10; i++) {
          u = (await getPlayableGuestUrl(blobId)) || getGuestBlobUrl(blobId) || "";
          if (u) break;
          await new Promise((r) => setTimeout(r, 250));
        }
        if (!cancelled) {
          setBlobUrl(u);
          setBlobReady(true);
        }
        return;
      }
      if (directUrl.startsWith("blob:")) {
        if (!cancelled) {
          setBlobUrl(directUrl);
          setBlobReady(true);
        }
      } else {
        if (!cancelled) setBlobReady(true);
      }
    })();
    return () => { cancelled = true; };
  }, [blobId, directUrl]);

  const playUrl = useMemo(() => {
    if (blobUrl) return blobUrl;
    if (directUrl) return directUrl;
    const list = sourcesQ.data ?? [];
    if (qualityQ && list.length) {
      const hit = list.find((s) => s.quality.toLowerCase() === qualityQ.toLowerCase());
      if (hit?.url) return hit.url;
    }
    if (list[0]?.url) return list[0].url;
    return m?.movieUrl || "";
  }, [blobUrl, directUrl, qualityQ, sourcesQ.data, m?.movieUrl]);

  const episodes = useMemo(() => {
    const list = sourcesQ.data ?? [];
    // Prefer season/episode labelled sources; else all sources as "parts"
    const eps = list.filter((s) => s.season != null || s.episode != null);
    return eps.length ? eps : list;
  }, [sourcesQ.data]);

  const [activeUrl, setActiveUrl] = useState<string | null>(null);
  const stream = activeUrl || playUrl;

  // Downloaded playlist navigation
  const downloaded = useMemo(() => {
    if (!playlistIds.length) return [];
    const allDl = listGuestDownloads().filter((d) => d.status === "ready");
    return playlistIds
      .map((pid) => allDl.find((d) => d.id === pid))
      .filter(Boolean) as ReturnType<typeof listGuestDownloads>;
  }, [playlistIds, blobId, stream]);

  const dlIndex = downloaded.findIndex((d) => d.id === blobId || d.sourceUrl === directUrl);
  const goDownload = (dir: -1 | 1) => {
    if (dlIndex < 0) return;
    const next = downloaded[dlIndex + dir];
    if (!next) return;
    const params = new URLSearchParams();
    const blob = getGuestBlobUrl(next.id);
    if (blob) params.set("blob", next.id);
    else params.set("url", next.sourceUrl);
    params.set("title", next.title);
    params.set("playlist", playlistIds.join(","));
    const target = next.movieId || "play";
    window.location.href = `/watch/${target}?${params.toString()}`;
  };

  // Episode next/prev
  const epIndex = episodes.findIndex((e) => e.url === stream);
  const goEpisode = (dir: -1 | 1) => {
    const next = episodes[epIndex + dir];
    if (next?.url) setActiveUrl(next.url);
  };

  const related = useMemo(() => {
    if (!m) return [];
    const g = new Set(m.genres.map((x) => x.toLowerCase()));
    return all
      .filter(
        (x) =>
          x.id !== m.id &&
          !x.isHidden &&
          (x.category === m.category || x.genres.some((gg) => g.has(gg.toLowerCase()))),
      )
      .slice(0, 16);
  }, [all, m]);

  if (blobId && !blobReady) {
    return (
      <AppShell>
        <div className="px-4 pt-20 text-center text-muted-foreground text-sm">Preparing offline playback…</div>
      </AppShell>
    );
  }
  if (!m && !directUrl && !blobUrl) {
    return (
      <AppShell>
        <div className="px-4 pt-20 text-center text-muted-foreground">
          {blobId
            ? "Offline file not found. Open Downloads and try Play again after more has downloaded."
            : "Title not found."}{" "}
          <Link to="/downloads" className="text-primary">
            Downloads
          </Link>
        </div>
      </AppShell>
    );
  }

  const showEpNav = episodes.length > 1;
  const showDlNav = downloaded.length > 1;

  return (
    <div className="min-h-screen bg-background w-full">
      <CustomVideoPlayer
        sticky={false}
        src={toPlayableStreamUrl(stream) || stream || ""}
        poster={m?.backdrop || m?.poster || downloaded.find((d) => d.id === blobId)?.poster}
        title={`${m?.title || titleQ || "Movie"}${partialPct ? ` · ${partialPct}% available` : ""}`}
        episodeLabel={
          episodes.length && epIndex >= 0
            ? (() => {
                const ep = episodes[epIndex];
                if (ep?.season != null)
                  return `S${ep.season}${ep.episode != null ? `E${String(ep.episode).padStart(2, "0")}` : ""}`;
                return ep?.quality || undefined;
              })()
            : undefined
        }
        storageKey={m?.id ? `d4_resume_${m.id}` : `d4_resume_url_${(stream || "").slice(-32)}`}
        subtitleUrl={(m as any)?.subtitleUrl || null}
        onBack={() => {
          try {
            if (window.history.length > 1) window.history.back();
            else window.location.href = m ? `/movie/${m.id}` : "/downloads";
          } catch {
            window.location.href = "/";
          }
        }}
        className="!max-h-[56vh] md:!max-h-[72vh] lg:!max-h-[78vh] !aspect-video w-full"
      />

      {/* Next / Previous for series or downloaded list */}
      {(showEpNav || showDlNav) && (
        <div className="max-w-6xl mx-auto w-full px-3 sm:px-4 pt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={showEpNav ? epIndex <= 0 : dlIndex <= 0}
            onClick={() => (showEpNav ? goEpisode(-1) : goDownload(-1))}
            className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold disabled:opacity-30"
          >
            <ChevronLeft className="size-4" /> Previous
          </button>
          <span className="text-[11px] text-muted-foreground tabular-nums">
            {showEpNav
              ? `${Math.max(1, epIndex + 1)} / ${episodes.length}`
              : `${Math.max(1, dlIndex + 1)} / ${downloaded.length}`}
          </span>
          <button
            type="button"
            disabled={showEpNav ? epIndex >= episodes.length - 1 : dlIndex >= downloaded.length - 1}
            onClick={() => (showEpNav ? goEpisode(1) : goDownload(1))}
            className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold disabled:opacity-30"
          >
            Next <ChevronRight className="size-4" />
          </button>
        </div>
      )}

      <div className="max-w-6xl mx-auto w-full px-3 sm:px-4 py-4 pb-24 space-y-6">
        <div>
          <h1 className="text-xl md:text-2xl font-bold">
            <span className="text-gradient-emerald">{m?.title || titleQ || "Now playing"}</span>
          </h1>
          {m && (
            <>
              <p className="text-sm text-muted-foreground mt-1">
                {m.year} · {m.quality} · {m.runtime}
                {m.rating ? ` · ★ ${m.rating}` : ""}
              </p>
              {m.description && (
                <p className="text-sm text-muted-foreground mt-2 line-clamp-4">{m.description}</p>
              )}
              <Link to="/movie/$id" params={{ id: m.id }} className="text-xs text-primary mt-2 inline-block">
                Full details →
              </Link>
            </>
          )}
        </div>

        {episodes.length > 1 && (
          <div>
            <h2 className="font-semibold mb-2">Episodes</h2>
            <div className="flex flex-wrap gap-2">
              {episodes.map((ep, i) => {
                const label =
                  ep.season != null
                    ? `S${ep.season}${ep.episode != null ? `E${String(ep.episode).padStart(2, "0")}` : ""}`
                    : ep.quality || `Part ${i + 1}`;
                const active = stream === ep.url;
                return (
                  <button
                    key={ep.id || `${ep.url}-${i}`}
                    type="button"
                    onClick={() => setActiveUrl(ep.url)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold border ${
                      active
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-white/5 border-white/10 text-muted-foreground"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {downloaded.length > 1 && (
          <div>
            <h2 className="font-semibold mb-2">Your downloads</h2>
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
              {downloaded.map((d) => {
                const active = d.id === blobId || d.sourceUrl === stream;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      const params = new URLSearchParams();
                      const blob = getGuestBlobUrl(d.id);
                      if (blob) params.set("blob", d.id);
                      else params.set("url", d.sourceUrl);
                      params.set("title", d.title);
                      params.set("playlist", playlistIds.join(","));
                      window.location.href = `/watch/${d.movieId || "play"}?${params.toString()}`;
                    }}
                    className={`shrink-0 w-24 text-left ${active ? "opacity-100" : "opacity-70"}`}
                  >
                    <div className="aspect-[2/3] rounded-lg overflow-hidden bg-muted border border-white/10">
                      {d.poster ? (
                        <img src={d.poster} alt="" className="w-full h-full object-cover" />
                      ) : null}
                    </div>
                    <div className="text-[10px] mt-1 truncate font-medium">{d.title}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {related.length > 0 && <MovieRow title="Related" movies={related} />}
      </div>
    </div>
  );
}
