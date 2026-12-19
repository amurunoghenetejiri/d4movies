import type { Movie } from "@/lib/movies";
import { MovieCard } from "./MovieCard";

export function MovieRow({
  title,
  subtitle,
  movies,
  compact = true,
}: {
  title: string;
  subtitle?: string;
  movies: Movie[];
  compact?: boolean;
}) {
  if (!movies.length) return null;
  return (
    <section className="px-3 md:px-5">
      <div className="mb-2">
        <h2 className="text-base md:text-lg font-bold tracking-tight">{title}</h2>
        {subtitle ? (
          <p className="text-[11px] text-muted-foreground">{subtitle}</p>
        ) : null}
      </div>
      <div className="flex gap-2.5 overflow-x-auto pb-1 scrollbar-none -mx-0.5 px-0.5">
        {movies.map((m) => (
          <MovieCard key={m.id} movie={m} compact={compact} />
        ))}
      </div>
    </section>
  );
}
