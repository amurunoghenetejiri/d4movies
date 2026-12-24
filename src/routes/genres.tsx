import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { TMDB_ENABLED, TMDB_GENRE_LIST, useGenreCovers } from "@/lib/tmdb";

export const Route = createFileRoute("/genres")({
  head: () => ({
    meta: [
      { title: "Genres — D4MOVIES" },
      { name: "description", content: "Browse by genre with real posters — action, anime, animation, romance and more." },
    ],
  }),
  component: GenresPage,
});

/** Anime is separate from Animation (Japanese anime vs general cartoons). */
const EXTRA = [
  {
    key: "anime",
    name: "Anime",
    blurb: "Japanese anime",
    to: "/anime" as const,
    params: undefined as undefined,
    search: undefined as undefined,
  },
];

function GenresPage() {
  const covers = useGenreCovers();
  const map = covers.data ?? {};

  return (
    <AppShell>
      <PageHeader
        kicker="Explore"
        title="Genres"
        subtitle="Each card shows a real poster from that genre. Anime = Japanese series & films · Animation = cartoons worldwide."
      />
      <div className="mx-auto max-w-7xl px-4 md:px-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 md:gap-4 pb-20">
        {/* Anime first */}
        {EXTRA.map((g) => (
          <GenrePosterCard
            key={g.key}
            name={g.name}
            blurb={g.blurb}
            poster={map[g.key]}
            loading={covers.isLoading}
            to={g.to}
          />
        ))}
        {TMDB_GENRE_LIST.map((g) => (
          <GenrePosterCard
            key={`${g.kind}-${g.id}`}
            name={g.name}
            blurb={g.kind === "tv" ? "TV series" : g.kind === "both" ? "Movies & TV" : "Movies"}
            poster={map[`${g.kind}-${g.id}`]}
            loading={covers.isLoading}
            to="/genre/$id"
            params={{ id: String(g.id) }}
            search={{ name: g.name, kind: g.kind === "tv" ? "tv" : "movie" }}
          />
        ))}
      </div>
      {!TMDB_ENABLED && (
        <p className="text-center text-sm text-muted-foreground pb-10">
          Add a TMDB API key to load genre posters.
        </p>
      )}
    </AppShell>
  );
}

function GenrePosterCard({
  name,
  blurb,
  poster,
  loading,
  to,
  params,
  search,
}: {
  name: string;
  blurb: string;
  poster?: string;
  loading?: boolean;
  to: string;
  params?: { id: string };
  search?: { name: string; kind: string };
}) {
  return (
    <Link
      to={to as any}
      params={params as any}
      search={search as any}
      className="group relative aspect-[2/3] sm:aspect-[3/4] overflow-hidden rounded-2xl border border-white/10 bg-muted shadow-lg hover-lift"
    >
      {poster ? (
        <img
          src={poster}
          alt={name}
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
      ) : (
        <div className={`absolute inset-0 ${loading ? "animate-pulse bg-white/10" : "bg-gradient-to-br from-zinc-800 to-black"}`} />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-3 md:p-4">
        <span className="text-base md:text-lg font-bold text-white drop-shadow-md">{name}</span>
        <span className="block text-[10px] uppercase tracking-wider text-white/75 mt-0.5">{blurb}</span>
      </div>
    </Link>
  );
}
