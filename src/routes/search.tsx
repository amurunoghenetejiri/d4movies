import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { AppShell } from "@/components/layout/AppShell";
import { MovieGrid } from "@/components/movies/MovieGrid";
import { TmdbCard } from "@/components/movies/TmdbCard";
import { useAllMovies, useUploadedByTmdb } from "@/lib/movies";
import { useTmdbSearch, TMDB_ENABLED, type TmdbItem } from "@/lib/tmdb";
import { useOmdbSearch, omdbPoster } from "@/lib/omdb";
import { Input } from "@/components/ui/input";
import { Search as SearchIcon, X, Loader2, Play } from "lucide-react";
import { ARCHIVE_MOVIES } from "@/lib/archive-movies";

const searchSchema = z.object({ q: z.string().optional().catch("") });

export const Route = createFileRoute("/search")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Search — D4MOVIES" },
      { name: "description", content: "Instant search across movies, TV series and anime from our library and TMDb." },
      { property: "og:title", content: "Search — D4MOVIES" },
      { property: "og:description", content: "Instant realtime search across D4MOVIES and TMDb." },
    ],
  }),
  component: SearchPage,
});

function SearchPage() {
  const { q } = Route.useSearch();
  const all = useAllMovies();
  const uploaded = useUploadedByTmdb();
  const [query, setQuery] = useState(q ?? "");
  const [debounced, setDebounced] = useState(query);

  useEffect(() => { setQuery(q ?? ""); }, [q]);
  useEffect(() => {
    // Faster debounce for snappier feel
    const t = setTimeout(() => setDebounced(query.trim()), 120);
    return () => clearTimeout(t);
  }, [query]);

  const tmdb = useTmdbSearch(debounced);
  const omdbQ = useOmdbSearch(debounced);

  // Uploaded library results (fast, in-memory)
  const libResults = useMemo(() => {
    const t = debounced.toLowerCase();
    if (!t) return [];
    return all.filter((m) =>
      m.title.toLowerCase().includes(t) ||
      (m.originalTitle ?? "").toLowerCase().includes(t) ||
      m.description.toLowerCase().includes(t) ||
      m.genres.some((g) => g.toLowerCase().includes(t)) ||
      m.country.toLowerCase().includes(t) ||
      m.cast.some((c) => c.toLowerCase().includes(t)),
    );
  }, [all, debounced]);

  // Free full movies (archive.org) — always open in-app player, not trailer
  const archiveResults = useMemo(() => {
    const t = debounced.toLowerCase();
    if (!t) return [];
    return ARCHIVE_MOVIES.filter(
      (m) =>
        m.title.toLowerCase().includes(t) ||
        m.description.toLowerCase().includes(t) ||
        String(m.year).includes(t),
    );
  }, [debounced]);

  // TMDb results — deduped by id, exclude those we already have uploaded
  const tmdbResults = useMemo(() => {
    const seen = new Set<number>();
    const out: TmdbItem[] = [];
    for (const it of tmdb.data ?? []) {
      if (it.media_type !== "movie" && it.media_type !== "tv") continue;
      if (uploaded.has(it.id)) continue;
      if (seen.has(it.id)) continue;
      seen.add(it.id);
      out.push(it);
    }
    return out;
  }, [tmdb.data, uploaded]);

  const hasQuery = debounced.length > 0;

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl px-4 md:px-6 pt-24 md:pt-28">
        <div className="glass-strong rounded-2xl flex items-center gap-2 px-3 md:px-4 py-2 md:py-2.5 shadow-2xl ring-1 ring-white/10">
          <SearchIcon className="size-5 text-muted-foreground shrink-0" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search movies, TV series, anime…"
            className="border-0 bg-transparent focus-visible:ring-0 text-base h-11"
            autoFocus
          />
          {tmdb.isFetching && hasQuery && (
            <Loader2 className="size-4 text-muted-foreground animate-spin shrink-0" />
          )}
          {query && (
            <button
              onClick={() => setQuery("")}
              aria-label="Clear"
              className="rounded-full p-1.5 hover:bg-white/10 shrink-0"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        {!hasQuery && (
          <p className="text-center text-xs md:text-sm text-muted-foreground mt-4">
            Start typing to see instant results.
          </p>
        )}
      </div>

      {hasQuery && archiveResults.length > 0 && (
        <div className="mx-auto max-w-7xl px-4 md:px-6 mt-8">
          <h2 className="text-base md:text-lg font-bold mb-3">
            Full movies · free to play{" "}
            <span className="text-muted-foreground text-xs md:text-sm font-normal">· {archiveResults.length}</span>
          </h2>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5 md:gap-4">
            {archiveResults.map((m) => (
              <Link
                key={m.id}
                to="/watch/archive/$id"
                params={{ id: m.id }}
                className="group relative block hover-lift"
              >
                <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-border/60 bg-muted">
                  <img src={m.poster} alt={m.title} loading="lazy" className="h-full w-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
                  <div className="absolute inset-0 grid place-items-center opacity-0 group-hover:opacity-100 transition-opacity">
                    <div className="grid place-items-center size-12 rounded-full bg-primary/90 text-primary-foreground">
                      <Play className="size-5 fill-current" />
                    </div>
                  </div>
                  <div className="absolute top-2 left-2">
                    <span className="text-[9px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-emerald-500 text-black">Play movie</span>
                  </div>
                  <div className="absolute bottom-0 inset-x-0 p-2">
                    <h3 className="text-[11px] md:text-sm font-semibold line-clamp-2">{m.title}</h3>
                    <p className="text-[10px] text-muted-foreground">{m.year}</p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      {hasQuery && libResults.length > 0 && (
        <div className="mt-8">
          <div className="mx-auto max-w-7xl px-4 md:px-6 mb-2">
            <h2 className="text-base md:text-lg font-bold">
              Available now <span className="text-muted-foreground text-xs md:text-sm font-normal">· {libResults.length}</span>
            </h2>
          </div>
          <MovieGrid movies={libResults} />
        </div>
      )}

      {hasQuery && TMDB_ENABLED && (
        <div className="mx-auto max-w-7xl px-4 md:px-6 mt-8">
          <h2 className="text-base md:text-lg font-bold mb-3">
            Trailers & More <span className="text-muted-foreground text-xs md:text-sm font-normal">· {tmdbResults.length}</span>
          </h2>
          {tmdbResults.length === 0 && !tmdb.isFetching && libResults.length === 0 ? (
            <div className="text-sm text-muted-foreground">No matches found.</div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5 md:gap-4">
              {tmdbResults.map((it) => (
                <TmdbCard key={`${it.media_type}-${it.id}`} item={it} />
              ))}
            </div>
          )}
        </div>
      )}

      <div className="h-16" />
    
      {hasQuery && (omdbQ.data?.length ?? 0) > 0 && (
        <div className="mx-auto max-w-7xl px-4 md:px-6 mt-8 mb-10">
          <h2 className="text-base md:text-lg font-bold mb-3">
            More results <span className="text-muted-foreground text-xs md:text-sm font-normal">· OMDb · {omdbQ.data!.length}</span>
          </h2>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
            {omdbQ.data!.map((item) => (
              <Link key={item.imdbID} to="/omdb/$id" params={{ id: item.imdbID }} className="group block">
                <div className="aspect-[2/3] overflow-hidden rounded-xl border border-border/60 bg-muted">
                  <img src={omdbPoster(item.Poster)} alt={item.Title} className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500" loading="lazy" />
                </div>
                <p className="mt-1 text-xs font-medium line-clamp-2">{item.Title}</p>
                <p className="text-[10px] text-muted-foreground">{item.Year}</p>
              </Link>
            ))}
          </div>
        </div>
      )}

    </AppShell>
  );
}
