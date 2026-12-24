import { Link } from "@tanstack/react-router";
import { Play, Star } from "lucide-react";
import { tmdbPoster, type TmdbItem } from "@/lib/tmdb";
import { useUploadedByTmdb } from "@/lib/movies";

function norm(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** MovieBox-sized poster card */
export function TmdbCard({ item, size = "sm", fill }: { item: TmdbItem; size?: "sm" | "md" | "lg"; fill?: boolean }) {
  const width =
    size === "lg"
      ? "w-[34vw] max-w-[150px] min-w-[110px] sm:w-32 md:w-36"
      : size === "md"
        ? "w-[32vw] max-w-[140px] min-w-[100px] sm:w-28 md:w-32"
        : "w-[30vw] max-w-[130px] min-w-[96px] sm:w-28 md:w-32";
  const title =
    (item as { title?: string; name?: string }).title ??
    (item as { name?: string }).name ??
    "Untitled";
  const date = item.release_date ?? item.first_air_date ?? "";
  const year = date ? new Date(date).getFullYear() : "";
  // Prefer explicit media_type; fall back to first_air_date ⇒ TV
  const mediaType: "tv" | "movie" =
    item.media_type === "tv" || (!item.media_type && !!item.first_air_date && !item.release_date)
      ? "tv"
      : "movie";

  const uploaded = useUploadedByTmdb();
  const local = item.id != null ? uploaded.get(item.id) : undefined;
  const localOk =
    !!local &&
    (norm(local.title).includes(norm(title).slice(0, 10)) ||
      norm(title).includes(norm(local.title).slice(0, 10)));

  if (localOk && local) {
    return (
      <Link to="/movie/$id" params={{ id: local.id }} className={`group relative ${fill ? "w-full" : "shrink-0 " + width} block`}>
        <CardBody title={title} year={year} poster={item.poster_path} vote={item.vote_average} />
      </Link>
    );
  }

  return (
    <Link
      to="/tmdb/$id"
      params={{ id: String(item.id) }}
      search={{ type: mediaType }}
      className={`group relative ${fill ? "w-full" : "shrink-0 " + width} block`}
    >
      <CardBody title={title} year={year} poster={item.poster_path} vote={item.vote_average} />
    </Link>
  );
}

function CardBody({
  title, year, poster, vote,
}: { title: string; year: string | number; poster: string | null; vote: number }) {
  return (
    <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-muted ring-1 ring-white/5">
      <img
        src={tmdbPoster(poster)}
        alt={title}
        loading="lazy"
        className="h-full w-full object-cover transition-transform duration-400 group-hover:scale-105"
        onError={(e) => {
          (e.target as HTMLImageElement).style.opacity = "0.35";
        }}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
      {vote > 0 && (
        <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-0.5 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold backdrop-blur-sm">
          <Star className="size-2.5 fill-gold text-gold" /> {vote.toFixed(1)}
        </span>
      )}
      <div className="absolute inset-0 grid place-items-center opacity-0 group-hover:opacity-100 transition-opacity">
        <span className="grid size-10 place-items-center rounded-full bg-primary/90 text-primary-foreground shadow-lg">
          <Play className="size-4 fill-current" />
        </span>
      </div>
      <div className="absolute bottom-0 inset-x-0 p-2">
        <h3 className="text-[11px] sm:text-xs font-semibold line-clamp-2 leading-snug text-white">{title}</h3>
        {year ? <p className="text-[10px] text-white/70">{year}</p> : null}
      </div>
    </div>
  );
}
