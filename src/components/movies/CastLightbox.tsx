import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { tmdbProfile, tmdbPoster, TMDB_ENABLED, TMDB_KEY } from "@/lib/tmdb";
import { useUploadedByTmdb } from "@/lib/movies";

export type CastPerson = {
  id?: number | string;
  name: string;
  character?: string;
  profile_path?: string | null;
  image?: string | null;
};

type Credit = {
  id: number;
  title?: string;
  name?: string;
  poster_path: string | null;
  media_type?: string;
  release_date?: string;
  first_air_date?: string;
  character?: string;
};

async function fetchPersonCredits(personId: number): Promise<Credit[]> {
  if (!TMDB_ENABLED) return [];
  const url = new URL(`https://api.themoviedb.org/3/person/${personId}/combined_credits`);
  url.searchParams.set("api_key", TMDB_KEY);
  const r = await fetch(url.toString());
  if (!r.ok) return [];
  const d = (await r.json()) as { cast?: Credit[] };
  const list = (d.cast ?? []).filter((c) => c.poster_path);
  // Prefer movies, popular first
  return list
    .sort((a, b) => {
      const da = a.release_date || a.first_air_date || "";
      const db = b.release_date || b.first_air_date || "";
      return db.localeCompare(da);
    })
    .slice(0, 24);
}

function PersonFilmography({ personId }: { personId: number }) {
  const q = useQuery({
    queryKey: ["tmdb", "person-credits", personId],
    queryFn: () => fetchPersonCredits(personId),
    enabled: TMDB_ENABLED && personId > 0,
    staleTime: 10 * 60_000,
  });
  const uploaded = useUploadedByTmdb();
  const items = q.data ?? [];
  if (q.isLoading) {
    return <p className="mt-3 text-xs text-slate-400">Loading filmography…</p>;
  }
  if (!items.length) return null;
  return (
    <div className="mt-4 text-left">
      <div className="text-xs font-semibold text-white/80 mb-2">Also appears in</div>
      <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        {items.map((it) => {
          const title = it.title || it.name || "Title";
          const year = (it.release_date || it.first_air_date || "").slice(0, 4);
          const local = uploaded.get(it.id);
          const to = local
            ? ({ to: "/movie/$id" as const, params: { id: local.id } })
            : ({ to: "/tmdb/$id" as const, params: { id: String(it.id) } });
          return (
            <Link
              key={`${it.id}-${it.character || ""}`}
              {...to}
              className="shrink-0 w-[5.5rem]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="aspect-[2/3] rounded-lg overflow-hidden bg-white/10">
                <img src={tmdbPoster(it.poster_path, "w342")} alt="" className="h-full w-full object-cover" />
              </div>
              <div className="mt-1 text-[10px] text-white line-clamp-2 leading-snug">{title}</div>
              {year && <div className="text-[9px] text-slate-400">{year}</div>}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export function CastGrid({ people }: { people: CastPerson[] }) {
  const [active, setActive] = useState<CastPerson | null>(null);
  if (!people.length) return null;
  return (
    <>
      <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-thin">
        {people.map((p, i) => {
          const img =
            p.image ||
            (p.profile_path ? tmdbProfile(p.profile_path, "w185") : null);
          return (
            <button
              key={p.id ?? `${p.name}-${i}`}
              type="button"
              onClick={() => setActive(p)}
              className="shrink-0 w-24 text-center group"
            >
              <div className="mx-auto size-20 rounded-full overflow-hidden bg-white/10 ring-1 ring-white/10 group-hover:ring-primary/60 transition">
                {img ? (
                  <img src={img} alt={p.name} className="size-full object-cover" />
                ) : (
                  <div className="size-full grid place-items-center text-lg font-bold text-gold">
                    {p.name[0]?.toUpperCase()}
                  </div>
                )}
              </div>
              <div className="mt-1.5 text-xs font-medium line-clamp-2">{p.name}</div>
              {p.character ? (
                <div className="text-[10px] text-muted-foreground line-clamp-1">{p.character}</div>
              ) : null}
            </button>
          );
        })}
      </div>

      {active ? (
        <div
          className="fixed inset-0 z-[80] bg-black/90 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setActive(null)}
          role="dialog"
          aria-modal
        >
          <button
            type="button"
            className="absolute top-4 right-4 z-10 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
            onClick={() => setActive(null)}
            aria-label="Close"
          >
            <X className="size-5" />
          </button>
          <div
            className="w-full max-w-md max-h-[88vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-[#0c0c0c] border border-white/10 p-4 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            {(active.image || active.profile_path) && (
              <img
                src={
                  active.image ||
                  tmdbProfile(active.profile_path!, "h632") ||
                  ""
                }
                alt={active.name}
                className="mx-auto size-28 rounded-full object-cover shadow-2xl ring-2 ring-white/10"
              />
            )}
            <div className="mt-3 text-lg font-semibold text-white">{active.name}</div>
            {active.character ? (
              <div className="text-sm text-slate-300">{active.character}</div>
            ) : null}
            {typeof active.id === "number" && <PersonFilmography personId={active.id} />}
          </div>
        </div>
      ) : null}
    </>
  );
}
