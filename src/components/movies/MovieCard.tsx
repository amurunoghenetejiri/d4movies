import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Play, Star } from "lucide-react";
import type { Movie } from "@/lib/movies";

type Props = {
  movie?: Movie;
  /** alias used across the app */
  m?: Movie;
  /** MovieBox-style: poster + title + year only */
  compact?: boolean;
  size?: "sm" | "md";
};

export function MovieCard({ movie, m: mProp, compact = true, size = "sm" }: Props) {
  const m = movie ?? mProp;
  if (!m?.id) return null;
  const [hover, setHover] = useState(false);
  const w =
    size === "sm"
      ? "w-[30vw] max-w-[140px] min-w-[100px] sm:w-28 md:w-32"
      : "w-[36vw] max-w-[160px] min-w-[110px] sm:w-32 md:w-36";

  return (
    <div
      className={`group relative shrink-0 ${w}`}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <Link to="/movie/$id" params={{ id: m.id }} className="block">
        <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-muted ring-1 ring-white/5">
          <img
            src={m.poster}
            alt={m.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-400 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
          {m.rating > 0 && (
            <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-0.5 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold backdrop-blur-sm">
              <Star className="size-2.5 fill-gold text-gold" /> {m.rating}
            </span>
          )}
          <div
            className={`absolute inset-0 grid place-items-center transition-opacity ${
              hover ? "opacity-100" : "opacity-0"
            }`}
          >
            <span className="grid size-10 place-items-center rounded-full bg-primary/90 text-primary-foreground shadow-lg">
              <Play className="size-4 fill-current" />
            </span>
          </div>
          <div className="absolute bottom-0 inset-x-0 p-2">
            <h3 className="text-[11px] sm:text-xs font-semibold line-clamp-2 leading-snug text-white">
              {m.title}
            </h3>
            {!compact && (
              <p className="text-[10px] text-white/70">{m.year}</p>
            )}
            {compact && (
              <p className="text-[10px] text-white/70">{m.year}</p>
            )}
          </div>
        </div>
      </Link>
    </div>
  );
}
