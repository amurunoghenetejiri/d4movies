import { createFileRoute, Link, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Play, Trash2, Download, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import {
  listGuestDownloads,
  removeGuestDownload,
  subscribeGuestDownloads,
  enqueueGuestDownload,
  formatBytes,
  type GuestDownload,
} from "@/lib/guest-downloads";
import { toast } from "sonner";

type Search = {
  start?: string;
  title?: string;
  url?: string;
  poster?: string;
  year?: string;
  quality?: string;
};

export const Route = createFileRoute("/downloads")({
  validateSearch: (s: Record<string, unknown>): Search => ({
    start: typeof s.start === "string" ? s.start : undefined,
    title: typeof s.title === "string" ? s.title : undefined,
    url: typeof s.url === "string" ? s.url : undefined,
    poster: typeof s.poster === "string" ? s.poster : undefined,
    year: typeof s.year === "string" ? s.year : undefined,
    quality: typeof s.quality === "string" ? s.quality : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Downloads — D4MOVIES" },
      { name: "description", content: "Download movies with live progress — no account required." },
    ],
  }),
  component: Downloads,
});

function Downloads() {
  const search = Route.useSearch();
  const [items, setItems] = useState<GuestDownload[]>([]);

  useEffect(() => {
    const refresh = () => setItems(listGuestDownloads());
    refresh();
    return subscribeGuestDownloads(refresh);
  }, []);

  // Auto-start download when navigated from movie page
  useEffect(() => {
    if (search.start === "1" && search.url && search.title) {
      const exists = listGuestDownloads().some(
        (d) => d.sourceUrl === search.url && (d.status === "downloading" || d.status === "queued"),
      );
      if (!exists) {
        enqueueGuestDownload({
          title: search.title,
          sourceUrl: search.url,
          poster: search.poster,
          year: search.year ? Number(search.year) : null,
          quality: search.quality || "HD",
        });
        toast.success("Download started");
      }
      // Clear query so refresh doesn't re-queue
      window.history.replaceState({}, "", "/downloads");
    }
  }, [search.start, search.url, search.title, search.poster, search.year, search.quality]);

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl px-4 py-4 pb-24">
        <PageHeader
          compact
          kicker="Library"
          title="Downloads"
          subtitle="No sign-in needed. Track progress and save files to your device."
        />

        <div className="mt-4 space-y-3">
          {items.length === 0 && (
            <div className="glass rounded-2xl p-10 text-center text-muted-foreground">
              <Download className="mx-auto size-10 opacity-40 mb-3" />
              <p className="font-medium text-foreground">No downloads yet</p>
              <p className="text-sm mt-1">Open a movie and tap Download to start.</p>
              <Button asChild className="mt-4 rounded-full glow-emerald">
                <Link to="/">Browse movies</Link>
              </Button>
            </div>
          )}

          {items.map((it) => (
            <DownloadCard key={it.id} item={it} onRemove={() => removeGuestDownload(it.id)} />
          ))}
        </div>
      </div>
    </AppShell>
  );
}

function DownloadCard({ item, onRemove }: { item: GuestDownload; onRemove: () => void }) {
  const pct = Math.max(0, Math.min(100, item.progress));
  return (
    <div className="glass rounded-2xl p-3 flex gap-3 items-stretch">
      <div className="w-16 h-24 rounded-lg overflow-hidden bg-muted shrink-0">
        {item.poster ? (
          <img src={item.poster} alt="" className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full grid place-items-center text-xs text-muted-foreground">No art</div>
        )}
      </div>
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <div className="font-semibold truncate">{item.title}</div>
            <div className="text-[11px] text-muted-foreground">
              {item.year ? `${item.year} · ` : ""}
              {item.quality}
              {item.totalBytes != null
                ? ` · ${formatBytes(item.downloadedBytes)} / ${formatBytes(item.totalBytes)}`
                : item.downloadedBytes
                  ? ` · ${formatBytes(item.downloadedBytes)}`
                  : ""}
            </div>
          </div>
          <StatusIcon status={item.status} />
        </div>

        {/* Progress */}
        <div className="mt-2.5 h-2 rounded-full bg-white/10 overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${pct}%`,
              background: "linear-gradient(90deg, #00C853, #FFD700)",
            }}
          />
        </div>
        <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground">
          <span className="capitalize">
            {item.status === "error" ? item.error || "Error" : item.status}
          </span>
          <span className="tabular-nums font-semibold text-foreground">{pct}%</span>
        </div>

        <div className="mt-2 flex gap-2">
          {item.status === "ready" && (
            <Button size="sm" className="rounded-full h-8 text-xs glow-emerald" asChild>
              <a
                href={item.sourceUrl}
                download={item.fileName}
                onClick={(e) => {
                  // Prefer re-fetch save via proxy if blob gone
                  e.preventDefault();
                  enqueueGuestDownload({
                    title: item.title,
                    sourceUrl: item.sourceUrl,
                    poster: item.poster,
                    year: item.year,
                    quality: item.quality,
                    fileName: item.fileName,
                  });
                  toast.message("Saving again…");
                }}
              >
                <Play className="size-3.5" /> Save again
              </a>
            </Button>
          )}
          <Button size="sm" variant="ghost" className="rounded-full h-8 text-xs text-destructive" onClick={onRemove}>
            <Trash2 className="size-3.5" /> Remove
          </Button>
        </div>
      </div>
    </div>
  );
}

function StatusIcon({ status }: { status: GuestDownload["status"] }) {
  if (status === "downloading" || status === "queued") {
    return <Loader2 className="size-5 text-primary animate-spin shrink-0" />;
  }
  if (status === "ready") {
    return <CheckCircle2 className="size-5 text-primary shrink-0" />;
  }
  if (status === "error") {
    return <AlertCircle className="size-5 text-destructive shrink-0" />;
  }
  return null;
}
