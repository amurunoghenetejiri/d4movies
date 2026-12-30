import { createFileRoute, Link } from "@tanstack/react-router";
import { useInfiniteQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { MovieCard } from "@/components/movies/MovieCard";
import { useAllMovies } from "@/lib/movies";
import {
  anilistDisplayTitle,
  anilistPoster,
  anilistScore10,
  anilistYear,
  fetchAnilistAnimePage,
  fetchAnilistPopularPage,
  type AnilistMedia,
} from "@/lib/anilist";
import { Loader2, Star } from "lucide-react";
import { useMemo, useState } from "react";
import { titlePlaceholder } from "@/lib/poster-resolver";

export const Route = createFileRoute("/anime")({
  head: () => ({
    meta: [
      { title: "Anime — D4MOVIES" },
      {
        name: "description",
        content: "Japanese anime metadata powered by AniList — posters, scores, genres and synopses.",
      },
    ],
  }),
  component: AnimePage,
});

function AnimeCard({ m }: { m: AnilistMedia }) {
  const title = anilistDisplayTitle(m);
  const [src, setSrc] = useState(anilistPoster(m) || titlePlaceholder(title, anilistYear(m)));
  const score = anilistScore10(m);
  return (
    <Link to="/anilist/$id" params={{ id: String(m.id) }} className="group block w-full max-w-[150px]">
      <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-muted ring-1 ring-white/10">
        <img
          src={src}
          alt={title}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          onError={() => setSrc(titlePlaceholder(title, anilistYear(m)))}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent" />
        {score > 0 && (
          <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-0.5 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold">
            <Star className="size-2.5 fill-gold text-gold" /> {score.toFixed(1)}
          </span>
        )}
        <div className="absolute bottom-0 inset-x-0 p-2">
          <p className="text-[11px] font-semibold line-clamp-2 text-white leading-snug">{title}</p>
          <p className="text-[10px] text-white/70">{anilistYear(m) || ""}{m.format ? ` · ${m.format}` : ""}</p>
        </div>
      </div>
    </Link>
  );
}

function AnimePage() {
  const all = useAllMovies();
  const local = useMemo(
    () =>
      all.filter(
        (m) =>
          !m.isHidden &&
          (m.category === "Anime" ||
            /\banime\b/i.test(m.genres.join(" ")) ||
            (/japan/i.test(m.country || "") && /animation/i.test(m.genres.join(" ")))),
      ),
    [all],
  );

  const browse = useInfiniteQuery({
    queryKey: ["anilist-browse"],
    queryFn: async ({ pageParam }) => {
      const page = pageParam as number;
      // pages 1–3 trending, then popular
      if (page <= 3) return fetchAnilistAnimePage(page, 30);
      return fetchAnilistPopularPage(page - 3, 30);
    },
    initialPageParam: 1,
    getNextPageParam: (last, _all, lastPage) =>
      last && last.length >= 20 ? (lastPage as number) + 1 : undefined,
    staleTime: 30 * 60_000,
  });

  const items = useMemo(() => {
    const seen = new Set<number>();
    const out: AnilistMedia[] = [];
    for (const page of browse.data?.pages ?? []) {
      for (const m of page) {
        if (!m?.id || seen.has(m.id)) continue;
        seen.add(m.id);
        out.push(m);
      }
    }
    return out;
  }, [browse.data]);

  return (
    <AppShell>
      <PageHeader
        compact
        kicker="AniList"
        title="Japanese Anime"
        subtitle="Metadata from AniList — scores, posters, genres and characters. Uploaded titles appear first when they match."
      />

      {local.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 md:px-6 mt-4 mb-6">
          <h2 className="text-sm font-bold mb-3 text-muted-foreground uppercase tracking-wide">
            On D4MOVIES · {local.length}
          </h2>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7 gap-2.5 md:gap-4">
            {local.map((m) => (
              <div key={m.dbId} className="flex justify-center">
                <MovieCard movie={m} size="sm" />
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="mx-auto max-w-7xl px-4 md:px-6 mt-2 mb-20">
        <h2 className="text-sm font-bold mb-3 text-muted-foreground uppercase tracking-wide">
          Discover · AniList · {items.length}
          {browse.isFetching ? "…" : ""}
        </h2>
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7 gap-2.5 md:gap-4">
          {items.map((m) => (
            <div key={m.id} className="flex justify-center">
              <AnimeCard m={m} />
            </div>
          ))}
        </div>
        {browse.isLoading && items.length === 0 && (
          <div className="py-16 grid place-items-center text-muted-foreground text-sm gap-2">
            <Loader2 className="size-6 animate-spin text-primary" />
            Loading AniList…
          </div>
        )}
        {browse.isError && items.length === 0 && (
          <p className="text-center text-sm text-destructive py-12">Could not load AniList. Check your connection.</p>
        )}
        {browse.hasNextPage && (
          <div className="mt-8 flex justify-center">
            <Button
              className="rounded-full px-8 glow-emerald"
              disabled={browse.isFetchingNextPage}
              onClick={() => browse.fetchNextPage()}
            >
              {browse.isFetchingNextPage ? (
                <>
                  <Loader2 className="size-4 animate-spin mr-2" /> Loading more…
                </>
              ) : (
                "Show more"
              )}
            </Button>
          </div>
        )}
      </section>
    </AppShell>
  );
}
