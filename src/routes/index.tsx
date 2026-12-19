import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { HeroCarousel } from "@/components/movies/HeroCarousel";
import { MovieRow } from "@/components/movies/MovieRow";
import { TmdbRow } from "@/components/movies/TmdbRow";
import { TmdbCard } from "@/components/movies/TmdbCard";
import { useAllMovies, useUploadedByTmdb } from "@/lib/movies";
import { useHistory } from "@/lib/user-data";
import { useAuth } from "@/hooks/use-auth";
import {
  TMDB_ENABLED, TMDB_GENRES,
  useTmdbNowPlaying, useTmdbPopular, useTmdbTopRated, useTmdbTrending,
  useTmdbTvPopular, useTmdbUpcoming, useTmdbByGenre,
  useTmdbInfiniteDiscover,
  type TmdbItem,
} from "@/lib/tmdb"
import { ARCHIVE_MOVIES } from "@/lib/archive-movies";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "D4MOVIES — Stream. Discover. Enjoy." },
      { name: "description", content: "Premium streaming for movies, TV series, anime and world dramas in HD & 4K on D4STREAMS." },
      { property: "og:title", content: "D4MOVIES — Stream. Discover. Enjoy." },
      { property: "og:description", content: "Trending, top-rated, and freshly uploaded movies across every genre." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "/" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "/" }],
  }),
  component: Home,
});

/** Shuffle array so hero posters feel fresh every visit. */
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Avoid the same poster repeating across home rows. */
function takeUnique(items: TmdbItem[] | undefined, used: Set<number>, n = 12): TmdbItem[] {
  if (!items?.length) return [];
  const out: TmdbItem[] = [];
  for (const it of items) {
    if (used.has(it.id)) continue;
    used.add(it.id);
    out.push(it);
    if (out.length >= n) break;
  }
  return out;
}

