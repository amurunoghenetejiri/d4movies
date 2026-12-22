import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { MovieCard } from "@/components/movies/MovieCard";
import { TmdbCard } from "@/components/movies/TmdbCard";
import { useAllMovies, useUploadedByTmdb } from "@/lib/movies";
import { useTmdbInfiniteDiscover, TMDB_ENABLED } from "@/lib/tmdb";
import { Search, Play } from "lucide-react";
import { ARCHIVE_MOVIES } from "@/lib/archive-movies";

export const Route = createFileRoute("/movies")({
  head: () => ({
    meta: [
      { title: "All Movies — D4MOVIES" },
      { name: "description", content: "Browse every uploaded movie and series on D4MOVIES, plus curated trailers." },
      { property: "og:title", content: "All Movies — D4MOVIES" },
      { property: "og:description", content: "Uploaded movies and series, plus trailers, in one premium feed." },
    ],
  }),
  component: MoviesPage,
  errorComponent: ({ error }) => (
    <AppShell>
      <div className="px-4 pt-10 text-center">
        <p className="text-sm text-muted-foreground">Could not load movies.</p>
        <p className="mt-1 text-xs text-red-400/80 break-all">{String((error as Error)?.message || error)}</p>
        <Link to="/" className="mt-4 inline-flex rounded-full bg-primary px-4 py-2 text-sm text-primary-foreground">Home</Link>
      </div>
    </AppShell>
  ),
});

function MoviesPage() {
  const uploaded = useAllMovies();
  const uploadedByTmdb = useUploadedByTmdb();
  const tmdb = useTmdbInfiniteDiscover();
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim().toLowerCase()), 150);
    return () => clearTimeout(t);
  }, [query]);

  const filteredUploaded = useMemo(() => {
    const list = uploaded.filter((m) => !m.isHidden);
    if (!debounced) return list;
    return list.filter((m) =>
      [m.title, m.originalTitle, ...(m.genres ?? []), ...(m.cast ?? [])]
        .filter(Boolean)
        .some((s) => (s as string).toLowerCase().includes(debounced)),
    );
  }, [uploaded, debounced]);

  const filteredArchive = useMemo(() => {
    if (!debounced) return ARCHIVE_MOVIES;
    const q = debounced.toLowerCase();
    return ARCHIVE_MOVIES.filter(
      (m) => m.title.toLowerCase().includes(q) || m.description.toLowerCase().includes(q),
    );
  }, [debounced]);

  const tmdbItems = useMemo(() => {
    const pages = tmdb.data?.pages ?? [];
    const seen = new Set<number>();
    const out = [] as { id: number; title: string; poster_path: string | null; vote_average: number; release_date?: string; overview: string; backdrop_path: string | null }[];
    for (const p of pages) {
      for (const it of (p?.results as any[]) || []) {
        if (!it || it.id == null) continue;
        if (seen.has(it.id)) continue;
        try {
          if (uploadedByTmdb.has(it.id)) continue;
        } catch { /* ignore */ }
        seen.add(it.id);
        out.push({ ...it, media_type: it.media_type || "movie" });
      }
    }
    if (!debounced) return out;
    return out.filter((it) => (it.title ?? "").toLowerCase().includes(debounced));
  }, [tmdb.data, uploadedByTmdb, debounced]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && tmdb.hasNextPage && !tmdb.isFetchingNextPage) {
        tmdb.fetchNextPage();
      }
    }, { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [tmdb]);

  return (
    <AppShell>
      <PageHeader compact kicker="Library" title="All Movies" subtitle="Every uploaded title on D4MOVIES — plus curated trailers." />

      <div className="mx-auto max-w-7xl px-4 md:px-6">
        <div className="glass-strong rounded-full flex items-center gap-2 px-4 py-2 max-w-xl mx-auto">
          <Search className="size-4 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search movies, series, cast, genre…"
            className="bg-transparent outline-none text-sm flex-1 placeholder:text-muted-foreground"
          />
        </div>
      </div>

      {filteredUploaded.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 md:px-6 mt-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg md:text-xl font-semibold">Available now on D4MOVIES</h2>
            <span className="text-xs text-muted-foreground">{filteredUploaded.length}</span>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7 gap-2.5 md:gap-4">
            {filteredUploaded.filter((m) => m?.id).map((m) => (
              <div key={m.id} className="flex justify-center"><MovieCard movie={m} size="sm" /></div>
            ))}
          </div>
        </section>
      )}

      
      {filteredArchive.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 md:px-6 mt-8">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg md:text-xl font-semibold">Full movies · free to play</h2>
            <span className="text-xs text-muted-foreground">{filteredArchive.length}</span>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7 gap-2.5 md:gap-4">
            {filteredArchive.map((m) => (
              <Link
                key={m.id}
                to="/movie/archive/$id"
                params={{ id: m.id }}
                className="group relative block hover-lift"
              >
                <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-border/60 bg-muted">
                  <img src={m.poster} alt={m.title} loading="lazy" className="h-full w-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent" />
                  <div className="absolute top-2 left-2">
                    <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-500 text-black">Play movie</span>
                  </div>
                  <div className="absolute inset-0 grid place-items-center opacity-0 group-hover:opacity-100">
                    <div className="grid place-items-center size-12 rounded-full bg-primary/90 text-primary-foreground">
                      <Play className="size-5 fill-current" />
                    </div>
                  </div>
                  <div className="absolute bottom-0 inset-x-0 p-2">
                    <h3 className="text-[11px] md:text-sm font-semibold line-clamp-2">{m.title}</h3>
                    <p className="text-[10px] text-muted-foreground">{m.year}</p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {TMDB_ENABLED && (
        <section className="mx-auto max-w-7xl px-4 md:px-6 mt-8 pb-8">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg md:text-xl font-semibold">Trailers & discovery</h2>
          </div>
          {tmdbItems.length === 0 && !tmdb.isLoading && filteredUploaded.length === 0 && (
            <p className="text-center text-muted-foreground py-8">No matches. Try a different search.</p>
          )}
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7 gap-2.5 md:gap-4">
            {tmdbItems.filter((it) => it?.id != null).map((it) => (
              <div key={it.id} className="flex justify-center"><TmdbCard item={it as any} /></div>
            ))}
          </div>
          <div ref={sentinelRef} className="h-16 grid place-items-center text-xs text-muted-foreground">
            {tmdb.isFetchingNextPage ? "Loading more…" : tmdb.hasNextPage ? " " : "You've reached the end."}
          </div>
        </section>
      )}
    </AppShell>
  );
}
