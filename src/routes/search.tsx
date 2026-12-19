import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { Logo } from "@/components/brand/Logo";
import { TmdbCard } from "@/components/movies/TmdbCard";
import { useAllMovies } from "@/lib/movies";
import {
  TMDB_ENABLED,
  useTmdbSearch,
  useTmdbPopular,
  tmdbPoster,
  type TmdbItem,
} from "@/lib/tmdb";
import { Search as SearchIcon, Clock, Trash2, Bell, X, Flame } from "lucide-react";

export const Route = createFileRoute("/search")({
  head: () => ({
    meta: [
      { title: "Search — D4MOVIES" },
      { name: "description", content: "Search movies, TV series and anime on D4MOVIES." },
    ],
  }),
  component: SearchPage,
});

const RECENT_KEY = "d4_recent_searches_v1";

type Recent = { q: string; poster?: string | null };

function loadRecent(): Recent[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || "[]") as Recent[];
  } catch {
    return [];
  }
}

function saveRecent(list: Recent[]) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 10)));
  } catch {
    /* ignore */
  }
}

function SearchPage() {
  const [q, setQ] = useState("");
  const [recent, setRecent] = useState<Recent[]>([]);
  const nav = useNavigate();
  const movies = useAllMovies();
  const tmdb = useTmdbSearch(q.trim());
  const popular = useTmdbPopular();

  useEffect(() => {
    setRecent(loadRecent());
  }, []);

  const hasQuery = q.trim().length >= 1;

  const libHits = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    return movies
      .filter(
        (m) =>
          m.title.toLowerCase().includes(s) ||
          m.genres.some((g) => g.toLowerCase().includes(s)) ||
          m.cast?.some((c) => c.toLowerCase().includes(s)),
      )
      .slice(0, 24);
  }, [movies, q]);

  const tmdbHits = (tmdb.data ?? []).slice(0, 30);

  const pushRecent = (term: string, poster?: string | null) => {
    const t = term.trim();
    if (!t) return;
    const next = [{ q: t, poster }, ...recent.filter((r) => r.q.toLowerCase() !== t.toLowerCase())].slice(0, 8);
    setRecent(next);
    saveRecent(next);
  };

  const clearRecent = () => {
    setRecent([]);
    saveRecent([]);
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (q.trim()) pushRecent(q.trim(), tmdbHits[0]?.poster_path ? tmdbPoster(tmdbHits[0].poster_path, "w185") : null);
  };

  return (
    <AppShell>
      <div className="relative min-h-[100dvh] pb-28">
        {/* Hero banner like mock */}
        <div className="relative overflow-hidden">
          <div className="absolute inset-0">
            <div
              className="absolute inset-0"
              style={{
                background:
                  "radial-gradient(ellipse at 70% 15%, rgba(0,120,60,0.4) 0%, transparent 55%), radial-gradient(ellipse at 20% 80%, rgba(0,40,20,0.5) 0%, transparent 50%), linear-gradient(180deg, #0b1210 0%, #050707 100%)",
              }}
            />
            {/* Collage feel */}
            <div className="absolute inset-0 opacity-40 mix-blend-lighten pointer-events-none">
              <div className="absolute -right-4 top-0 w-[55%] h-full bg-gradient-to-l from-primary/20 to-transparent" />
            </div>
          </div>

          <div className="relative z-10 px-4 pt-3 pb-6">
            <div className="flex items-center justify-between mb-5">
              <Logo size={48} className="max-h-10" />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className="relative size-9 rounded-full bg-white/10 grid place-items-center border border-white/10"
                  aria-label="Notifications"
                >
                  <Bell className="size-4" />
                  <span className="absolute -top-0.5 -right-0.5 size-4 rounded-full bg-red-500 text-[9px] font-bold grid place-items-center">
                    3
                  </span>
                </button>
                <Link
                  to="/profile"
                  className="size-9 rounded-full bg-white/10 grid place-items-center border border-white/10 overflow-hidden"
                >
                  <span className="text-xs font-bold text-primary">D4</span>
                </Link>
              </div>
            </div>

            <h1 className="text-center text-2xl sm:text-3xl font-bold leading-tight">
              Search Your Favourite
              <br />
              <span className="text-gradient-emerald">Movies & TV Shows</span>
            </h1>
            <p className="mt-2 text-center text-xs text-muted-foreground">
              Find any movie, TV series, or anime instantly…
            </p>

            <form onSubmit={onSubmit} className="mt-5 relative">
              <div className="flex items-center gap-2 rounded-full border border-primary/50 bg-black/50 backdrop-blur-md pl-4 pr-1.5 py-1.5 shadow-[0_0_24px_-6px_rgba(0,200,83,0.45)]">
                <SearchIcon className="size-4 text-muted-foreground shrink-0" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search movies, TV series, anime…"
                  className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/70 min-w-0"
                  autoFocus
                />
                <button
                  type="submit"
                  className="size-10 rounded-full bg-primary text-primary-foreground grid place-items-center shrink-0 glow-emerald"
                  aria-label="Search"
                >
                  <SearchIcon className="size-4" />
                </button>
              </div>
            </form>
          </div>
        </div>

        <div className="px-4 mt-2 space-y-6">
          {/* Recent */}
          {!hasQuery && recent.length > 0 && (
            <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
              <div className="flex items-center justify-between mb-2.5">
                <div className="flex items-center gap-1.5 text-sm font-semibold">
                  <Clock className="size-3.5 text-muted-foreground" />
                  Recent Searches
                </div>
                <button
                  type="button"
                  onClick={clearRecent}
                  className="text-[11px] text-primary flex items-center gap-1"
                >
                  Clear All <Trash2 className="size-3" />
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {recent.map((r) => (
                  <button
                    key={r.q}
                    type="button"
                    onClick={() => setQ(r.q)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white/5 border border-white/10 pl-1.5 pr-2 py-1 text-xs"
                  >
                    {r.poster ? (
                      <img src={r.poster} alt="" className="size-6 rounded-md object-cover" />
                    ) : (
                      <span className="size-6 rounded-md bg-primary/20 grid place-items-center text-[10px] font-bold text-primary">
                        {r.q[0]?.toUpperCase()}
                      </span>
                    )}
                    <span className="max-w-[7rem] truncate">{r.q}</span>
                    <span
                      role="button"
                      tabIndex={0}
                      onClick={(e) => {
                        e.stopPropagation();
                        const next = recent.filter((x) => x.q !== r.q);
                        setRecent(next);
                        saveRecent(next);
                      }}
                      className="text-muted-foreground hover:text-foreground"
                    >
                      <X className="size-3" />
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Results */}
          {hasQuery && (
            <section>
              <h2 className="text-base font-bold mb-3">
                Results{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  · {libHits.length + tmdbHits.length}
                </span>
              </h2>
              {libHits.length > 0 && (
                <div className="mb-4">
                  <p className="text-[11px] text-primary mb-2 font-medium">On D4MOVIES</p>
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                    {libHits.map((m) => (
                      <Link key={m.id} to="/movie/$id" params={{ id: m.id }} className="block" onClick={() => pushRecent(m.title, m.poster)}>
                        <div className="aspect-[2/3] rounded-xl overflow-hidden bg-muted ring-1 ring-white/5">
                          <img src={m.poster} alt="" className="h-full w-full object-cover" />
                        </div>
                        <p className="mt-1 text-[11px] font-medium line-clamp-2">{m.title}</p>
                        <p className="text-[10px] text-muted-foreground">{m.year}</p>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
              {TMDB_ENABLED && (
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                  {tmdbHits.map((it) => (
                    <TmdbCard key={`${it.media_type}-${it.id}`} item={it} size="sm" fill />
                  ))}
                  {tmdb.isFetching &&
                    Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="aspect-[2/3] rounded-xl bg-white/5 animate-pulse" />
                    ))}
                </div>
              )}
              {!tmdb.isFetching && libHits.length === 0 && tmdbHits.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-8">No matches found.</p>
              )}
            </section>
          )}

          {/* Popular when idle */}
          {!hasQuery && (
            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold flex items-center gap-1.5">
                  <Flame className="size-4 text-orange-400" /> Popular Movies
                </h2>
                <Link to="/trending" className="text-xs text-primary font-medium">
                  See All →
                </Link>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                {(popular.data ?? []).slice(0, 12).map((it) => (
                  <div key={it.id} className="min-w-0">
                    <TmdbCard item={it} size="sm" fill />
                    {it.vote_average > 0 && (
                      <p className="mt-0.5 text-[10px] text-primary flex items-center gap-0.5 px-0.5">
                        ★ {it.vote_average.toFixed(1)}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </AppShell>
  );
}
