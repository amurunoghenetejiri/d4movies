import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { useAllMovies } from "@/lib/movies";
import {
  CATALOG_META,
  isCatalogSlug,
  matchLocalMovies,
  mergeCatalog,
  type CatalogItem,
  type CatalogSlug,
} from "@/lib/catalog-categories";
import { useCatalogCategory } from "@/components/movies/CatalogRow";
import { titlePlaceholder } from "@/lib/poster-resolver";
import { Star, Play, ArrowLeft } from "lucide-react";

export const Route = createFileRoute("/category/$slug")({
  head: ({ params }) => {
    const slug = params.slug;
    const title = isCatalogSlug(slug) ? CATALOG_META[slug].title : "Category";
    return { meta: [{ title: `${title} — D4MOVIES` }] };
  },
  component: CategoryPage,
});

function CategoryPage() {
  const { slug: raw } = Route.useParams();
  if (!isCatalogSlug(raw)) {
    return (
      <AppShell>
        <div className="p-8 text-center text-muted-foreground">Unknown category.</div>
      </AppShell>
    );
  }
  const slug = raw as CatalogSlug;
  const meta = CATALOG_META[slug];
  const movies = useAllMovies();
  const remote = useCatalogCategory(slug);
  const [page, setPage] = useState(1);
  const pageSize = 24;

  const all = useMemo(() => {
    try {
      const local = matchLocalMovies(movies, slug);
      return mergeCatalog(local, remote.data ?? [], 80);
    } catch {
      return [];
    }
  }, [movies, remote.data, slug]);

  const visible = all.slice(0, page * pageSize);
  const hasMore = visible.length < all.length;

  return (
    <AppShell>
      <div className="mx-auto max-w-7xl px-4 md:px-6 py-4">
        <Link to="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3">
          <ArrowLeft className="size-4" /> Home
        </Link>
        <h1 className="text-2xl font-extrabold tracking-tight">{meta.title}</h1>
        <p className="text-sm text-muted-foreground mt-1">{meta.subtitle}</p>

        {remote.isLoading && all.length === 0 && (
          <div className="mt-6 grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7 gap-2.5">
            {Array.from({ length: 14 }).map((_, i) => (
              <div key={i} className="aspect-[2/3] rounded-xl bg-muted animate-pulse" />
            ))}
          </div>
        )}

        <div className="mt-6 grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7 gap-2.5 md:gap-3">
          {visible.map((item) => (
            <GridCard key={item.key} item={item} />
          ))}
        </div>

        {hasMore && (
          <div className="mt-8 flex justify-center">
            <button
              type="button"
              onClick={() => setPage((p) => p + 1)}
              className="rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground"
            >
              Load more
            </button>
          </div>
        )}

        {!remote.isLoading && all.length === 0 && (
          <p className="text-center text-muted-foreground py-16">No titles in this category yet.</p>
        )}
      </div>
    </AppShell>
  );
}

function GridCard({ item }: { item: CatalogItem }) {
  const [src, setSrc] = useState(item.poster || titlePlaceholder(item.title, item.year));
  const href =
    item.playable && item.localId
      ? `/movie/${item.localId}`
      : item.anilistId
        ? `/anilist/${item.anilistId}`
        : item.tmdbId
          ? `/tmdb/${item.tmdbId}`
          : `/search?q=${encodeURIComponent(item.title)}`;

  return (
    <Link to={href} className="group block">
      <div className="relative aspect-[2/3] overflow-hidden rounded-xl bg-muted ring-1 ring-white/5">
        <img
          src={src}
          alt={item.title}
          loading="lazy"
          className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
          onError={() => setSrc(titlePlaceholder(item.title, item.year))}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent" />
        {item.rating > 0 && (
          <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-0.5 rounded-md bg-black/65 px-1.5 py-0.5 text-[10px] font-semibold backdrop-blur-sm">
            <Star className="size-2.5 fill-gold text-gold" /> {Number(item.rating).toFixed(1)}
          </span>
        )}
        <span className="absolute right-1.5 top-1.5 rounded-md bg-black/65 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-white/90">
          {item.type}
        </span>
        <div className="absolute bottom-0 inset-x-0 p-2">
          <h3 className="text-[11px] font-semibold line-clamp-2 text-white">{item.title}</h3>
          {item.year ? <p className="text-[10px] text-white/70">{item.year}</p> : null}
        </div>
        <div className="absolute inset-0 grid place-items-center opacity-0 group-hover:opacity-100">
          <span className="grid size-9 place-items-center rounded-full bg-primary/90 text-primary-foreground">
            <Play className="size-3.5 fill-current" />
          </span>
        </div>
      </div>
    </Link>
  );
}
