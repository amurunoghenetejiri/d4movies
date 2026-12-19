import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { BackButton } from "@/components/movies/BackButton";
import { TmdbRow } from "@/components/movies/TmdbRow";
import { CastGrid } from "@/components/movies/CastLightbox";
import { useMovieBySlug } from "@/lib/movies";
import { Button } from "@/components/ui/button";
import { Play, Star } from "lucide-react";
import { useTmdbDetail, tmdbProfile, useTmdbByGenre } from "@/lib/tmdb";

export const Route = createFileRoute("/movie/$id/info")({
  component: MovieInfoPage,
});

function MovieInfoPage() {
  const { id } = Route.useParams();
  const m = useMovieBySlug(id);
  const tmdb = useTmdbDetail(m?.tmdbId ?? undefined, "movie");
  const tmdbTv = useTmdbDetail(m?.tmdbId && !tmdb.data ? m.tmdbId : undefined, "tv");
  const d = tmdb.data ?? tmdbTv.data;

  const genreName = m?.genres?.[0];
  const genreMap: Record<string, number> = {
    Action: 28,
    Adventure: 12,
    Animation: 16,
    Comedy: 35,
    Drama: 18,
    Horror: 27,
    Romance: 10749,
    Fantasy: 14,
    Thriller: 53,
    Crime: 80,
    Family: 10751,
    Mystery: 9648,
  };
  const genreId = (genreName && genreMap[genreName]) || 28;
  const genreFeed = useTmdbByGenre(genreId);

  if (!m) {
    return (
      <AppShell>
        <div className="px-4 pt-6 text-center text-sm text-muted-foreground">Movie not found.</div>
      </AppShell>
    );
  }

  const people = (d?.credits?.cast ?? [])
    .filter((c) => c.profile_path)
    .slice(0, 16)
    .map((c) => ({
      id: c.id,
      name: c.name,
      character: c.character,
      profile_path: c.profile_path,
    }));
  const crew = (d?.credits?.crew ?? [])
    .filter((c) => ["Director", "Writer", "Producer"].includes(c.job) && c.profile_path)
    .slice(0, 8);

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto px-3 pb-24">
        <div className="pt-2">
          <BackButton fallback="/" />
        </div>

        <div className="mt-3 flex gap-3">
          <img
            src={m.poster}
            alt=""
            className="w-28 sm:w-32 rounded-xl object-cover aspect-[2/3] shrink-0 ring-1 ring-white/10"
          />
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold text-gradient-emerald leading-tight">{m.title}</h1>
            <div className="mt-1.5 flex flex-wrap gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
              {m.rating > 0 && (
                <span className="inline-flex items-center gap-0.5 text-foreground">
                  <Star className="size-3 fill-gold text-gold" /> {m.rating}
                </span>
              )}
              <span>{m.year}</span>
              {m.runtime && <span>{m.runtime}</span>}
              {m.genres.map((g) => (
                <span key={g}>• {g}</span>
              ))}
            </div>
            {m.director && m.director !== "—" && (
              <p className="mt-2 text-xs text-muted-foreground">
                Director: <span className="text-foreground">{m.director}</span>
              </p>
            )}
            <div className="mt-3">
              <Button asChild size="sm" className="rounded-full h-9 px-4 glow-emerald">
                <Link to="/movie/$id" params={{ id: m.id }}>
                  <Play className="size-3.5 fill-current" /> Stream
                </Link>
              </Button>
            </div>
          </div>
        </div>

        <p className="mt-4 text-sm text-muted-foreground leading-relaxed">{m.description}</p>

        {(m.country || m.language) && (
          <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
            {m.country && (
              <div className="glass rounded-xl p-3">
                <div className="text-muted-foreground text-[10px] uppercase tracking-wide">Country</div>
                <div className="mt-0.5 font-medium">{m.country}</div>
              </div>
            )}
            {m.language && (
              <div className="glass rounded-xl p-3">
                <div className="text-muted-foreground text-[10px] uppercase tracking-wide">Language</div>
                <div className="mt-0.5 font-medium">{m.language}</div>
              </div>
            )}
          </div>
        )}

        {people.length > 0 && (
          <div className="mt-5">
            <h2 className="text-sm font-semibold mb-2">Cast</h2>
            <CastGrid people={people} />
          </div>
        )}

        {crew.length > 0 && (
          <div className="mt-5">
            <h2 className="text-sm font-semibold mb-2">Crew</h2>
            <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1">
              {crew.map((c) => (
                <div key={`${c.id}-${c.job}`} className="shrink-0 w-16 text-center">
                  <img
                    src={tmdbProfile(c.profile_path)}
                    alt=""
                    className="size-14 rounded-full object-cover mx-auto ring-1 ring-white/10"
                  />
                  <div className="mt-1 text-[10px] font-medium line-clamp-2">{c.name}</div>
                  <div className="text-[9px] text-muted-foreground">{c.job}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-6 space-y-4">
          <TmdbRow
            title="More like this"
            subtitle={genreName}
            items={(genreFeed.data ?? []).filter((it) => it.id !== m.tmdbId).slice(0, 7)}
            loading={genreFeed.isLoading}
          />
        </div>
      </div>
    </AppShell>
  );
}
