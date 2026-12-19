import { useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { TmdbCard } from "./TmdbCard";
import type { TmdbItem } from "@/lib/tmdb";

export function TmdbRow({
  title,
  subtitle,
  items,
  loading,
}: {
  title: string;
  subtitle?: string;
  items: TmdbItem[] | undefined;
  loading?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (dir: 1 | -1) =>
    ref.current?.scrollBy({ left: dir * (ref.current.clientWidth * 0.8), behavior: "smooth" });

  if (!loading && (!items || items.length === 0)) return null;

  return (
    <section className="relative px-3 md:px-5">
      <div className="mb-2 flex items-end justify-between">
        <div>
          <h2 className="text-base md:text-lg font-bold tracking-tight">{title}</h2>
          {subtitle && <p className="text-[11px] text-muted-foreground">{subtitle}</p>}
        </div>
        <div className="hidden md:flex gap-1">
          <button type="button" onClick={() => scroll(-1)} className="size-8 rounded-full glass grid place-items-center hover:bg-white/10" aria-label="Prev">
            <ChevronLeft className="size-4" />
          </button>
          <button type="button" onClick={() => scroll(1)} className="size-8 rounded-full glass grid place-items-center hover:bg-white/10" aria-label="Next">
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>
      <div ref={ref} className="flex gap-2.5 overflow-x-auto scroll-smooth pb-1 no-scrollbar">
        {loading
          ? Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="w-[30vw] max-w-[130px] aspect-[2/3] rounded-xl bg-white/5 animate-pulse shrink-0" />
            ))
          : items!.map((it) => <TmdbCard key={it.id} item={it} size="sm" />)}
      </div>
    </section>
  );
}
