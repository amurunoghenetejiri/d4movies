import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { TMDB_GENRE_LIST } from "@/lib/tmdb";

export const Route = createFileRoute("/genres")({
  head: () => ({
    meta: [
      { title: "Genres — D4MOVIES" },
      { name: "description", content: "Browse movies and series by genre — action, animation, comedy, romance and more." },
    ],
  }),
  component: GenresPage,
});

const COLORS = [
  "from-emerald-600/80 to-black/80",
  "from-violet-600/80 to-black/80",
  "from-sky-600/80 to-black/80",
  "from-rose-600/80 to-black/80",
  "from-amber-600/80 to-black/80",
  "from-fuchsia-600/80 to-black/80",
  "from-cyan-600/80 to-black/80",
  "from-orange-600/80 to-black/80",
];

function GenresPage() {
  return (
    <AppShell>
      <PageHeader
        kicker="Explore"
        title="Genres"
        subtitle="Pick a type — Action, Animation, Comedy, Romance, and more. Each opens every title in that genre."
      />
      <div className="mx-auto max-w-7xl px-4 md:px-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 md:gap-4 pb-20">
        {TMDB_GENRE_LIST.map((g, i) => (
          <Link
            key={`${g.kind}-${g.id}`}
            to="/genre/$id"
            params={{ id: String(g.id) }}
            search={{ name: g.name, kind: g.kind === "tv" ? "tv" : "movie" }}
            className="group relative aspect-[4/3] overflow-hidden rounded-2xl border border-white/10 hover-lift"
          >
            <div className={`absolute inset-0 bg-gradient-to-br ${COLORS[i % COLORS.length]}`} />
            <div className="absolute inset-0 flex flex-col items-start justify-end p-4">
              <span className="text-lg md:text-xl font-bold text-white drop-shadow">{g.name}</span>
              <span className="text-[10px] uppercase tracking-wider text-white/70 mt-0.5">
                {g.kind === "tv" ? "TV" : g.kind === "both" ? "Movies & TV" : "Movies"}
              </span>
            </div>
          </Link>
        ))}
      </div>
    </AppShell>
  );
}
