import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { useAllMovies } from "@/lib/movies";
import { MovieCard } from "@/components/movies/MovieCard";
import { TmdbCard } from "@/components/movies/TmdbCard";
import { useTmdbNollywood, TMDB_ENABLED } from "@/lib/tmdb";
import { useOmdbNollywood, omdbPoster } from "@/lib/omdb";
import { useMemo } from "react";

export const Route = createFileRoute("/nollywood")({
  head: () => ({
    meta: [
      { title: "Nollywood — D4MOVIES" },
      { name: "description", content: "Nigerian Nollywood movies and series on D4MOVIES." },
    ],
  }),
  component: NollywoodPage,
});

function NollywoodPage() {
  const local = useAllMovies().filter(
    (m) =>
      m.category === "Nollywood" ||
      /nigeria|nollywood|yoruba|igbo/i.test(`${m.country} ${m.genres.join(" ")} ${m.title}`),
  );
  const tmdb = useTmdbNollywood();
  const omdb = useOmdbNollywood();
  const tmdbItems = useMemo(() => tmdb.data ?? [], [tmdb.data]);

  return (
    <AppShell>
      <PageHeader
        compact
        kicker="Nollywood"
        title="Nollywood Movies"
        subtitle="Nigerian cinema — uploaded titles and discovery."
      />

      {local.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 md:px-6 mt-4 mb-8">
          <h2 className="text-sm font-bold mb-3 text-muted-foreground uppercase tracking-wide">
            On D4MOVIES · {local.length}
          </h2>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7 gap-2.5 md:gap-4">
            {local.filter((m) => m?.id).map((m) => (
              <div key={m.dbId} className="flex justify-center">
                <MovieCard movie={m} size="sm" />
              </div>
            ))}
          </div>
        </section>
      )}

      {TMDB_ENABLED && tmdbItems.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 md:px-6 mt-4 mb-10">
          <h2 className="text-sm font-bold mb-3 text-muted-foreground uppercase tracking-wide">
            Discover more · {tmdbItems.length}
          </h2>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7 gap-2.5 md:gap-4">
            {tmdbItems.map((it) => (
              <div key={`${it.media_type}-${it.id}`} className="flex justify-center">
                <TmdbCard item={it} size="md" />
              </div>
            ))}
          </div>
        </section>
      )}

      {(omdb.data?.length ?? 0) > 0 && (
        <section className="mx-auto max-w-7xl px-4 md:px-6 mt-4 mb-16">
          <h2 className="text-sm font-bold mb-3 text-muted-foreground uppercase tracking-wide">OMDb picks</h2>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7 gap-2.5 md:gap-3">
            {(omdb.data ?? []).map((item: any) => (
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
        </section>
      )}
    </AppShell>
  );
}
