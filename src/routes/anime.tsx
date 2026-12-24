import { createFileRoute } from "@tanstack/react-router";
import { TmdbBrowsePage } from "@/components/movies/TmdbBrowsePage";

export const Route = createFileRoute("/anime")({
  head: () => ({
    meta: [
      { title: "Anime — D4MOVIES" },
      { name: "description", content: "Japanese anime series and films — browse hundreds of titles." },
    ],
  }),
  component: () => (
    <TmdbBrowsePage
      kicker="Anime"
      title="Japanese Anime"
      subtitle="Popular and deep-catalog anime. Use Show more to keep loading more titles."
      mode="anime"
      localFilter={(m) =>
        m.category === "Anime" ||
        /\banime\b/i.test(m.genres.join(" ")) ||
        (/japan/i.test(m.country || "") && /animation/i.test(m.genres.join(" ")))
      }
    />
  ),
});
