import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, Play, Star, X } from "lucide-react";
import { useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { tmdbBackdrop, tmdbPoster, tmdbYouTubeKey, useTmdbDetail, TMDB_ENABLED } from "@/lib/tmdb";
import { PLACEHOLDER_PORTRAIT } from "@/lib/placeholders";
import { toast } from "sonner";

export const Route = createFileRoute("/tmdb/$id")({
  validateSearch: (s: Record<string, unknown>) => ({
    type: s.type === "tv" || s.type === "movie" ? (s.type as "tv" | "movie") : undefined,
  }),
  head: ({ params }) => ({
    meta: [
      { title: `Details — D4MOVIES` },
      { property: "og:url", content: `/tmdb/${params.id}` },
    ],
  }),
  component: TmdbDetailPage,
});

function TmdbDetailPage() {
  const { id } = Route.useParams();
  const search = Route.useSearch();
  const mediaType = search.type === "tv" ? "tv" : "movie";
  const q = useTmdbDetail(id, mediaType);
  const [ytId, setYtId] = useState<string | null>(null);
  const [loadingPlay, setLoadingPlay] = useState(false);
  const [showPlayer, setShowPlayer] = useState(false);

  if (!TMDB_ENABLED) {
    return (
      <AppShell>
        <div className="mx-auto max-w-2xl px-4 pt-40 text-center">
          <h1 className="text-2xl font-bold text-gradient-emerald">TMDb not configured</h1>
          <p className="mt-2 text-muted-foreground">
            Add a <code className="text-primary">VITE_TMDB_API_KEY</code> secret to unlock the full library.
          </p>
          <Link
            to="/"
            className="mt-6 inline-flex items-center rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground"
          >
            Back home
          </Link>
        </div>
      </AppShell>
    );
  }
  if (q.isLoading)
    return (
      <AppShell>
        <div className="pt-40 text-center text-muted-foreground">Loading…</div>
      </AppShell>
    );
  if (q.error || !q.data)
    return (
      <AppShell>
        <div className="pt-40 text-center text-muted-foreground">Not found.</div>
      </AppShell>
    );

  const d = q.data;
  const displayTitle = (d as any).title || (d as any).name || "Untitled";
  const trailerKey = tmdbYouTubeKey(d);
  const cast = d.credits?.cast?.slice(0, 12) ?? [];
  const director = d.credits?.crew?.find((c) => c.job === "Director")?.name;
  const year = ((d as any).release_date || (d as any).first_air_date || "").slice(0, 4);
  const runtime = (d as any).runtime
    ? `${Math.floor((d as any).runtime / 60)}h ${(d as any).runtime % 60}m`
    : (d as any).episode_run_time?.[0]
      ? `~${(d as any).episode_run_time[0]}m/ep`
      : null;
  const genres = (d.genres || []).map((g: any) => g.name).slice(0, 3);
  const isNollywood =
    (d as any).origin_country?.includes?.("NG") ||
    genres.some((g: string) => /drama/i.test(g)) ||
    /nigeria|nollywood/i.test((d as any).overview || "");

  const playYoutube = async () => {
    setLoadingPlay(true);
    try {
      // Prefer TMDB trailer key; then search YouTube for title (Nollywood full / official)
      if (trailerKey) {
        setYtId(trailerKey);
        setShowPlayer(true);
        return;
      }
      const queries = [
        `${displayTitle} ${year} full movie`,
        `${displayTitle} Nollywood full movie`,
        `${displayTitle} full movie`,
        `${displayTitle} official`,
      ];
      for (const searchQ of queries) {
        const res = await fetch(
          `/api/youtube?type=search&q=${encodeURIComponent(searchQ)}`,
        );
        if (!res.ok) continue;
        const data = (await res.json()) as { items?: { id: string; title: string }[] };
        const first = data.items?.[0];
        if (first?.id) {
          setYtId(first.id);
          setShowPlayer(true);
          return;
        }
      }
      toast.error("No playable YouTube video found for this title");
    } catch {
      toast.error("Could not load YouTube video");
    } finally {
      setLoadingPlay(false);
    }
  };

  return (
    <AppShell>
      <div className="relative">
        <div className="absolute inset-0 h-[70vh] overflow-hidden">
          <img
            src={tmdbBackdrop(d.backdrop_path)}
            alt=""
            className="h-full w-full object-cover opacity-40"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-background/60 to-background" />
        </div>

        <div className="relative pt-24 md:pt-32 px-4 md:px-8 max-w-5xl mx-auto pb-24">
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-4"
          >
            <ArrowLeft className="size-4" /> Back
          </Link>

          <div className="flex flex-col sm:flex-row gap-5">
            <img
              src={tmdbPoster(d.poster_path)}
              alt={displayTitle}
              className="w-40 sm:w-48 rounded-2xl shadow-2xl border border-white/10 object-cover aspect-[2/3] shrink-0"
            />
            <div className="flex-1 min-w-0">
              <h1 className="text-2xl sm:text-3xl font-bold text-gradient-emerald leading-tight">
                {displayTitle}
              </h1>
              <div className="mt-3 flex flex-wrap gap-2">
                {(d as any).vote_average > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-xs">
                    <Star className="size-3 fill-amber-400 text-amber-400" />
                    {Number((d as any).vote_average).toFixed(1)}
                  </span>
                )}
                {year && (
                  <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs">{year}</span>
                )}
                {runtime && (
                  <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs">{runtime}</span>
                )}
                {genres.map((g: string) => (
                  <span key={g} className="rounded-full bg-white/10 px-2.5 py-1 text-xs">
                    {g}
                  </span>
                ))}
              </div>
              <p className="mt-4 text-sm text-muted-foreground leading-relaxed">
                {(d as any).overview}
              </p>
              {director && (
                <p className="mt-3 text-sm text-muted-foreground">
                  Director: <span className="text-foreground">{director}</span>
                </p>
              )}
              {(d as any).origin_country?.[0] && (
                <p className="text-sm text-muted-foreground">
                  Country:{" "}
                  <span className="text-foreground">{(d as any).origin_country.join(", ")}</span>
                </p>
              )}

              <div className="mt-5 flex flex-wrap gap-2">
                <Button
                  size="lg"
                  className="rounded-full glow-emerald"
                  disabled={loadingPlay}
                  onClick={() => void playYoutube()}
                >
                  <Play className="size-4 fill-current mr-1" />
                  {loadingPlay ? "Loading…" : "Play"}
                </Button>
                {trailerKey && (
                  <Button
                    size="lg"
                    variant="secondary"
                    className="rounded-full"
                    onClick={() => {
                      setYtId(trailerKey);
                      setShowPlayer(true);
                    }}
                  >
                    Trailer
                  </Button>
                )}
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                {isNollywood
                  ? "Streams via YouTube when available. Full-file download needs an uploaded source on D4MOVIES."
                  : "Play uses YouTube (trailer or matching upload). Upload your own file on D4MOVIES for offline download."}
              </p>
            </div>
          </div>

          {cast.length > 0 && (
            <section className="mt-10">
              <h2 className="text-lg font-bold mb-3">Cast</h2>
              <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
                {cast.map((c, i) => (
                  <div key={i} className="w-28 shrink-0 text-center">
                    <img
                      src={
                        c.profile_path
                          ? `https://image.tmdb.org/t/p/w185${c.profile_path}`
                          : PLACEHOLDER_PORTRAIT
                      }
                      alt={c.name}
                      className="w-28 h-36 object-cover rounded-xl border border-border/50"
                    />
                    <div className="mt-1 text-xs font-semibold truncate">{c.name}</div>
                    <div className="text-[10px] text-muted-foreground truncate">{c.character}</div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      {showPlayer && ytId && (
        <div className="fixed inset-0 z-[80] bg-black/95 flex flex-col">
          <div className="flex items-center justify-between px-3 py-2 border-b border-white/10">
            <span className="text-sm font-medium truncate px-2">{displayTitle}</span>
            <button
              type="button"
              className="p-2 rounded-full hover:bg-white/10"
              onClick={() => {
                setShowPlayer(false);
                setYtId(null);
              }}
              aria-label="Close"
            >
              <X className="size-5" />
            </button>
          </div>
          <div className="flex-1 flex items-center justify-center p-2">
            <div className="w-full max-w-5xl aspect-video">
              <iframe
                title={displayTitle}
                src={`https://www.youtube.com/embed/${ytId}?autoplay=1&playsinline=1&rel=0`}
                className="w-full h-full rounded-xl"
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
