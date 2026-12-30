import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import {
  anilistDisplayTitle,
  anilistPoster,
  anilistScore10,
  anilistYear,
  fetchAnilistMedia,
  stripHtml,
} from "@/lib/anilist";
import { useAllMovies } from "@/lib/movies";
import { Star, ArrowLeft, ExternalLink, Clapperboard } from "lucide-react";
import { useMemo } from "react";

export const Route = createFileRoute("/anilist/$id")({
  head: ({ params }) => ({
    meta: [{ title: `Anime #${params.id} — D4MOVIES` }],
  }),
  component: AnilistDetailPage,
});

function AnilistDetailPage() {
  const { id } = Route.useParams();
  const anilistId = Number(id);
  const detail = useQuery({
    queryKey: ["anilist", anilistId],
    queryFn: () => fetchAnilistMedia(anilistId),
    enabled: Number.isFinite(anilistId) && anilistId > 0,
    staleTime: 60 * 60_000,
  });
  const movies = useAllMovies();
  const m = detail.data;
  const title = m ? anilistDisplayTitle(m) : "Anime";

  const localMatch = useMemo(() => {
    if (!m) return null;
    const names = [
      m.title?.english,
      m.title?.romaji,
      m.title?.native,
      ...(m.synonyms || []),
    ]
      .filter(Boolean)
      .map((s) => String(s).toLowerCase().trim());
    return (
      movies.find((x) => {
        const t = x.title.toLowerCase().trim();
        return names.some((n) => n && (t === n || t.includes(n) || n.includes(t)));
      }) || null
    );
  }, [m, movies]);

  return (
    <AppShell>
      <div className="relative min-h-[40vh]">
        {(m?.bannerImage || anilistPoster(m || ({} as any))) && (
          <div
            className="absolute inset-0 bg-cover bg-center opacity-30"
            style={{
              backgroundImage: `url(${m?.bannerImage || anilistPoster(m!)})`,
            }}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-black/40 via-background/80 to-background" />
        <div className="relative mx-auto max-w-5xl px-4 md:px-6 pt-14 pb-8">
          <Link
            to="/anime"
            className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-4"
          >
            <ArrowLeft className="size-4" /> Anime
          </Link>

          {detail.isLoading && (
            <p className="text-sm text-muted-foreground py-20 text-center">Loading AniList metadata…</p>
          )}
          {detail.isError && (
            <p className="text-sm text-destructive py-20 text-center">Could not load this title from AniList.</p>
          )}

          {m && (
            <div className="flex flex-col sm:flex-row gap-5">
              <img
                src={anilistPoster(m)}
                alt={title}
                className="w-36 sm:w-44 rounded-xl shadow-xl ring-1 ring-white/10 object-cover aspect-[2/3] bg-muted shrink-0 mx-auto sm:mx-0"
              />
              <div className="flex-1 min-w-0">
                <p className="text-[11px] uppercase tracking-wider text-primary font-semibold mb-1">
                  AniList · Japanese Anime
                </p>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{title}</h1>
                {m.title?.romaji && m.title?.english && m.title.romaji !== m.title.english && (
                  <p className="text-sm text-muted-foreground mt-0.5">{m.title.romaji}</p>
                )}
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {anilistYear(m) && <span>{anilistYear(m)}</span>}
                  {m.format && <span>· {m.format}</span>}
                  {m.episodes != null && <span>· {m.episodes} ep</span>}
                  {m.status && <span>· {m.status}</span>}
                  {anilistScore10(m) > 0 && (
                    <span className="inline-flex items-center gap-0.5 text-foreground font-semibold">
                      <Star className="size-3 fill-gold text-gold" /> {anilistScore10(m).toFixed(1)}
                    </span>
                  )}
                </div>
                {m.genres && m.genres.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {m.genres.map((g) => (
                      <span
                        key={g}
                        className="rounded-full bg-white/8 border border-white/10 px-2.5 py-0.5 text-[11px]"
                      >
                        {g}
                      </span>
                    ))}
                  </div>
                )}
                <p className="mt-4 text-sm text-muted-foreground leading-relaxed whitespace-pre-line line-clamp-8">
                  {stripHtml(m.description) || "No synopsis on AniList."}
                </p>
                {m.studios?.nodes && m.studios.nodes.length > 0 && (
                  <p className="mt-3 text-xs text-muted-foreground">
                    Studio:{" "}
                    <span className="text-foreground">
                      {m.studios.nodes
                        .map((s) => s.name)
                        .filter(Boolean)
                        .join(", ")}
                    </span>
                  </p>
                )}

                <div className="mt-5 flex flex-wrap gap-2">
                  {localMatch?.movieUrl && (
                    <Button asChild className="rounded-full glow-emerald">
                      <Link to="/movie/$id" params={{ id: localMatch.id }}>
                        <Clapperboard className="size-4 mr-1.5" /> Watch on D4MOVIES
                      </Link>
                    </Button>
                  )}
                  {localMatch && !localMatch.movieUrl && (
                    <Button asChild variant="secondary" className="rounded-full">
                      <Link to="/movie/$id" params={{ id: localMatch.id }}>
                        Open in library
                      </Link>
                    </Button>
                  )}
                  {m.siteUrl && (
                    <Button asChild variant="outline" className="rounded-full">
                      <a href={m.siteUrl} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="size-3.5 mr-1.5" /> AniList page
                      </a>
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}

          {m?.characters?.edges && m.characters.edges.length > 0 && (
            <section className="mt-10">
              <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground mb-3">
                Characters
              </h2>
              <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-none">
                {m.characters.edges.map((e, i) => {
                  const c = e.node;
                  if (!c) return null;
                  return (
                    <div key={c.id || i} className="shrink-0 w-24 text-center">
                      <img
                        src={c.image?.large || ""}
                        alt=""
                        className="w-24 h-24 rounded-xl object-cover bg-muted ring-1 ring-white/10"
                      />
                      <p className="mt-1.5 text-[11px] font-medium line-clamp-2">{c.name?.full}</p>
                      {e.role && (
                        <p className="text-[10px] text-muted-foreground">{e.role}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </AppShell>
  );
}
