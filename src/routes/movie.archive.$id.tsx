import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { getArchiveMovie } from "@/lib/archive-movies";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Download, Play, Star, Subtitles } from "lucide-react";
import { useState } from "react";

export const Route = createFileRoute("/movie/archive/$id")({
  head: ({ params }) => {
    const m = getArchiveMovie(params.id);
    return {
      meta: [
        { title: m ? `${m.title} — D4MOVIES` : "Movie — D4MOVIES" },
        { name: "description", content: m?.description ?? "Watch free on D4MOVIES" },
      ],
    };
  },
  component: ArchiveMovieDetail,
});

function ArchiveMovieDetail() {
  const { id } = Route.useParams();
  const m = getArchiveMovie(id);
  const nav = useNavigate();
  const [quality, setQuality] = useState(m?.qualities[0]?.label ?? "Auto");

  if (!m) {
    return (
      <AppShell>
        <div className="pt-32 text-center text-muted-foreground">
          Movie not found.{" "}
          <Link to="/" className="text-primary">
            Home
          </Link>
        </div>
      </AppShell>
    );
  }

  const selected = m.qualities.find((q) => q.label === quality) ?? m.qualities[0];

  const watch = () => {
    nav({
      to: "/watch/archive/$id",
      params: { id: m.id },
      search: { q: selected?.label },
    });
  };

  return (
    <AppShell>
      <div className="relative min-h-[52vh] md:min-h-[60vh]">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{
            backgroundImage: `url(${m.backdrop || m.poster})`,
            filter: "brightness(0.35)",
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/80 to-transparent" />
        <div className="relative mx-auto max-w-7xl px-4 md:px-6 pt-24 md:pt-28 pb-10 flex flex-col md:flex-row gap-6 md:gap-10">
          <div className="shrink-0 w-36 md:w-52 mx-auto md:mx-0">
            <img
              src={m.poster}
              alt={m.title}
              className="w-full rounded-2xl border border-border/50 shadow-2xl object-cover aspect-[2/3] bg-muted"
            />
          </div>
          <div className="flex-1 min-w-0 space-y-4">
            <Link to="/search" search={{ q: m.title }} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
              <ArrowLeft className="size-3.5" /> Back
            </Link>
            <h1 className="text-2xl md:text-4xl font-bold leading-tight">{m.title}</h1>
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span>{m.year}</span>
              {m.runtime && <span>· {m.runtime}</span>}
              {m.rating != null && (
                <span className="inline-flex items-center gap-1 text-gold">
                  <Star className="size-3.5 fill-gold" /> {m.rating.toFixed(1)}
                </span>
              )}
              {m.genres.map((g) => (
                <span key={g} className="px-2 py-0.5 rounded-full glass text-xs">
                  {g}
                </span>
              ))}
            </div>
            <p className="text-sm md:text-base text-muted-foreground max-w-2xl leading-relaxed">{m.description}</p>
            {m.director && (
              <p className="text-sm">
                <span className="text-muted-foreground">Director · </span>
                {m.director}
              </p>
            )}
            {m.cast.length > 0 && (
              <p className="text-sm">
                <span className="text-muted-foreground">Cast · </span>
                {m.cast.join(", ")}
              </p>
            )}

            {/* Quality picker */}
            <div className="pt-1">
              <div className="text-xs uppercase tracking-wider text-muted-foreground mb-2">Quality</div>
              <div className="flex flex-wrap gap-2">
                {m.qualities.map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => setQuality(q.label)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold border transition ${
                      quality === q.label
                        ? "bg-primary text-primary-foreground border-primary"
                        : "border-border/60 bg-card/40 hover:border-primary/50"
                    }`}
                  >
                    {q.label}
                    {q.sizeMb ? ` · ${q.sizeMb}MB` : ""}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <Button size="lg" className="rounded-full glow-emerald gap-2 px-6" onClick={watch}>
                <Play className="size-5 fill-current" /> Play movie
              </Button>
              <Button size="lg" variant="secondary" className="rounded-full gap-2" asChild>
                <a href={selected?.url ?? m.downloadUrl} download target="_blank" rel="noreferrer">
                  <Download className="size-4" /> Download
                </a>
              </Button>
              <Button size="lg" variant="ghost" className="rounded-full gap-2" disabled title="Subtitles coming soon">
                <Subtitles className="size-4" /> Subtitles
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Streams inside D4MOVIES — free public-domain title. Never opens an external site.
            </p>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
