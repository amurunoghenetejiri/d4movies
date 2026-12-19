import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { MovieRow } from "@/components/movies/MovieRow";
import { useAllMovies, useMovieBySlug } from "@/lib/movies";
import { Button } from "@/components/ui/button";
import {
  Bookmark, Download, Heart, Play, Share2, Star, PlayCircle,
  ThumbsUp, ThumbsDown, Flag, Trash2, Send, X,
} from "lucide-react";
import { BackButton } from "@/components/movies/BackButton";
import { CastGrid, type CastPerson } from "@/components/movies/CastLightbox";
import { useMovieSources, downloadFromUrl, QUALITY_OPTIONS, type SourceQuality } from "@/lib/movie-sources";
import { useTmdbDetail, tmdbPoster, tmdbBackdrop } from "@/lib/tmdb";
import { toast } from "sonner";
import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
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
  head: ({ params }) => ({
    meta: [
      { title: `Movie — D4TECH Movies` },
      { property: "og:url", content: `/movie/${params.id}` },
    ],
    links: [{ rel: "canonical", href: `/movie/${params.id}` }],
  }),
  component: Details,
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
      <AppShell>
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

  const related = all
    .filter(
      (x) =>
        x.id !== m.id &&
        (x.category === m.category || x.genres.some((g) => m.genres.includes(g))),
    )
    .slice(0, 12);
  const more = all
    .filter((x) => x.id !== m.id && !related.some((r) => r.id === x.id))
    .slice(0, 12);

  return (
    <AppShell>
      <MovieWatchLayout m={m} sources={sources.data ?? []} related={related} more={more} />
    </AppShell>
  );
}

function MovieWatchLayout({
  m,
  sources,
  related,
  more,
}: {
  m: import("@/lib/movies").Movie;
  sources: import("@/lib/movie-sources").MovieSource[];
  related: import("@/lib/movies").Movie[];
  more: import("@/lib/movies").Movie[];
}) {
  const [showInfo, setShowInfo] = useState(false);
  const [showTrailer, setShowTrailer] = useState(false);
  const [season, setSeason] = useState<number | "all">("all");
  const [activeUrl, setActiveUrl] = useState(() => sources[0]?.url || m.movieUrl || "");
  const playUrl = activeUrl || sources[0]?.url || m.movieUrl || "";
  const seasons = Array.from(
    new Set(sources.map((s) => s.season).filter((s): s is number => s != null && s > 0)),
  ).sort((a, b) => a - b);
  const isSeries = seasons.length > 0 || /series|drama|anime/i.test(m.category);
  const episodes =
    season === "all"
      ? sources
      : sources.filter((s) => s.season === season);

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

  const download = () => {
    const url = playUrl || m.movieUrl;
    if (!url) {
      toast.error("No download link yet");
      return;
    }
    // Force download-style navigation without leaving as "open video"
    const a = document.createElement("a");
    a.href = url;
    a.setAttribute("download", `${m.title.replace(/[^\w\s-]/g, "").trim() || "movie"}.mkv`);
    a.rel = "noopener";
    // Same-tab can still open player for cross-origin; open hidden iframe attempt then anchor
    try {
      const iframe = document.createElement("iframe");
      iframe.style.display = "none";
      iframe.src = url;
      document.body.appendChild(iframe);
      window.setTimeout(() => iframe.remove(), 2000);
    } catch {
      /* ignore */
    }
    a.target = "_blank";
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast.message("Download started — if the host blocks it, the file page will open.");
  };

  return (
    <div className="pb-24 max-w-3xl mx-auto w-full overflow-x-hidden">
      <div className="px-3 pt-2 flex items-center gap-2">
        <BackButton fallback="/" className="rounded-full gap-1 h-8 px-2 text-xs" />
      </div>

      {/* Player / poster */}
      <div className="relative mt-1 aspect-video w-full bg-black overflow-hidden">
        {playUrl ? (
          <video
            key={playUrl}
            src={playUrl}
            controls
            playsInline
            poster={m.backdrop || m.poster}
            className="h-full w-full object-contain bg-black"
          />
        ) : (
          <img src={m.backdrop || m.poster} alt="" className="h-full w-full object-cover" />
        )}
      </div>

      {/* Title + meta */}
      <div className="px-3 pt-3">
        <div className="flex items-start justify-between gap-2">
          <h1 className="text-lg font-bold leading-snug flex-1">
            <span className="text-gradient-emerald">{m.title}</span>
          </h1>
          <button
            type="button"
            onClick={() => setShowInfo((v) => !v)}
            className="shrink-0 text-xs text-primary font-medium px-2 py-1 rounded-full glass"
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
            <span>| {seasons.length} season{seasons.length > 1 ? "s" : ""}</span>
          )}
        </div>

        {showInfo && (
          <p className="mt-2 text-xs text-muted-foreground leading-relaxed">{m.description}</p>
        )}

        {/* Actions — no login required */}
        <div className="mt-3 flex flex-wrap gap-2">
          {m.trailerUrl && (
            <Button size="sm" variant="secondary" className="rounded-full h-8 text-xs" onClick={() => setShowTrailer(true)}>
              <PlayCircle className="size-3.5" /> Trailer
            </Button>
          )}
          <Button size="sm" variant="ghost" className="rounded-full h-8 text-xs" onClick={share}>
            <Share2 className="size-3.5" /> Share
          </Button>
          <Button size="sm" className="rounded-full h-8 text-xs glow-emerald" onClick={download}>
            <Download className="size-3.5" /> Download
          </Button>
        </div>

        {/* Series seasons / episodes */}
        {isSeries && sources.length > 0 && (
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
              {episodes.length === 0 && (
                <span className="text-[11px] text-muted-foreground">No episodes for this season yet.</span>
              )}
            </div>
          </div>
        )}

        {/* Cast — only people with photos from TMDB */}
        <CastSection m={m} />
      </div>

      {/* More titles — tighter */}
      <div className="mt-5 space-y-4">
        {related.length > 0 && <MovieRow title="More like this" movies={related} />}
        {more.length > 0 && <MovieRow title="You may also like" movies={more} />}
      </div>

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
