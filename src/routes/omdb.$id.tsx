import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { omdbPoster, useOmdbDetail } from "@/lib/omdb";
import { PLACEHOLDER_BACKDROP } from "@/lib/placeholders";
import { Play, ArrowLeft, Star, Download } from "lucide-react";
import { useEffect, useState } from "react";

export const Route = createFileRoute("/omdb/$id")({
  head: ({ params }) => ({ meta: [{ title: `Title ${params.id} — D4 Movies` }] }),
  component: OmdbDetailPage,
});

type YtHit = { id: string; title: string };

async function findYoutubeFullMovie(title: string, year?: string): Promise<YtHit | null> {
  try {
    const q = `${title} ${year || ""} full movie`.trim();
    const url = `/api/youtube?type=video&q=${encodeURIComponent(q)}`;
    const r = await fetch(url);
    if (!r.ok) return null;
    const data = (await r.json()) as {
      items?: Array<{ id: string; title: string }>;
    };
    const first = data.items?.[0];
    if (!first?.id) return null;
    return { id: first.id, title: first.title || title };
  } catch {
    return null;
  }
}

function OmdbDetailPage() {
  const { id } = Route.useParams();
  const { data, isLoading, error } = useOmdbDetail(id);
  const [yt, setYt] = useState<YtHit | null>(null);
  const [ytLoading, setYtLoading] = useState(false);

  useEffect(() => {
    if (!data?.Title) return;
    let cancelled = false;
    setYtLoading(true);
    void findYoutubeFullMovie(data.Title, data.Year).then((hit) => {
      if (!cancelled) {
        setYt(hit);
        setYtLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [data?.Title, data?.Year]);

  if (isLoading) {
    return (
      <AppShell>
        <div className="mx-auto max-w-5xl px-4 py-16 text-center text-muted-foreground">Loading…</div>
      </AppShell>
    );
  }
  if (error || !data) {
    return (
      <AppShell>
        <div className="mx-auto max-w-5xl px-4 py-16 text-center">
          <p className="text-destructive">Could not load this title.</p>
          <Button asChild className="mt-4" variant="outline">
            <Link to="/">Back home</Link>
          </Button>
        </div>
      </AppShell>
    );
  }

  const poster = omdbPoster(data.Poster);
  const rating = data.imdbRating && data.imdbRating !== "N/A" ? data.imdbRating : "—";

  return (
    <AppShell>
      <div className="relative">
        <div
          className="absolute inset-0 h-72 md:h-96 bg-cover bg-center opacity-30"
          style={{ backgroundImage: `url(${poster !== PLACEHOLDER_BACKDROP ? poster : ""})` }}
        />
        <div className="absolute inset-0 h-72 md:h-96 bg-gradient-to-b from-black/40 via-background/80 to-background" />
        <div className="relative mx-auto max-w-5xl px-4 pt-8 pb-12 md:px-6">
          <Button asChild variant="ghost" size="sm" className="mb-4 rounded-full">
            <Link to="/">
              <ArrowLeft className="size-4 mr-1" /> Back
            </Link>
          </Button>
          <div className="flex flex-col md:flex-row gap-6">
            <img
              src={poster}
              alt={data.Title}
              className="w-40 md:w-56 rounded-2xl border border-border/60 shadow-2xl object-cover aspect-[2/3]"
            />
            <div className="flex-1 min-w-0">
              <h1 className="text-2xl md:text-4xl font-extrabold tracking-tight">{data.Title}</h1>
              <p className="mt-2 text-sm text-muted-foreground flex flex-wrap gap-2 items-center">
                <span>{data.Year}</span>
                {data.Runtime && data.Runtime !== "N/A" ? <span>· {data.Runtime}</span> : null}
                {data.Rated && data.Rated !== "N/A" ? <span>· {data.Rated}</span> : null}
                <span className="inline-flex items-center gap-1 text-gold">
                  <Star className="size-3.5 fill-gold" /> {rating}
                </span>
              </p>
              <p className="mt-2 text-xs text-muted-foreground">{data.Genre}</p>
              <p className="mt-4 text-sm leading-relaxed text-foreground/90">{data.Plot}</p>
              <p className="mt-3 text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">Director:</span> {data.Director}
                <br />
                <span className="font-semibold text-foreground">Cast:</span> {data.Actors}
              </p>

              <div className="mt-6 flex flex-wrap gap-2">
                {yt ? (
                  <>
                    <Button asChild className="rounded-full glow-emerald">
                      <a href={`https://www.youtube.com/watch?v=${yt.id}`} target="_blank" rel="noreferrer">
                        <Play className="size-4 mr-1 fill-current" /> Watch full movie
                      </a>
                    </Button>
                    <Button asChild variant="secondary" className="rounded-full">
                      <a href={`https://www.youtube.com/watch?v=${yt.id}`} target="_blank" rel="noreferrer">
                        <Download className="size-4 mr-1" /> Open on YouTube
                      </a>
                    </Button>
                  </>
                ) : (
                  <Button disabled className="rounded-full" variant="secondary">
                    {ytLoading ? "Finding full movie…" : "Full movie not found on YouTube"}
                  </Button>
                )}
              </div>
              {yt && (
                <div className="mt-6 aspect-video w-full max-w-3xl overflow-hidden rounded-2xl border border-border/50 bg-black">
                  <iframe
                    title={yt.title}
                    src={`https://www.youtube.com/embed/${yt.id}?rel=0`}
                    className="h-full w-full"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
