import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { useAllMovies } from "@/lib/movies";
import { MovieCard } from "@/components/movies/MovieCard";
import { TmdbCard } from "@/components/movies/TmdbCard";
import { useTmdbAnime, TMDB_ENABLED } from "@/lib/tmdb";
import { useMemo } from "react";

export const Route = createFileRoute("/anime")({
  head: () => ({
    meta: [
      { title: "Anime — D4MOVIES" },
      { name: "description", content: "Japanese anime series and films — Solo Leveling, Attack on Titan, Bleach, My Hero Academia and more." },
    ],
  }),
  component: AnimePage,
});

function AnimePage() {
  const local = useAllMovies().filter(
    (m) =>
      m.category === "Anime" ||
      /\banime\b/i.test(m.genres.join(" ")) ||
      /japan/i.test(m.country || "") && /animation/i.test(m.genres.join(" ")),
  );
  const tmdb = useTmdbAnime(4);
  const tmdbItems = useMemo(() => tmdb.data ?? [], [tmdb.data]);

  return (
    <AppShell>
      <PageHeader
        compact
        kicker="Anime"
        title="Japanese Anime"
        subtitle="Popular series and films — Solo Leveling, Attack on Titan, Bleach, My Hero Academia, and more."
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

      {TMDB_ENABLED && (
        <section className="mx-auto max-w-7xl px-4 md:px-6 mt-4 mb-16">
          <h2 className="text-sm font-bold mb-3 text-muted-foreground uppercase tracking-wide">
            Discover anime · {tmdbItems.length || (tmdb.isLoading ? "…" : 0)}
          </h2>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7 gap-2.5 md:gap-4">
            {tmdbItems.map((it) => (
              <div key={`${it.media_type}-${it.id}`} className="flex justify-center">
                <TmdbCard item={it} size="md" />
              </div>
            ))}
          </div>
          {tmdb.isLoading && (
            <p className="text-center text-xs text-muted-foreground mt-4">Loading anime…</p>
          )}
          {tmdb.isError && (
            <p className="text-center text-xs text-destructive mt-4">Could not load anime catalog.</p>
          )}
        </section>
      )}

      {!tmdb.isLoading && local.length === 0 && tmdbItems.length === 0 && (
        <p className="text-center text-sm text-muted-foreground py-12">No anime titles yet.</p>
      )}
    </AppShell>
  );
}
