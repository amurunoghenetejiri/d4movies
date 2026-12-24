import { createFileRoute } from "@tanstack/react-router";
import { TmdbBrowsePage } from "@/components/movies/TmdbBrowsePage";
import { TMDB_GENRE_LIST } from "@/lib/tmdb";

export const Route = createFileRoute("/genre/$id")({
  validateSearch: (s: Record<string, unknown>) => ({
    name: typeof s.name === "string" ? s.name : undefined,
    kind: s.kind === "tv" ? ("tv" as const) : ("movie" as const),
  }),
  head: ({ params, search }) => ({
    meta: [
      {
        title: `${(search as any)?.name || "Genre"} — D4MOVIES`,
      },
    ],
  }),
  component: GenreDetailPage,
});

function GenreDetailPage() {
  const { id } = Route.useParams();
  const search = Route.useSearch();
  const genreId = Number(id);
  const meta = TMDB_GENRE_LIST.find((g) => g.id === genreId);
  const name = search.name || meta?.name || "Genre";
  const kind = search.kind === "tv" || meta?.kind === "tv" ? "tv" : "movie";
  const mode = kind === "tv" ? "genre-tv" : "genre-movie";

  return (
    <TmdbBrowsePage
      kicker="Genre"
      title={name}
      subtitle={`All ${name.toLowerCase()} titles. Tap Show more to load the next batch.`}
      mode={mode as any}
      genreId={genreId}
      localFilter={(m) => m.genres.some((g) => g.toLowerCase() === name.toLowerCase())}
    />
  );
}
