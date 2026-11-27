import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { useAllMovies } from "@/lib/movies";
import { useOmdbAnime, omdbPoster } from "@/lib/omdb";
import { MovieCard } from "@/components/movies/MovieCard";

export const Route = createFileRoute("/anime")({
  head: () => ({ meta: [{ title: "Anime — D4TECH Movies" }] }),
  component: AnimePage,
});

function AnimePage() {
  const local = useAllMovies().filter((m) => m.category === "Anime");
  const omdb = useOmdbAnime();

  return (
    <AppShell>
      <PageHeader kicker="Anime" title="Anime" subtitle="From Tokyo to the world — local catalog plus OMDb." />
      {local.length > 0 && (
        <div className="mx-auto max-w-7xl px-4 md:px-6 mt-6">
          <h2 className="text-sm font-bold mb-3 text-muted-foreground uppercase tracking-wide">On D4 Movies</h2>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {local.map((m) => (
              <MovieCard key={m.dbId} m={m} size="sm" />
            ))}
          </div>
        </div>
      )}
      <div className="mx-auto max-w-7xl px-4 md:px-6 mt-8 mb-16">
        <h2 className="text-sm font-bold mb-3 text-muted-foreground uppercase tracking-wide">
          From OMDb {omdb.isLoading ? "· loading…" : omdb.data?.length ? `· ${omdb.data.length}` : ""}
        </h2>
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7 gap-2.5 md:gap-3">
          {(omdb.data ?? []).map((item) => (
            <Link
              key={item.imdbID}
              to="/omdb/$id"
              params={{ id: item.imdbID }}
              className="group relative block hover-lift"
            >
              <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-border/60 bg-muted">
                <img
                  src={omdbPoster(item.Poster)}
                  alt={item.Title}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
                <div className="absolute bottom-0 inset-x-0 p-2">
                  <h3 className="text-[11px] md:text-sm font-semibold line-clamp-2">{item.Title}</h3>
                  <p className="text-[10px] text-muted-foreground">{item.Year}</p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