function Home() {
  const movies = useAllMovies();
  const { user } = useAuth();
  const history = useHistory();

  // TMDb feeds
  const trending = useTmdbTrending();
  const popular = useTmdbPopular();
  const topRated = useTmdbTopRated();
  const nowPlaying = useTmdbNowPlaying();
  const upcoming = useTmdbUpcoming();
  const tvPopular = useTmdbTvPopular();
  const action = useTmdbByGenre(TMDB_GENRES.Action);
  const adventure = useTmdbByGenre(TMDB_GENRES.Adventure);
  const comedy = useTmdbByGenre(TMDB_GENRES.Comedy);
  const horror = useTmdbByGenre(TMDB_GENRES.Horror);
  const romance = useTmdbByGenre(TMDB_GENRES.Romance);
  const animation = useTmdbByGenre(TMDB_GENRES.Animation);

  // Infinite discovery feed
  const infinite = useTmdbInfiniteDiscover();
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node) return;
    const io = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && infinite.hasNextPage && !infinite.isFetchingNextPage) {
        infinite.fetchNextPage();
      }
    }, { rootMargin: "600px" });
    io.observe(node);
    return () => io.disconnect();
  }, [infinite.hasNextPage, infinite.isFetchingNextPage, infinite]);

  // Deduped, flat feed across pages
  const infiniteItems = useMemo(() => {
    const seen = new Set<number>();
    const out: TmdbItem[] = [];
    for (const page of infinite.data?.pages ?? []) {
      for (const it of page.results ?? []) {
        if (!seen.has(it.id)) {
          seen.add(it.id);
          out.push(it);
        }
      }
    }
    return out;
  }, [infinite.data]);

  // Dynamic hero: featured first, then newest uploads, shuffled so posters keep changing
  const heroSource = useMemo(() => {
    if (!movies.length) return [];
    const featured = movies.filter((m) => m.featured);
    const rest = movies.filter((m) => !m.featured);
    // Prefer newest first within each group, then lightly shuffle for variety
    const sortedRest = [...rest].sort((a, b) => (b.year || 0) - (a.year || 0));
    const pool = [...featured, ...sortedRest].slice(0, 12);
    return shuffle(pool).slice(0, 8);
  }, [movies]);

  const continueWatching = (history.data ?? []).filter((h) => h.progress < 100).map((h) => h.movie);

  // Cross-row dedupe so the same title is not in Trending + Action + Adventure…
  const usedTmdb = useMemo(() => new Set<number>(), []);
  // Reset each render of data by building once from feeds in order
  const rowTrending = useMemo(() => {
    const used = new Set<number>();
    const trendingU = takeUnique(trending.data, used, 12);
    const popularU = takeUnique(popular.data, used, 12);
    const topU = takeUnique(topRated.data, used, 12);
    const nowU = takeUnique(nowPlaying.data, used, 12);
    const upU = takeUnique(upcoming.data, used, 12);
    const tvU = takeUnique(tvPopular.data, used, 12);
    const actionU = takeUnique(action.data, used, 12);
    const adventureU = takeUnique(adventure.data, used, 12);
    const comedyU = takeUnique(comedy.data, used, 12);
    const horrorU = takeUnique(horror.data, used, 12);
    const romanceU = takeUnique(romance.data, used, 12);
    const animationU = takeUnique(animation.data, used, 12);
    return {
      trendingU, popularU, topU, nowU, upU, tvU,
      actionU, adventureU, comedyU, horrorU, romanceU, animationU,
    };
  }, [
    trending.data, popular.data, topRated.data, nowPlaying.data, upcoming.data,
    tvPopular.data, action.data, adventure.data, comedy.data, horror.data, romance.data, animation.data,
  ]);


  return (
    <AppShell>
      <HeroCarousel movies={heroSource.length ? heroSource : movies.slice(0, 6)} />

      <div className="mt-4 md:mt-4 space-y-5 md:space-y-5">
        {user && continueWatching.length > 0 && (
          <MovieRow title="Continue Watching" subtitle="Pick up right where you left off" movies={continueWatching} />
        )}

        {movies.length > 0 && (
          <MovieRow title="For You" subtitle="Picked for your taste" movies={movies.slice(0, 7)} />
        )}

        <TmdbRow title="Trending" subtitle="Hot right now" items={rowTrending.trendingU} loading={trending.isLoading} />
        <TmdbRow title="Popular Movies" subtitle="The crowd favorites" items={rowTrending.popularU} loading={popular.isLoading} />
        <TmdbRow title="Top Rated" subtitle="Critically acclaimed" items={rowTrending.topU} loading={topRated.isLoading} />
        <TmdbRow title="Now Playing" subtitle="In theaters right now" items={rowTrending.nowU} loading={nowPlaying.isLoading} />
        <TmdbRow title="Coming Soon" subtitle="On the horizon" items={rowTrending.upU} loading={upcoming.isLoading} />
        <TmdbRow title="Popular TV Series" subtitle="Binge the moment" items={rowTrending.tvU} loading={tvPopular.isLoading} />
        <TmdbRow title="Action" items={rowTrending.actionU} loading={action.isLoading} />
        <TmdbRow title="Adventure" items={rowTrending.adventureU} loading={adventure.isLoading} />
        <TmdbRow title="Comedy" items={rowTrending.comedyU} loading={comedy.isLoading} />
        <TmdbRow title="Horror" items={rowTrending.horrorU} loading={horror.isLoading} />
        <TmdbRow title="Romance" items={rowTrending.romanceU} loading={romance.isLoading} />
        <TmdbRow title="Animation" items={rowTrending.animationU} loading={animation.isLoading} />

        
        {/* Free public-domain classics — playable in-app */}
        <section className="px-3 md:px-5">
          <div className="mb-2">
            <h2 className="text-base md:text-lg font-bold tracking-tight">Free to watch</h2>
            <p className="text-[11px] text-muted-foreground">Public-domain classics</p>
          </div>
          <div className="flex gap-2.5 overflow-x-auto pb-1 no-scrollbar">
            {ARCHIVE_MOVIES.map((m) => (
              <Link
                key={m.id}
                to="/movie/archive/$id"
                params={{ id: m.id }}
                className="group relative shrink-0 w-[30vw] max-w-[130px] min-w-[96px] sm:w-28 block"
              >
                <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-muted ring-1 ring-white/5">
                  <img src={m.poster} alt={m.title} loading="lazy" className="h-full w-full object-cover group-hover:scale-105 transition-transform" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent" />
                  <div className="absolute bottom-0 inset-x-0 p-2">
                    <h3 className="text-[11px] font-semibold line-clamp-2 text-white">{m.title}</h3>
                    <p className="text-[10px] text-white/70">{m.year}</p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Endless feed */}
        {TMDB_ENABLED && (
          <InfiniteFeed items={infiniteItems} loading={infinite.isFetching} />
        )}

        <div ref={sentinelRef} className="h-24" />

        {movies.length === 0 && !TMDB_ENABLED && (
          <div className="mx-4 md:mx-6 glass rounded-2xl p-8 text-center">
            <h2 className="text-xl font-bold text-gradient-emerald">Library is empty</h2>
            <p className="mt-2 text-muted-foreground text-sm">No uploads yet and TMDb isn't configured. Be the first — upload a movie to start.</p>
            <Link to="/upload" className="mt-4 inline-flex items-center rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground glow-emerald">Upload now</Link>
          </div>
        )}
      </div>
    </AppShell>
  );
}

function InfiniteFeed({ items, loading }: { items: TmdbItem[]; loading: boolean }) {
  // Hide items already uploaded to avoid duplicates (the uploaded copy shows in "For You")
  const uploaded = useUploadedByTmdb();
  const filtered = items.filter((it) => !uploaded.has(it.id));
  if (filtered.length === 0 && !loading) return null;
  return (
    <section className="px-3 md:px-5">
      <div className="mb-2">
        <h2 className="text-base md:text-lg font-bold tracking-tight">Discover more</h2>
      </div>
      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7 gap-2 md:gap-3">
        {filtered.map((it) => (
          <TmdbCard key={it.id} item={it} size="sm" />
        ))}
        {loading && Array.from({ length: 12 }).map((_, i) => (
          <div key={`sk-${i}`} className="aspect-[2/3] rounded-2xl bg-white/5 animate-pulse" />
        ))}
      </div>
    </section>
  );
}
