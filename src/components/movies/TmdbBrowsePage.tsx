import { useMemo } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { TmdbCard } from "@/components/movies/TmdbCard";
import { MovieCard } from "@/components/movies/MovieCard";
import { useAllMovies, type Movie } from "@/lib/movies";
import { TMDB_ENABLED, useTmdbBrowse, type TmdbBrowseMode } from "@/lib/tmdb";
import { Loader2 } from "lucide-react";

type Props = {
  kicker: string;
  title: string;
  subtitle?: string;
  mode: TmdbBrowseMode;
  genreId?: number;
  /** Local library filter (shown first) */
  localFilter?: (m: Movie) => boolean;
};

export function TmdbBrowsePage({ kicker, title, subtitle, mode, genreId, localFilter }: Props) {
  const all = useAllMovies();
  const local = useMemo(
    () => (localFilter ? all.filter(localFilter).filter((m) => m?.id && !m.isHidden) : []),
    [all, localFilter],
  );
  const browse = useTmdbBrowse(mode, genreId, 4);
  const items = useMemo(() => {
    const seen = new Set<number>();
    const out: any[] = [];
    for (const page of browse.data?.pages ?? []) {
      for (const it of page.results) {
        if (!it?.id || seen.has(it.id)) continue;
        seen.add(it.id);
        out.push(it);
      }
    }
    return out;
  }, [browse.data]);

  return (
    <AppShell>
      <PageHeader compact kicker={kicker} title={title} subtitle={subtitle} />

      {local.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 md:px-6 mt-4 mb-6">
          <h2 className="text-sm font-bold mb-3 text-muted-foreground uppercase tracking-wide">
            On D4MOVIES · {local.length}
          </h2>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7 gap-2.5 md:gap-4">
            {local.map((m) => (
              <div key={m.dbId} className="flex justify-center">
                <MovieCard movie={m} size="sm" />
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="mx-auto max-w-7xl px-4 md:px-6 mt-2 mb-20">
        {TMDB_ENABLED ? (
          <>
            <h2 className="text-sm font-bold mb-3 text-muted-foreground uppercase tracking-wide">
              Discover · {items.length}
              {browse.isFetching ? "…" : ""}
            </h2>
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7 gap-2.5 md:gap-4">
              {items.map((it) => (
                <div key={`${it.media_type || "m"}-${it.id}`} className="flex justify-center">
                  <TmdbCard item={it} size="md" />
                </div>
              ))}
            </div>
            {browse.isLoading && items.length === 0 && (
              <div className="py-16 grid place-items-center text-muted-foreground text-sm gap-2">
                <Loader2 className="size-6 animate-spin text-primary" />
                Loading titles…
              </div>
            )}
            {browse.isError && items.length === 0 && (
              <p className="text-center text-sm text-destructive py-12">Could not load catalog. Check your connection.</p>
            )}
            {!browse.isLoading && items.length === 0 && local.length === 0 && (
              <p className="text-center text-sm text-muted-foreground py-12">No titles found.</p>
            )}
            {browse.hasNextPage && (
              <div className="mt-8 flex justify-center">
                <Button
                  className="rounded-full px-8 glow-emerald"
                  disabled={browse.isFetchingNextPage}
                  onClick={() => browse.fetchNextPage()}
                >
                  {browse.isFetchingNextPage ? (
                    <>
                      <Loader2 className="size-4 animate-spin mr-2" /> Loading more…
                    </>
                  ) : (
                    "Show more"
                  )}
                </Button>
              </div>
            )}
          </>
        ) : (
          <p className="text-center text-sm text-muted-foreground py-12">
            {local.length === 0 ? "TMDB is not configured and no local titles match." : "Add a TMDB API key to discover more titles."}
          </p>
        )}
      </section>
    </AppShell>
  );
}
