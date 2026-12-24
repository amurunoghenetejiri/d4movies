import { createFileRoute } from "@tanstack/react-router";
import { TmdbBrowsePage } from "@/components/movies/TmdbBrowsePage";

export const Route = createFileRoute("/trending")({
  head: () => ({
    meta: [
      { title: "Trending — D4MOVIES" },
      { name: "description", content: "Trending movies and this year’s hottest releases." },
    ],
  }),
  component: () => (
    <TmdbBrowsePage
      kicker="Hot"
      title="Trending"
      subtitle={`What people are watching — plus ${new Date().getFullYear()} releases.`}
      mode="trending"
      localFilter={(m) => !!m.trending}
    />
  ),
});
