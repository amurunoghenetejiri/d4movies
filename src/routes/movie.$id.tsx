import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { MovieRow } from "@/components/movies/MovieRow";
import { TmdbRow } from "@/components/movies/TmdbRow";
import { useAllMovies, useMovieBySlug } from "@/lib/movies";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft, Download, Play, Share2, Star, PlayCircle,
  ThumbsUp, ThumbsDown, Flag, Trash2, Send, X,
} from "lucide-react";
import { BackButton } from "@/components/movies/BackButton";
import { CastGrid, type CastPerson } from "@/components/movies/CastLightbox";
import { useMovieSources, downloadFromUrl, QUALITY_OPTIONS, type SourceQuality } from "@/lib/movie-sources";
import { useTmdbDetail, tmdbPoster, tmdbBackdrop, useTmdbByGenre } from "@/lib/tmdb";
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
    season === "all" ? sources : sources.filter((s) => s.season === season);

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

  const download = () => {
    const url = playUrl || m.movieUrl;
    if (!url) {
      toast.error("No download link yet");
      return;
    }
    const a = document.createElement("a");
    a.href = url;
    a.setAttribute("download", `${m.title.replace(/[^\w\s-]/g, "").trim() || "movie"}.mkv`);
    a.rel = "noopener";
    a.target = "_blank";
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast.message("Opening download…");
  };

  return (
    <div className="pb-6 max-w-3xl mx-auto w-full overflow-x-hidden bg-background min-h-screen">
      {/* Full-bleed player — MovieBox style, back overlaid */}
      <div className="relative w-full bg-black aspect-video">
        <button
          type="button"
          aria-label="Back"
          onClick={() => {
            try {
              if (window.history.length > 1) window.history.back();
              else window.location.href = "/";
            } catch {
              window.location.href = "/";
            }
          }}
          className="absolute left-2 top-2 z-20 size-9 rounded-full bg-black/45 backdrop-blur-md grid place-items-center text-white border border-white/15"
        >
          <ArrowLeft className="size-4" />
        </button>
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
          <div className="relative h-full w-full">
            <img src={m.backdrop || m.poster} alt="" className="h-full w-full object-cover opacity-80" />
            <div className="absolute inset-0 grid place-items-center">
              <span className="size-12 rounded-full bg-white/90 grid place-items-center text-black shadow-lg">
                <Play className="size-5 fill-current ml-0.5" />
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="px-3 pt-3">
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
          <Button size="sm" className="rounded-full h-8 text-xs glow-emerald" onClick={download}>
            <Download className="size-3.5" /> Download
          </Button>
          <Button asChild size="sm" variant="outline" className="rounded-full h-8 text-xs">
            <Link to="/movie/$id/info" params={{ id: m.id }}>
              Full details
            </Link>
          </Button>
        </div>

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
            </div>
          </div>
        )}

        <CastSection m={m} />
      </div>

      {/* More like this = same genre from TMDB (~7) */}
      <div className="mt-5 space-y-4">
        <TmdbRow
          title="More like this"
          subtitle={m.genres[0] ? `${m.genres[0]} picks` : undefined}
          items={(genreFeed.data ?? []).filter((it) => it.id !== m.tmdbId).slice(0, 7)}
          loading={genreFeed.isLoading}
        />
        {similarLocal.length > 0 && (
          <MovieRow title="From the library" movies={similarLocal.slice(0, 7)} />
        )}
        <TmdbRow
          title="You may also like"
          subtitle="Related titles"
          items={(genreFeed.data ?? [])
            .filter((it) => it.id !== m.tmdbId)
            .slice(7, 14)}
          loading={genreFeed.isLoading}
        />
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
