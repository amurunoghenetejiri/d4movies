import { createFileRoute } from "@tanstack/react-router";
import { TmdbBrowsePage } from "@/components/movies/TmdbBrowsePage";

export const Route = createFileRoute("/latest")({
  head: () => ({
    meta: [
      { title: "Latest Releases — D4MOVIES" },
      { name: "description", content: "Newest movie releases, sorted by release date." },
    ],
  }),
  component: () => (
    <TmdbBrowsePage
      kicker="New"
      title="Latest Releases"
      subtitle="Fresh titles sorted by release date. Tap Show more for the next batch."
      mode="latest"
    />
  ),
});
