import { useState } from "react";
import { X } from "lucide-react";
import { tmdbProfile } from "@/lib/tmdb";

export type CastPerson = {
  id?: number | string;
  name: string;
  character?: string;
  profile_path?: string | null;
  image?: string | null;
};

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
          className="fixed inset-0 z-[80] bg-black/85 flex items-center justify-center p-4"
          onClick={() => setActive(null)}
          role="dialog"
          aria-modal
        >
          <button
            type="button"
            className="absolute top-4 right-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
            onClick={() => setActive(null)}
            aria-label="Close"
          >
            <X className="size-5" />
          </button>
          <div
            className="max-w-sm w-full text-center"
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
                className="mx-auto max-h-[70vh] rounded-2xl object-cover shadow-2xl"
              />
            )}
            <div className="mt-3 text-lg font-semibold text-white">{active.name}</div>
            {active.character ? (
              <div className="text-sm text-slate-300">{active.character}</div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
