import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Play, Info, Star } from "lucide-react";
import type { Movie } from "@/lib/movies";
import { Button } from "@/components/ui/button";

/** Compact hero (~MovieBox height) — not full-viewport. */
export function HeroCarousel({ movies }: { movies: Movie[] }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!movies.length) return;
    const t = setInterval(() => setI((v) => (v + 1) % movies.length), 5500);
    return () => clearInterval(t);
  }, [movies.length]);
  if (!movies.length) return null;
  const m = movies[i] ?? movies[0];

  return (
    <section className="relative w-full overflow-hidden rounded-none md:rounded-b-2xl -mt-10 md:-mt-11">
      <div className="relative aspect-[9/14] sm:aspect-[16/11] md:aspect-[21/9] max-h-[62vh] md:max-h-[70vh] min-h-[360px] sm:min-h-[400px] w-full">
        {movies.map((mv, idx) => (
          <div
            key={mv.id}
            className={`absolute inset-0 transition-opacity duration-700 ${idx === i ? "opacity-100" : "opacity-0"}`}
          >
            <img
              src={mv.backdrop || mv.poster}
              alt=""
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-background via-background/50 to-transparent" />
            <div className="absolute inset-0 bg-gradient-to-r from-background/80 via-transparent to-transparent" />
          </div>
        ))}

        <div className="absolute inset-x-0 bottom-0 z-10 px-4 pb-4 pt-16 md:px-6 md:pb-6">
          <div key={m.id} className="max-w-xl animate-fade-up">
            <span className="text-[10px] uppercase tracking-widest text-primary font-semibold">
              Featured
            </span>
            <h1 className="mt-1 text-2xl sm:text-3xl md:text-4xl font-bold leading-tight line-clamp-2">
              <span className="text-gradient-emerald">{m.title}</span>
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              {m.rating > 0 && (
                <span className="flex items-center gap-0.5 text-foreground">
                  <Star className="size-3 fill-gold text-gold" /> {m.rating}
                </span>
              )}
              <span>{m.year}</span>
              {m.genres[0] && <span>• {m.genres[0]}</span>}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button asChild size="sm" className="rounded-full h-9 px-4 glow-emerald text-sm">
                <Link to="/watch/$id" params={{ id: m.id }}>
                  <Play className="size-3.5 fill-current" /> Watch
                </Link>
              </Button>
              <Button asChild size="sm" variant="secondary" className="rounded-full h-9 px-4 text-sm">
                <Link to="/movie/$id/info" params={{ id: m.id }}>
                  <Info className="size-3.5" /> Info
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Dots */}
      <div className="flex justify-center gap-1.5 py-2">
        {movies.slice(0, 8).map((_, idx) => (
          <button
            key={idx}
            type="button"
            aria-label={`Slide ${idx + 1}`}
            onClick={() => setI(idx)}
            className={`h-1 rounded-full transition-all ${
              idx === i ? "w-5 bg-primary" : "w-1.5 bg-white/25"
            }`}
          />
        ))}
      </div>
    </section>
  );
}
