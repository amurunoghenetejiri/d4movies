import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Download, HardDriveDownload } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import type { Movie } from "@/lib/movies";
import { QUALITY_OPTIONS, type MovieSource } from "@/lib/movie-sources";
import { startMovieDownload } from "@/lib/download-manager";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Props = {
  movie: Movie;
  sources: MovieSource[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

function qualityOrder(quality: string) {
  const index = QUALITY_OPTIONS.indexOf(quality as (typeof QUALITY_OPTIONS)[number]);
  return index < 0 ? QUALITY_OPTIONS.length : index;
}

export function MovieDownloadDialog({ movie, sources, open, onOpenChange }: Props) {
  const { user } = useAuth();
  const [season, setSeason] = useState<number | null>(null);
  const [episode, setEpisode] = useState<number | "all">("all");
  const [quality, setQuality] = useState("");
  const [starting, setStarting] = useState(false);

  const seasons = useMemo(
    () => [...new Set(sources.map((source) => source.season).filter((value): value is number => value != null && value > 0))].sort((a, b) => a - b),
    [sources],
  );
  const isSeries = seasons.length > 0 || /series|drama|anime/i.test(movie.category);

  useEffect(() => {
    setSeason((current) => (current != null && seasons.includes(current) ? current : seasons[0] ?? null));
  }, [seasons]);

  const episodes = useMemo(
    () => [...new Set(sources
      .filter((source) => source.season === season && source.episode != null)
      .map((source) => source.episode as number))].sort((a, b) => a - b),
    [sources, season],
  );

  useEffect(() => {
    setEpisode((current) => (current !== "all" && episodes.includes(current) ? current : episodes[0] ?? "all"));
  }, [episodes]);

  const matchingSources = useMemo(() => sources.filter((source) => {
    if (seasons.length > 0) {
      if (source.season !== season) return false;
      if (episode === "all") return source.episode == null;
      return source.episode === episode;
    }
    return source.season == null && source.episode == null;
  }), [sources, seasons.length, season, episode]);

  const fallbackSource: MovieSource | undefined = !isSeries && matchingSources.length === 0 && movie.movieUrl
    ? {
        id: `movie-url-${movie.dbId}`,
        movie_id: movie.dbId,
        quality: movie.quality,
        url: movie.movieUrl,
        label: movie.quality,
      }
    : undefined;

  const availableSources = matchingSources.length > 0 ? matchingSources : fallbackSource ? [fallbackSource] : [];
  const qualities = useMemo(
    () => [...new Set(availableSources.map((source) => source.quality))]
      .sort((a, b) => qualityOrder(a) - qualityOrder(b) || a.localeCompare(b)),
    [availableSources],
  );

  useEffect(() => {
    setQuality((current) => (qualities.includes(current) ? current : qualities[0] ?? ""));
  }, [qualities]);

  const selectedSource = availableSources.find((source) => source.quality === quality) ?? availableSources[0];

  const begin = async () => {
    if (!user) return;
    if (!selectedSource) {
      toast.error("No downloadable file is available for this selection.");
      return;
    }
    setStarting(true);
    try {
      const result = await startMovieDownload({ movie, source: selectedSource }, user.id);
      if (result === "device") {
        toast.success("Download started — you can keep streaming.");
      } else if (result === "browser") {
        toast.success("Download sent to your browser — you can keep streaming.");
      }
      if (result !== "cancelled") onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not start the download.");
    } finally {
      setStarting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md gap-0 overflow-hidden p-0">
        <div className="border-b border-border px-5 pb-4 pt-5">
          <DialogHeader className="text-left">
            <DialogTitle className="flex items-center gap-2 text-xl">
              <span className="grid size-9 place-items-center rounded-lg bg-primary/10 text-primary">
                <HardDriveDownload className="size-5" />
              </span>
              Download movie
            </DialogTitle>
            <DialogDescription className="line-clamp-2 pt-1">{movie.title}</DialogDescription>
          </DialogHeader>
        </div>

        <div className="space-y-4 px-5 py-5">
          {isSeries && seasons.length > 0 && (
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1.5 text-sm font-medium">
                Season
                <Select value={season == null ? "" : String(season)} onValueChange={(value) => {
                  setSeason(Number(value));
                  setEpisode("all");
                }}>
                  <SelectTrigger aria-label="Download season"><SelectValue placeholder="Choose season" /></SelectTrigger>
                  <SelectContent>
                    {seasons.map((value) => <SelectItem key={value} value={String(value)}>Season {value}</SelectItem>)}
                  </SelectContent>
                </Select>
              </label>
              <label className="space-y-1.5 text-sm font-medium">
                Episode
                <Select value={episode === "all" ? "all" : String(episode)} onValueChange={(value) => setEpisode(value === "all" ? "all" : Number(value))}>
                  <SelectTrigger aria-label="Download episode"><SelectValue placeholder="Choose episode" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Full season</SelectItem>
                    {episodes.map((value) => <SelectItem key={value} value={String(value)}>Episode {String(value).padStart(2, "0")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </label>
            </div>
          )}

          <label className="block space-y-1.5 text-sm font-medium">
            Video quality
            <Select value={quality} onValueChange={setQuality} disabled={qualities.length === 0}>
              <SelectTrigger aria-label="Download quality"><SelectValue placeholder="Choose quality" /></SelectTrigger>
              <SelectContent>
                {qualities.map((value) => (
                  <SelectItem key={value} value={value}>{value}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>

          {selectedSource ? (
            <div className="flex items-center justify-between gap-3 border-t border-border pt-3 text-xs text-muted-foreground">
              <span className="min-w-0 truncate">{selectedSource.label || selectedSource.quality}</span>
              <span className="shrink-0 rounded-md bg-primary/10 px-2 py-1 font-semibold text-primary">{selectedSource.quality}</span>
            </div>
          ) : (
            <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm text-muted-foreground">
              {isSeries ? "No file is available for this season or episode yet." : "No downloadable file is available for this title yet."}
            </p>
          )}

          {!user && (
            <p className="text-sm text-muted-foreground">Sign in to keep this file in your Downloads page.</p>
          )}
        </div>

        <DialogFooter className="border-t border-border bg-muted/20 px-5 py-4 sm:flex-row">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          {user ? (
            <Button type="button" onClick={begin} disabled={!selectedSource || starting}>
              <Download className="size-4" />
              {starting ? "Starting…" : "Start download"}
            </Button>
          ) : (
            <Button asChild>
              <Link to="/login">Sign in</Link>
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}