import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Star, Play } from "lucide-react";
import { useMemo, useState } from "react";
import { useAllMovies } from "@/lib/movies";
import {
  CATALOG_META,
  matchLocalMovies,
  mergeCatalog,
  type CatalogItem,
  type CatalogSlug,
} from "@/lib/catalog-categories";
import { fetchCatalogSlug } from "@/lib/catalog-fetch";
import { titlePlaceholder } from "@/lib/poster-resolver";

export function useCatalogCategory(slug: CatalogSlug) {
  return useQuery({
    queryKey: ["catalog", slug],
    queryFn: () => fetchCatalogSlug(slug),
    staleTime: 30 * 60_000,
    gcTime: 6 * 60 * 60_000,
    retry: 1,
    refetchOnWindowFocus: false,
  });
}

function SkeletonCard() {
  return (
    <div className="shrink-0 w-[30vw] max-w-[130px] min-w-[96px] sm:w-28 md:w-32 animate-pulse">
      <div className="aspect-[2/3] rounded-xl bg-muted/80" />
      <div className="mt-1.5 h-3 w-[80%] rounded bg-muted/60" />
      <div className="mt-1 h-2.5 w-1/2 rounded bg-muted/40" />
    </div>
  );
}

function CatalogCard({ item }: { item: CatalogItem }) {
  const [src, setSrc] = useState(item.poster || titlePlaceholder(item.title, item.year));

  const mediaType: "tv" | "movie" =
    item.mediaType === "movie"
      ? "movie"
      : item.mediaType === "tv"
        ? "tv"
        : item.type === "Movie"
          ? "movie"
          : "tv";

  const className =
    "group relative shrink-0 w-[30vw] max-w-[130px] min-w-[96px] sm:w-28 md:w-32 block";

  const body = (
    <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-muted ring-1 ring-white/5">
      <img
        src={src}
        alt={item.title}
        loading="lazy"
        decoding="async"
        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        onError={() => setSrc(titlePlaceholder(item.title, item.year))}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent" />
      {item.rating > 0 && (
        <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-0.5 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold backdrop-blur-sm">
          <Star className="size-2.5 fill-gold text-gold" /> {Number(item.rating).toFixed(1)}
        </span>
      )}
      {item.playable && (
        <span className="absolute right-1.5 top-1.5 rounded-md bg-primary px-1.5 py-0.5 text-[9px] font-bold text-primary-foreground">
          PLAY
        </span>
      )}
      <div className="absolute inset-0 grid place-items-center opacity-0 group-hover:opacity-100 transition-opacity">
        <span className="grid size-10 place-items-center rounded-full bg-primary/90 text-primary-foreground shadow-lg">
          <Play className="size-4 fill-current" />
        </span>
      </div>
      <div className="absolute bottom-0 inset-x-0 p-2">
        <h3 className="text-[11px] sm:text-xs font-semibold line-clamp-2 leading-snug text-white">{item.title}</h3>
        <p className="text-[10px] text-white/70">
          {item.year || ""}{item.type ? ` · ${item.type}` : ""}
        </p>
      </div>
    </div>
  );

  if (item.playable && item.localId) {
    return (
      <Link to="/movie/$id" params={{ id: item.localId }} className={className}>
        {body}
      </Link>
    );
  }
  if (item.anilistId) {
    return (
      <Link to="/anilist/$id" params={{ id: String(item.anilistId) }} className={className}>
        {body}
      </Link>
    );
  }
  if (item.tmdbId) {
    return (
      <Link
        to="/tmdb/$id"
        params={{ id: String(item.tmdbId) }}
        search={{ type: mediaType }}
        className={className}
      >
        {body}
      </Link>
    );
  }
  return (
    <Link to="/search" search={{ q: item.title }} className={className}>
      {body}
    </Link>
  );
}

export function CatalogRow({ slug }: { slug: CatalogSlug }) {
  const meta = CATALOG_META[slug];
  const movies = useAllMovies();
  const remote = useCatalogCategory(slug);

  const items = useMemo(() => {
    try {
      const local = matchLocalMovies(movies, slug);
      if (remote.isError && !(remote.data?.length) && local.length === 0) return [];
      return mergeCatalog(local, remote.data ?? [], 24);
    } catch {
      return [];
    }
  }, [movies, remote.data, remote.isError, slug]);

  if (remote.isError && items.length === 0) return null;
  if (!remote.isLoading && items.length === 0) return null;

  return (
    <section className="px-3 md:px-5">
      <div className="mb-2 flex items-end justify-between gap-3">
        <div>
          <h2 className="text-base md:text-lg font-bold tracking-tight">{meta.title}</h2>
          <p className="text-[11px] text-muted-foreground">{meta.subtitle}</p>
        </div>
        <Link
          to="/category/$slug"
          params={{ slug }}
          className="text-xs font-semibold text-primary shrink-0 hover:underline"
        >
          View All
        </Link>
      </div>
      <div className="flex gap-2.5 overflow-x-auto pb-1 scrollbar-none">
        {remote.isLoading && items.length === 0
          ? Array.from({ length: 8 }).map((_, i) => <SkeletonCard key={i} />)
          : items.map((it) => <CatalogCard key={it.key} item={it} />)}
      </div>
    </section>
  );
}
