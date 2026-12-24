import { createFileRoute } from "@tanstack/react-router";
import { TmdbBrowsePage } from "@/components/movies/TmdbBrowsePage";

export const Route = createFileRoute("/tv-series")({
  head: () => ({
    meta: [
      { title: "TV Series — D4MOVIES" },
      { name: "description", content: "Browse TV series from action and drama to animation and comedy." },
    ],
  }),
  component: () => (
    <TmdbBrowsePage
      kicker="Series"
      title="TV Series"
      subtitle="Action, adventure, animation, comedy, crime, drama, family, fantasy and more."
      mode="tv"
      localFilter={(m) =>
        m.category === "TV Series" ||
        /series|drama|show/i.test(m.category) ||
        /series/i.test(m.genres.join(" "))
      }
    />
  ),
});
