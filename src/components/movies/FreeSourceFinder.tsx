import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Play, Search, ExternalLink } from "lucide-react";

type Source = {
  id: string;
  title: string;
  year?: string;
  provider: string;
  url: string;
  pageUrl: string;
  license: string;
  attribution?: string;
};

type Result = { sources?: Source[]; checked?: string[]; note?: string; error?: string };

export function FreeSourceFinder({ title, onPlay }: { title: string; onPlay: (url: string) => void }) {
  const [sources, setSources] = useState<Source[]>([]);
  const [busy, setBusy] = useState(true);
  const [message, setMessage] = useState("Checking free, openly licensed sources…");

  useEffect(() => {
    let active = true;
    const run = async () => {
      setBusy(true);
      try {
        const response = await fetch(`/api/free-sources?title=${encodeURIComponent(title)}`, { cache: "no-store" });
        const data = await response.json() as Result;
        if (!response.ok) throw new Error(data.error || "Source search failed.");
        if (!active) return;
        setSources(data.sources ?? []);
        setMessage(data.note || "Search complete.");
      } catch (error) {
        if (active) setMessage(error instanceof Error ? error.message : "Source search failed.");
      } finally {
        if (active) setBusy(false);
      }
    };
    void run();
    return () => { active = false; };
  }, [title]);

  return (
    <section className="mt-4 rounded-2xl border border-white/10 bg-white/[0.035] p-3 sm:p-4">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Search className="size-4 text-primary" />
        Free source search
        <span className="ml-auto rounded-full border border-white/10 px-2 py-0.5 text-[10px] text-muted-foreground">No visitor account</span>
      </div>
      <p className="mt-1 text-[11px] text-muted-foreground">Checking Internet Archive’s Prelinger collection and openly licensed videos on Wikimedia Commons.</p>
      {busy ? <p className="mt-3 text-xs text-muted-foreground">{message}</p> : null}
      {!busy && sources.length > 0 ? (
        <div className="mt-3 space-y-2">
          {sources.map((source) => (
            <div key={source.id} className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/10 p-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold">{source.title}</p>
                <p className="mt-0.5 text-[10px] text-muted-foreground">{source.provider}{source.year ? ` · ${source.year}` : ""} · {source.license}</p>
                {source.attribution ? <p className="mt-0.5 truncate text-[10px] text-muted-foreground">Credit: {source.attribution}</p> : null}
                <a href={source.pageUrl} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-[10px] text-primary underline">Licence / source page <ExternalLink className="size-3" /></a>
              </div>
              <Button size="sm" className="h-8 shrink-0 rounded-full text-xs" onClick={() => onPlay(source.url)}>
                <Play className="mr-1 size-3" /> Play
              </Button>
            </div>
          ))}
        </div>
      ) : null}
      {!busy && sources.length === 0 ? <p className="mt-3 text-xs text-muted-foreground">{message}</p> : null}
      <p className="mt-2 text-[10px] text-muted-foreground">These are legal free/archive sources, so they mainly contain classics and independently released films—not guaranteed new cinema releases.</p>
    </section>
  );
}
