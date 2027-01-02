import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { CustomVideoPlayer } from "@/components/player/CustomVideoPlayer";
import { ExternalEmbedPlayer } from "@/components/player/ExternalEmbedPlayer";
import { MovieRow } from "@/components/movies/MovieRow";
import { TmdbRow } from "@/components/movies/TmdbRow";
import { TmdbCard } from "@/components/movies/TmdbCard";
import { useAllMovies, useMovieBySlug } from "@/lib/movies";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft, Download, Play, Share2, Star, PlayCircle,
  ThumbsUp, ThumbsDown, Flag, Trash2, Send, X,
} from "lucide-react";
import { BackButton } from "@/components/movies/BackButton";
import { CastGrid, type CastPerson } from "@/components/movies/CastLightbox";
import { useMovieSources, QUALITY_OPTIONS, type SourceQuality } from "@/lib/movie-sources";
import { movieDownloadUrl, downloadFileName } from "@/lib/download-manager";
import { toPlayableStreamUrl, preparePlayableUrl, isArchiveUrl } from "@/lib/stream-url";
import { findGuestDownload, subscribeGuestDownloads, enqueueGuestDownload } from "@/lib/guest-downloads";
import { analyseFamilySourcesForTitle } from "@/lib/admin-sources";
import { FamilyResourcesDetector } from "@/components/family/FamilyResourcesDetector";
import { FreeSourceFinder } from "@/components/movies/FreeSourceFinder";
import type { MovieSource } from "@/lib/movie-sources";
import { useTmdbDetail, tmdbPoster, tmdbBackdrop, useTmdbByGenre } from "@/lib/tmdb";
import { toast } from "sonner";
import { useState, useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import {
  useComments,
  useDeleteComment,
  useIsFavorite,
  useIsInWatchlist,
  useMovieLikes,
  useMyMovieLike,
  usePostComment,
  useQueueDownload,
  useReport,
  useSetMovieLike,
  useToggleFavorite,
  useToggleWatchlist,
} from "@/lib/user-data";

export const Route = createFileRoute("/movie/$id")({
  loader: async ({ params }) => {
    try {
      const { data } = await supabase
        .from("movies")
        .select("slug, title, description, poster, backdrop, release_year, rating, genres")
        .eq("slug", params.id)
        .maybeSingle();
      return data ?? null;
    } catch {
      return null;
    }
  },
  head: ({ params, loaderData }) => {
    const m = loaderData as {
      title?: string;
      description?: string;
      poster?: string | null;
      backdrop?: string | null;
      release_year?: number;
      rating?: number;
      genres?: string[];
    } | null;
    const site = "https://d4movies.vercel.app";
    const rawTitle = m?.title || "D4MOVIES";
    const title = m?.title ? `Watch: ${m.title} — D4MOVIES` : "Movie — D4MOVIES";
    const desc =
      (m?.description || "").replace(/\s+/g, " ").trim().slice(0, 200) ||
      "Stream and download on D4MOVIES — Stream. Discover. Enjoy.";
    // Prefer landscape backdrop for WhatsApp large preview (like MaxMovies)
    let image = m?.backdrop || m?.poster || `${site}/og-default.png`;
    if (image && image.startsWith("/")) image = `${site}${image}`;
    const url = `${site}/movie/${params.id}`;
    return {
      meta: [
        { title },
        { name: "description", content: desc },
        { property: "og:type", content: "video.other" },
        { property: "og:site_name", content: "D4MOVIES" },
        { property: "og:title", content: title },
        { property: "og:description", content: desc },
        { property: "og:url", content: url },
        { property: "og:image", content: image },
        { property: "og:image:secure_url", content: image },
        { property: "og:image:type", content: "image/jpeg" },
        { property: "og:image:width", content: "1280" },
        { property: "og:image:height", content: "720" },
        { property: "og:image:alt", content: rawTitle },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: desc },
        { name: "twitter:image", content: image },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  component: Details,
  errorComponent: ({ error }) => (
    <AppShell immersive>
      <div className="px-4 pt-16 text-center">
        <p className="text-sm text-muted-foreground">Could not open this title.</p>
        <p className="mt-1 text-xs text-red-400/80 break-all">{String((error as Error)?.message || error)}</p>
        <Link to="/" className="mt-4 inline-flex rounded-full bg-primary px-4 py-2 text-sm text-primary-foreground">
          Home
        </Link>
      </div>
    </AppShell>
  ),
});


/** Prefer DB row; fill gaps from live TMDB so posters/cast/rating never look empty after link-only publish. */
function useEnrichedMovie(m: import("@/lib/movies").Movie | undefined) {
  const tmdb = useTmdbDetail(m?.tmdbId ?? undefined, "movie");
  // retry as TV if movie detail empty and we have id
  const tmdbTv = useTmdbDetail(
    m?.tmdbId && (!tmdb.data || tmdb.isError) ? m.tmdbId : undefined,
    "tv",
  );
  const d = tmdb.data ?? tmdbTv.data;
  if (!m) return m;
  if (!d) return m;
  const isWeak = (url: string | undefined) =>
    !url ||
    url.startsWith("data:image/svg") ||
    url.includes("placeholder") ||
    url.includes("placehold") ||
    url.includes("via.placeholder") ||
    url.endsWith("/logo.png");
  const poster = !isWeak(m.poster) ? m.poster : tmdbPoster(d.poster_path, "w500");
  const backdrop = !isWeak(m.backdrop) ? m.backdrop : tmdbBackdrop(d.backdrop_path, "w1280");
  const cast =
    m.cast?.length > 0
      ? m.cast
      : (d.credits?.cast ?? []).slice(0, 20).map((c) => c.name);
  const rating = m.rating > 0 ? m.rating : Number((d as { vote_average?: number }).vote_average) || 0;
  const description = m.description?.trim() ? m.description : d.overview || m.description;
  const trailerUrl =
    m.trailerUrl ||
    (() => {
      const key = (d.videos?.results ?? []).find(
        (v) => v.site === "YouTube" && (v.type === "Trailer" || v.type === "Teaser"),
      )?.key;
      return key ? `https://www.youtube.com/watch?v=${key}` : undefined;
    })();
  return {
    ...m,
    poster,
    backdrop,
    cast,
    rating,
    description,
    trailerUrl: trailerUrl ?? m.trailerUrl,
    director:
      m.director && m.director !== "—"
        ? m.director
        : (d.credits?.crew ?? []).find((c) => c.job === "Director")?.name || m.director,
  };
}



function Details() {
  const { id } = Route.useParams();
  const raw = useMovieBySlug(id);
  const m = useEnrichedMovie(raw);
  const all = useAllMovies();
  const sources = useMovieSources(m?.dbId);

  if (!m) {
    return (
      <AppShell immersive>
        <div className="pt-24 text-center px-4">
          <p className="text-muted-foreground text-sm">
            {all.length === 0 ? "Loading…" : "Movie not found."}
          </p>
          <Button asChild className="mt-3 rounded-full" size="sm">
            <Link to="/">Home</Link>
          </Button>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell immersive>
      <MovieWatchLayout m={m} sources={sources.data ?? []} />
    </AppShell>
  );
}

function MovieWatchLayout({
  m,
  sources,
}: {
  m: import("@/lib/movies").Movie;
  sources: import("@/lib/movie-sources").MovieSource[];
}) {
  const iframeSource = sources.find((s) => (s.quality || "").toUpperCase() === "IFRAME");
  const nativeSources = sources.filter((s) => (s.quality || "").toUpperCase() !== "IFRAME");
  const [showInfo, setShowInfo] = useState(false);
  const [showTrailer, setShowTrailer] = useState(false);
  const [season, setSeason] = useState<number | "all">("all");
  const [activeUrl, setActiveUrl] = useState(() => nativeSources[0]?.url || m.movieUrl || "");
  const [showDlSheet, setShowDlSheet] = useState(false);
  const [resolvedStream, setResolvedStream] = useState("");
  const [familyStatus, setFamilyStatus] = useState("");
  const [familyBusy, setFamilyBusy] = useState(false);
  const [detectorOpen, setDetectorOpen] = useState(false);
  const [detectorProgress, setDetectorProgress] = useState(8);
  const [detectorSourceUrl, setDetectorSourceUrl] = useState("");
  const [dlSelected, setDlSelected] = useState<Record<string, boolean>>({});
  const [dlTick, setDlTick] = useState(0);
  useEffect(() => subscribeGuestDownloads(() => setDlTick((x) => x + 1)), []);
  // Always pick the correct stream when navigating between movies (More like this / You may also like)
  useEffect(() => {
    setActiveUrl(nativeSources[0]?.url || m.movieUrl || "");
    setSeason("all");
  }, [m.id, m.movieUrl, nativeSources]);
  const playUrl = (activeUrl || nativeSources[0]?.url || m.movieUrl || "").trim();
  useEffect(() => {
    let cancelled = false;
    const raw = (playUrl || "").trim();
    // Archive: use the exact URL Chrome would use (direct). Never proxy.
    if (raw && isArchiveUrl(raw)) {
      setResolvedStream(raw);
      (async () => {
        try {
          const prepared = await preparePlayableUrl(raw);
          if (!cancelled && prepared) setResolvedStream(prepared);
        } catch {
          /* keep raw */
        }
      })();
      return () => {
        cancelled = true;
      };
    }
    setResolvedStream(toPlayableStreamUrl(raw) || raw);
    if (!raw) return;
    (async () => {
      try {
        const prepared = await preparePlayableUrl(raw);
        if (cancelled || !prepared) return;
        setResolvedStream(prepared);
      } catch {
        /* keep immediate */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [playUrl]);

  // Group sources by quality for download sheet
  const qualityOptions = (() => {
    const map = new Map<string, typeof nativeSources>();
    for (const s of nativeSources) {
      const q = (s.quality || "HD").toUpperCase();
      const list = map.get(q) || [];
      list.push(s);
      map.set(q, list);
    }
    if (!map.size && m.movieUrl) {
      map.set((m.quality || "HD").toString().toUpperCase(), [{
        id: "main",
        url: m.movieUrl,
        quality: m.quality || "HD",
        label: m.quality || "HD",
        season: null,
        episode: null,
      } as any]);
    }
    return map;
  })();
  const seasonsFromSources = Array.from(
    new Set(nativeSources.map((s) => s.season).filter((s): s is number => s != null && s > 0)),
  ).sort((a, b) => a - b);
  const isSeries =
    seasonsFromSources.length > 0 ||
    /series|drama|anime|tv/i.test(m.category) ||
    /series|drama|anime|tv/i.test(m.genres.join(" "));
  // Total seasons from TMDB (show full series range even if only one is uploaded)
  const tmdbTvMeta = useTmdbDetail(
    isSeries && m.tmdbId ? m.tmdbId : undefined,
    "tv",
  );
  const tmdbSeasonCount = Number(
    (tmdbTvMeta.data as { number_of_seasons?: number } | undefined)?.number_of_seasons || 0,
  );
  const seasons =
    tmdbSeasonCount > 0
      ? Array.from({ length: tmdbSeasonCount }, (_, i) => i + 1)
      : seasonsFromSources;
  const episodes =
    season === "all" ? nativeSources : nativeSources.filter((s) => s.season === season);

  // Same-genre recommendations from TMDB (not only uploads)
  const genreId = genreNameToId(m.genres[0]) ?? 28;
  const genreFeed = useTmdbByGenre(genreId);
  const similarLocal = useAllMovies().filter(
    (x) =>
      x.id !== m.id &&
      x.genres.some((g) => m.genres.map((y) => y.toLowerCase()).includes(g.toLowerCase())),
  );

  const share = async () => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    try {
      if (navigator.share) await navigator.share({ title: m.title, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success("Link copied");
      }
    } catch {
      /* cancelled */
    }
  };

  const activeSource = nativeSources.find((s) => s.url === playUrl);
  const dlQuality = activeSource?.quality || m.quality || "HD";
  const existingDl = findGuestDownload({
    movieId: m.id,
    title: m.title,
    quality: dlQuality,
    sourceUrl: playUrl || m.movieUrl,
  });
  void dlTick; // re-render when guest downloads change

  // Probe file size for the confirm sheet (best-effort Content-Length)
  useEffect(() => {
    if (!showDlSheet) return;
    const label = document.getElementById("d4-dl-size-label");
    if (!label) return;
    const src =
      nativeSources.find((s) => dlSelected[s.id || s.url])?.url ||
      nativeSources[0]?.url ||
      m.movieUrl ||
      "";
    if (!src) {
      label.textContent = "Size: unknown";
      return;
    }
    let cancelled = false;
    label.textContent = "Size: checking…";
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    (async () => {
      try {
        const streamUrl = src.includes("r2.dev")
          ? `/api/movie-download?url=${encodeURIComponent(src)}&filename=probe.mp4`
          : src;
        const res = await fetch(streamUrl, { method: "HEAD", signal: ctrl.signal, mode: "cors" });
        const len = Number(res.headers.get("content-length") || 0);
        if (cancelled) return;
        if (len > 0) {
          const mb = len / (1024 * 1024);
          label.textContent = mb >= 1024 ? `Size: ${(mb / 1024).toFixed(2)} GB` : `Size: ${mb.toFixed(0)} MB`;
        } else {
          label.textContent = "Size: unknown";
        }
      } catch {
        if (!cancelled) label.textContent = "Size: unknown";
      }
    })();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [showDlSheet, dlSelected, nativeSources, m.movieUrl]);

  const download = () => {
    const hasAny = nativeSources.length > 0 || !!m.movieUrl;
    if (!hasAny) {
      void runFamilyAnalyse("download");
      return;
    }
    // Pre-select current quality / episode
    const initial: Record<string, boolean> = {};
    for (const s of nativeSources) {
      const key = s.id || s.url;
      if (s.url === playUrl) initial[key] = true;
    }
    if (!nativeSources.length && m.movieUrl) initial["main"] = true;
    setDlSelected(Object.keys(initial).length ? initial : {});
    setShowDlSheet(true);
  };

  const confirmDownloads = () => {
    const picked = nativeSources.filter((s) => dlSelected[s.id || s.url]);
    const list =
      picked.length > 0
        ? picked
        : m.movieUrl && dlSelected["main"]
          ? [{ id: "main", url: m.movieUrl, quality: m.quality || "HD", label: "Main", season: null, episode: null } as any]
          : [];
    if (!list.length) {
      toast.error("Select at least one quality or episode");
      return;
    }
    for (const s of list) {
      enqueueGuestDownload({
        title:
          s.season != null && s.episode != null
            ? `${m.title} S${String(s.season).padStart(2, "0")}E${String(s.episode).padStart(2, "0")}`
            : m.title,
        poster: m.poster,
        year: m.year,
        quality: s.quality || m.quality || "HD",
        sourceUrl: s.url,
        movieId: m.id,
      });
    }
    setShowDlSheet(false);
    toast.success(list.length > 1 ? `Queued ${list.length} downloads` : "Download started");
    // Stay on movie page — progress shows on the Download button; use View download to open the list
  };




  const runFamilyAnalyse = async (mode: "play" | "download") => {
    setFamilyBusy(true);
    setDetectorOpen(true);
    setDetectorProgress(8);
    setFamilyStatus("Searching family sources…");
    setDetectorSourceUrl("");
    try {
      const hit = await analyseFamilySourcesForTitle(m.title, (e) => {
        if (e.type === "start") {
          setFamilyStatus("Resources Detector");
          setDetectorProgress(10);
        }
        if (e.type === "analysing") {
          setFamilyStatus(`Analysing from ${e.source.baseUrl}`);
          setDetectorSourceUrl(e.source.baseUrl);
          setDetectorProgress(15 + Math.round((e.index / Math.max(1, e.total)) * 70));
        }
        if (e.type === "hit") {
          setFamilyStatus(`Loading from ${e.source.name}…`);
          setDetectorSourceUrl(e.source.baseUrl);
          setDetectorProgress(92);
        }
        if (e.type === "source_empty") {
          setFamilyStatus(`No match on ${e.source.name}…`);
        }
        if (e.type === "done") {
          setDetectorProgress(e.found ? 100 : 100);
        }
      });
      if (!hit?.mediaUrl) {
        toast.error("No video found on your family sources for this title");
        setDetectorOpen(false);
        setFamilyStatus("");
        return;
      }
      if (mode === "download") {
        enqueueGuestDownload({
          title: hit.title || m.title,
          sourceUrl: hit.mediaUrl,
          quality: m.quality || "HD",
          poster: hit.poster || m.poster,
          movieId: m.id,
        });
        toast.success(`Loading from ${hit.sourceName} — download started`);
        setDetectorOpen(false);
        return;
      }
      const playSrc = toPlayableStreamUrl(hit.mediaUrl) || hit.mediaUrl;
      setResolvedStream(playSrc);
      toast.success(`Playing from ${hit.sourceName}`);
      setDetectorOpen(false);
      setFamilyStatus(`Playing from ${hit.sourceName}`);
      setTimeout(() => setFamilyStatus(""), 2000);
    } catch (e: any) {
      toast.error(e?.message || "Family analyse failed");
      setDetectorOpen(false);
      setFamilyStatus("");
    } finally {
      setFamilyBusy(false);
    }
  };

  const playFromFamily = () => { void runFamilyAnalyse("play"); };

  return (
    <div className="pb-6 w-full overflow-x-hidden bg-background min-h-screen">
      {/* Sticky player stays at top; no spacer = no black gap */}
      <FamilyResourcesDetector
        open={detectorOpen}
        title={m.title}
        statusLine={familyStatus}
        progress={detectorProgress}
        sourceUrl={detectorSourceUrl}
        onClose={() => {
          if (!familyBusy) setDetectorOpen(false);
        }}
      />
      {(familyBusy || familyStatus) && !detectorOpen && (
        <div className="fixed top-[max(3.5rem,env(safe-area-inset-top))] left-0 right-0 z-[60] flex justify-center pointer-events-none px-3">
          <div className="rounded-full bg-black/80 border border-white/15 px-4 py-2 text-xs sm:text-sm text-white shadow-lg backdrop-blur-md max-w-[92vw] truncate">
            {familyStatus || "Loading from family source…"}
          </div>
        </div>
      )}
      {iframeSource ? (
        <ExternalEmbedPlayer src={iframeSource.url} title={m.title} provider={iframeSource.label} />
      ) : (
      <CustomVideoPlayer
        key={`${m.id}-${resolvedStream || playUrl}`}
        sticky
        src={resolvedStream || toPlayableStreamUrl(playUrl) || playUrl || ""}
        poster={m.backdrop || m.poster}
        title={m.title}
        episodeLabel={
          (() => {
            const ep = nativeSources.find((s) => s.url === playUrl);
            if (!ep) return undefined;
            const code =
              ep.season != null && ep.episode != null
                ? `S${String(ep.season).padStart(2, "0")}E${String(ep.episode).padStart(2, "0")}`
                : "";
            // Avoid "S01E01 · S01E01 · HD" when label already has the code
            const extra = (ep.label || ep.quality || "").trim();
            if (code && extra) {
              const cleaned = extra.replace(/S\d{1,2}\s*E\d{1,2}/gi, "").replace(/^[·\-\s]+|[·\-\s]+$/g, "").trim();
              return cleaned ? `${code} · ${cleaned}` : code;
            }
            return code || extra || undefined;
          })()
        }
        storageKey={m.id ? `d4_resume_${m.id}_${playUrl?.slice(-24) || ""}` : undefined}
        subtitleUrl={(m as any).subtitleUrl || null}
        hasPrevEpisode={
          (() => {
            const list = season === "all" ? nativeSources : nativeSources.filter((s) => s.season === season);
            const idx = list.findIndex((s) => s.url === playUrl);
            return idx > 0;
          })()
        }
        hasNextEpisode={
          (() => {
            const list = season === "all" ? nativeSources : nativeSources.filter((s) => s.season === season);
            const idx = list.findIndex((s) => s.url === playUrl);
            return idx >= 0 && idx < list.length - 1;
          })()
        }
        onPrevEpisode={() => {
          const list = season === "all" ? sources : sources.filter((s) => s.season === season);
          const idx = list.findIndex((s) => s.url === playUrl);
          if (idx > 0) {
            setActiveUrl(list[idx - 1].url);
            toast.message(list[idx - 1].label || list[idx - 1].quality || "Previous episode");
          }
        }}
        onNextEpisode={() => {
          const list = season === "all" ? sources : sources.filter((s) => s.season === season);
          const idx = list.findIndex((s) => s.url === playUrl);
          if (idx >= 0 && idx < list.length - 1) {
            setActiveUrl(list[idx + 1].url);
            toast.message(list[idx + 1].label || list[idx + 1].quality || "Next episode");
          }
        }}
        onBack={() => {
          try {
            if (window.history.length > 1) window.history.back();
            else window.location.href = "/";
          } catch {
            window.location.href = "/";
          }
        }}
      />
      )}

      <div className="px-3 pt-3 max-w-5xl mx-auto w-full">
        <div className="flex items-start justify-between gap-2">
          <h1 className="text-lg font-bold leading-snug flex-1">
            <span className="text-gradient-emerald">{m.title}</span>
          </h1>
          <button
            type="button"
            onClick={() => setShowInfo((v) => !v)}
            className="shrink-0 text-xs text-primary font-medium px-2.5 py-1 rounded-full glass"
          >
            Info {showInfo ? "▴" : "›"}
          </button>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
          {m.rating > 0 && (
            <span className="inline-flex items-center gap-0.5 text-foreground">
              <Star className="size-3 fill-gold text-gold" /> {m.rating}
            </span>
          )}
          <span>{m.year}</span>
          {m.country && <span>| {m.country}</span>}
          {m.genres[0] && <span>| {m.genres[0]}</span>}
          {isSeries && seasons.length > 0 && (
            <span>
              | {seasons.length} season{seasons.length > 1 ? "s" : ""}
            </span>
          )}
        </div>

        {showInfo && (
          <p className="mt-2 text-xs text-muted-foreground leading-relaxed">{m.description}</p>
        )}

        <div className="mt-3 flex flex-wrap gap-2">
          {m.trailerUrl && (
            <Button size="sm" variant="secondary" className="rounded-full h-8 text-xs" onClick={() => setShowTrailer(true)}>
              <PlayCircle className="size-3.5" /> Trailer
            </Button>
          )}
          <Button size="sm" variant="ghost" className="rounded-full h-8 text-xs" onClick={share}>
            <Share2 className="size-3.5" /> Share
          </Button>
          {!(playUrl || m.movieUrl) && (
            <Button
              size="sm"
              className="rounded-full h-8 text-xs glow-emerald"
              disabled={familyBusy}
              onClick={playFromFamily}
            >
              <PlayCircle className="size-3.5" />
              {familyBusy ? "Loading…" : "Play from family sources"}
            </Button>
          )}
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              className={`rounded-full h-8 text-xs min-w-[7.5rem] ${
                existingDl?.status === "ready"
                  ? "bg-white/10 text-primary border border-primary/40"
                  : existingDl?.status === "downloading" || existingDl?.status === "queued"
                    ? "bg-black/40 border border-primary/40 text-primary"
                    : "glow-emerald"
              }`}
              disabled={familyBusy && !(nativeSources.length > 0 || m.movieUrl)}
              onClick={download}
            >
              {(existingDl?.status === "downloading" || existingDl?.status === "queued") ? (
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="relative size-5 shrink-0 grid place-items-center"
                    aria-hidden
                  >
                    <svg className="size-5 -rotate-90" viewBox="0 0 36 36">
                      <circle cx="18" cy="18" r="15" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="3" />
                      <circle
                        cx="18"
                        cy="18"
                        r="15"
                        fill="none"
                        stroke="#00e676"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeDasharray={`${Math.max(2, Math.min(100, existingDl?.progress ?? 0)) * 0.942}, 100`}
                      />
                    </svg>
                    <span className="absolute text-[8px] font-bold tabular-nums">{Math.round(existingDl?.progress ?? 0)}</span>
                  </span>
                  <span>{Math.round(existingDl?.progress ?? 0)}%</span>
                </span>
              ) : (
                <>
                  <Download className="size-3.5" />
                  {familyBusy && !(nativeSources.length > 0 || m.movieUrl)
                    ? (familyStatus || "Loading…")
                    : existingDl?.status === "ready"
                      ? "Downloaded"
                      : existingDl?.status === "paused" || existingDl?.status === "error"
                        ? "Resume"
                        : "Download"}
                </>
              )}
            </Button>
            {(existingDl?.status === "downloading" ||
              existingDl?.status === "queued" ||
              existingDl?.status === "ready" ||
              existingDl?.status === "paused") && (
              <Link
                to="/downloads"
                className="text-[11px] font-medium text-primary underline-offset-2 hover:underline whitespace-nowrap"
              >
                View download
              </Link>
            )}
          </div>
        </div>

        {!isSeries && !playUrl && !iframeSource && !nativeSources.length && (
          <FreeSourceFinder
            title={m.title}
            onPlay={(url) => {
              setActiveUrl(url);
              setResolvedStream(toPlayableStreamUrl(url) || url);
              setFamilyStatus("Playing from an openly licensed source");
              toast.success("Free source selected");
              setTimeout(() => setFamilyStatus(""), 3000);
            }}
          />
        )}

        {isSeries && nativeSources.length > 0 && (
          <div className="mt-4">
            <div className="text-xs font-semibold mb-2">Episodes</div>
            <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              <button
                type="button"
                onClick={() => setSeason("all")}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium ${
                  season === "all" ? "bg-primary text-primary-foreground" : "glass"
                }`}
              >
                All
              </button>
              {seasons.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSeason(s)}
                  className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium ${
                    season === s ? "bg-primary text-primary-foreground" : "glass"
                  }`}
                >
                  {String(s).padStart(2, "0")}
                </button>
              ))}
            </div>
            <div className="mt-2 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
              {episodes.map((ep) => (
                <button
                  key={ep.id}
                  type="button"
                  onClick={() => {
                    setActiveUrl(ep.url);
                    toast.message(ep.label || ep.quality);
                  }}
                  className={`shrink-0 rounded-lg px-3 py-2 text-xs min-w-[3.25rem] text-center ${
                    playUrl === ep.url ? "bg-primary text-primary-foreground" : "glass hover:bg-white/10"
                  }`}
                >
                  {ep.episode != null ? String(ep.episode).padStart(2, "0") : ep.quality}
                </button>
              ))}
            </div>
          </div>
        )}

        <CastSection m={m} />
      </div>

            <div className="mt-5 px-3 space-y-5">
        <TmdbRow
          title="More like this"
          subtitle={m.genres[0] ? `${m.genres[0]} picks` : undefined}
          items={(genreFeed.data ?? []).filter((it) => it.id !== m.tmdbId).slice(0, 10)}
          loading={genreFeed.isLoading}
        />
        {/* Same card size as More like this */}
        <TmdbRow
          title="You may also like"
          subtitle="More picks for you"
          items={(genreFeed.data ?? []).filter((it) => it.id !== m.tmdbId).slice(10, 24)}
          loading={genreFeed.isLoading}
        />
      </div>

      
      {showDlSheet && (
        <div className="fixed inset-0 z-[90] bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setShowDlSheet(false)}>
          <div
            className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-[#121212] border border-white/10 p-4 max-h-[80vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-semibold text-base">Confirm download</h3>
              <button type="button" className="text-sm text-muted-foreground" onClick={() => setShowDlSheet(false)}>Close</button>
            </div>
            <div className="mb-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
              <div className="text-sm font-semibold text-white leading-snug">{m.title}</div>
              <div className="mt-1 flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                <span className="rounded-md bg-primary/15 px-2 py-0.5 font-semibold text-primary">
                  {nativeSources.find((s) => dlSelected[s.id || s.url])?.quality || m.quality || "HD"}
                </span>
                {m.year ? <span>{m.year}</span> : null}
                <span id="d4-dl-size-label">Size: checking…</span>
              </div>
            </div>
            {nativeSources.length > 1 ? (
              <>
                <p className="text-xs text-muted-foreground mb-2">Choose qualities / episodes to download together.</p>
                <div className="flex gap-2 mb-2">
                  <button
                    type="button"
                    className="text-xs rounded-full px-3 py-1 bg-primary/20 text-primary"
                    onClick={() => {
                      const all: Record<string, boolean> = {};
                      nativeSources.forEach((s) => { all[s.id || s.url] = true; });
                      setDlSelected(all);
                    }}
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    className="text-xs rounded-full px-3 py-1 bg-white/10"
                    onClick={() => setDlSelected({})}
                  >
                    Clear
                  </button>
                </div>
                <ul className="space-y-1.5">
                  {nativeSources.map((s) => {
                    const key = s.id || s.url;
                    const label =
                      s.season != null && s.episode != null
                        ? `S${String(s.season).padStart(2, "0")}E${String(s.episode).padStart(2, "0")} · ${s.quality || "HD"}`
                        : `${s.quality || s.label || "HD"}`;
                    return (
                      <li key={key}>
                        <label className="flex items-center gap-3 rounded-xl border border-white/10 px-3 py-2.5 cursor-pointer hover:bg-white/5">
                          <input
                            type="checkbox"
                            checked={!!dlSelected[key]}
                            onChange={(e) => setDlSelected((prev) => ({ ...prev, [key]: e.target.checked }))}
                            className="size-4 accent-primary"
                          />
                          <span className="flex-1 text-sm font-medium">{label}</span>
                          <span className="text-[10px] text-muted-foreground uppercase">{s.quality || "HD"}</span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : (
              <div className="rounded-xl border border-white/10 px-3 py-2.5 text-sm">
                <div className="font-medium">
                  {(nativeSources[0]?.quality || m.quality || "HD").toString()}
                  {nativeSources[0]?.label ? ` · ${nativeSources[0].label}` : ""}
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">Single file download for this title.</p>
              </div>
            )}
            {m.subtitleUrl && (
              <p className="mt-3 text-[11px] text-muted-foreground">Subtitles available on stream · file download includes video source only</p>
            )}
            <button
              type="button"
              className="mt-4 w-full rounded-full bg-primary py-2.5 text-sm font-semibold text-primary-foreground"
              onClick={() => {
                // Ensure single-file case is selected
                if (nativeSources.length <= 1) {
                  if (nativeSources[0]) {
                    const key = nativeSources[0].id || nativeSources[0].url;
                    setDlSelected({ [key]: true });
                    // confirm after state update — call with explicit selection
                    enqueueGuestDownload({
                      title: m.title,
                      poster: m.poster,
                      year: m.year,
                      quality: nativeSources[0].quality || m.quality || "HD",
                      sourceUrl: nativeSources[0].url,
                      movieId: m.id,
                    });
                    setShowDlSheet(false);
                    toast.success("Download started");
                    return;
                  }
                  if (m.movieUrl) {
                    enqueueGuestDownload({
                      title: m.title,
                      poster: m.poster,
                      year: m.year,
                      quality: m.quality || "HD",
                      sourceUrl: m.movieUrl,
                      movieId: m.id,
                    });
                    setShowDlSheet(false);
                    toast.success("Download started");
                    return;
                  }
                }
                confirmDownloads();
              }}
            >
              Download
            </button>
          </div>
        </div>
      )}

      {showTrailer && m.trailerUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-3"
          onClick={() => setShowTrailer(false)}
        >
          <div className="w-full max-w-3xl aspect-video" onClick={(e) => e.stopPropagation()}>
            <iframe
              title="Trailer"
              src={toTrailerEmbedSrc(m.trailerUrl)}
              className="h-full w-full rounded-xl"
              allow="autoplay; encrypted-media"
              allowFullScreen
            />
          </div>
        </div>
      )}
    </div>
  );
}

function genreNameToId(name?: string): number | undefined {
  if (!name) return undefined;
  const map: Record<string, number> = {
    action: 28,
    adventure: 12,
    animation: 16,
    comedy: 35,
    crime: 80,
    documentary: 99,
    drama: 18,
    family: 10751,
    fantasy: 14,
    history: 36,
    horror: 27,
    music: 10402,
    mystery: 9648,
    romance: 10749,
    "science fiction": 878,
    "sci-fi": 878,
    thriller: 53,
    war: 10752,
    western: 37,
  };
  return map[name.toLowerCase()];
}

function CastSection({ m }: { m: import("@/lib/movies").Movie }) {
  const tmdb = useTmdbDetail(m.tmdbId ?? undefined, "movie");
  const tmdbTv = useTmdbDetail(m.tmdbId && !tmdb.data ? m.tmdbId : undefined, "tv");
  const people = (tmdb.data?.credits?.cast ?? tmdbTv.data?.credits?.cast ?? [])
    .filter((c) => c.profile_path)
    .slice(0, 14)
    .map((c) => ({
      id: c.id,
      name: c.name,
      character: c.character,
      profile_path: c.profile_path,
    }));
  if (!people.length) return null;
  return (
    <div className="mt-4">
      <div className="text-xs font-semibold mb-2">Cast</div>
      <CastGrid people={people} />
    </div>
  );
}

function toTrailerEmbedSrc(url: string): string {
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    if (host === "youtu.be") {
      const id = u.pathname.replace(/^\//, "").split("/")[0];
      if (id) return `https://www.youtube.com/embed/${id}?autoplay=1&playsinline=1&rel=0`;
    }
    if (host.includes("youtube.com")) {
      const id = u.searchParams.get("v");
      if (id) return `https://www.youtube.com/embed/${id}?autoplay=1&playsinline=1&rel=0`;
    }
  } catch {
    /* ignore */
  }
  return url;
}
