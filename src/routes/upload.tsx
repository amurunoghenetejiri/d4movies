import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Input } from "@/components/ui/input";
import { PLACEHOLDER_BACKDROP, PLACEHOLDER_POSTER } from "@/lib/placeholders";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { UploadCloud, X, RefreshCw, Loader2, CheckCircle2, Search as SearchIcon, Film, Pause, Play, Link2, Lightbulb, Flame } from "lucide-react";
import { useTmdbSearch, useTmdbDetail, useTmdbPopular, tmdbPoster, tmdbBackdrop, tmdbYouTubeKey, extractCrew, type TmdbItem } from "@/lib/tmdb";
import { uploadManager, useUploadManager, formatBytes, formatEta } from "@/lib/upload-manager";
import { useUploadedByTmdb } from "@/lib/movies";
import type { BucketName } from "@/lib/uploads";
import { QUALITY_OPTIONS, insertMovieSource, type SourceQuality } from "@/lib/movie-sources";

export const Route = createFileRoute("/upload")({
  head: () => ({
    meta: [
      { title: "Upload — D4MOVIES" },
      { name: "description", content: "Smart upload with automatic metadata. Publish movies, TV series and anime instantly." },
      { property: "og:title", content: "Upload movie link" },
      { property: "og:description", content: "Smart, background uploads with automatic metadata." },
    ],
  }),
  component: UploadPage,
});

const CATEGORIES = ["Hollywood", "Nollywood", "Bollywood", "Korean Drama", "Chinese Drama", "Anime", "TV Series"] as const;
const QUALITIES = ["HD", "FHD", "4K"] as const;

type SlotKey = "movie" | "trailer" | "poster" | "backdrop" | "subtitle" | "thumbnail";
type Slot = { jobId?: string; url?: string; path?: string };

function UploadPage() {
  const { user, loading } = useAuth();
  const nav = useNavigate();
  const queryClient = useQueryClient();
  useUploadManager(); // subscribe to job updates

  const [title, setTitle] = useState("");
  const [originalTitle, setOriginalTitle] = useState("");
  const [description, setDescription] = useState("");
  const [genres, setGenres] = useState("Drama, Action");
  const [country, setCountry] = useState("United States");
  const [language, setLanguage] = useState("English");
  const [cast, setCast] = useState("");
  const [director, setDirector] = useState("");
  const [producer, setProducer] = useState("");
  const [year, setYear] = useState(new Date().getFullYear());
  const [duration, setDuration] = useState(120);
  const [ageRating, setAgeRating] = useState("PG-13");
  const [tags, setTags] = useState("");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("Hollywood");
  const [quality, setQuality] = useState<(typeof QUALITIES)[number]>("HD");
  const [sourceQuality, setSourceQuality] = useState<SourceQuality>("720p");
  const [directUrl, setDirectUrl] = useState("");
  const [season, setSeason] = useState(1);
  const [episode, setEpisode] = useState(1);
  type PendingSource = { url: string; quality: string; season: number; episode: number; label: string };
  const [pendingSources, setPendingSources] = useState<PendingSource[]>([]);

  const [externalRef, setExternalRef] = useState<{ id: number; media_type: "movie" | "tv" } | null>(null);
  const isSeries =
    category === "TV Series" ||
    category === "Korean Drama" ||
    category === "Chinese Drama" ||
    category === "Anime" ||
    externalRef?.media_type === "tv";
  const [posterOverride, setPosterOverride] = useState<string | null>(null);
  const [backdropOverride, setBackdropOverride] = useState<string | null>(null);
  const [trailerYt, setTrailerYt] = useState<string | null>(null);
  const [writers, setWriters] = useState<string[]>([]);
  const [imdbRating, setImdbRating] = useState(0);
  const uploadedTmdb = useUploadedByTmdb();
  const popular = useTmdbPopular();
  const [submitting, setSubmitting] = useState(false);

  const [slots, setSlots] = useState<Record<SlotKey, Slot>>({
    movie: {}, trailer: {}, poster: {}, backdrop: {}, subtitle: {}, thumbnail: {},
  });

  const setSlot = (k: SlotKey, patch: Slot) => setSlots((s) => ({ ...s, [k]: { ...s[k], ...patch } }));

  const slug = useMemo(
    () => title.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 60) + "-" + Math.random().toString(36).slice(2, 6),
    [title],
  );

  // --- Smart search + autofill ---
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 220);
    return () => clearTimeout(t);
  }, [query]);
  const search = useTmdbSearch(debounced);
  const detail = useTmdbDetail(externalRef?.id, externalRef?.media_type === "tv" ? "tv" : "movie");

  useEffect(() => {
    if (!detail.data) return;
    const d = detail.data;
    setDescription(d.overview ?? "");
    setOriginalTitle(d.original_title ?? "");
    setLanguage((d.original_language || "en").toUpperCase());
    setCountry(d.production_countries?.[0]?.name ?? country);
    setYear(Number((d.release_date ?? "").slice(0, 4)) || year);
    setDuration(d.runtime || duration);
    setGenres((d.genres ?? []).map((g) => g.name).join(", "));
    setCast((d.credits?.cast ?? []).slice(0, 15).map((c) => c.name).join(", "));
    const crew = extractCrew(d);
    if (crew.directors[0]) setDirector(crew.directors[0]);
    if (crew.producers[0]) setProducer(crew.producers[0]);
    setWriters(crew.writers);
    setPosterOverride(tmdbPoster(d.poster_path, "w500"));
    setBackdropOverride(tmdbBackdrop(d.backdrop_path, "w1280"));
    setImdbRating(Number((d as { vote_average?: number }).vote_average) || 0);
    // TV uses name / first_air_date
    const tvName = (d as { name?: string }).name;
    if (tvName && !title) setTitle(tvName);
    const air = (d as { first_air_date?: string }).first_air_date;
    if (air) setYear(Number(air.slice(0, 4)) || year);
    const epRuntime = (d as { episode_run_time?: number[] }).episode_run_time?.[0];
    if (epRuntime) setDuration(epRuntime);
    const yt = tmdbYouTubeKey(d);
    setTrailerYt(yt ? `https://www.youtube.com/watch?v=${yt}` : null);
  }, [detail.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickResult = (item: TmdbItem) => {
    const t = item.title ?? (item as unknown as { name?: string }).name ?? "";
    setTitle(t);
    setQuery(t);
    setSearchOpen(false);
    if (item.media_type === "tv") setCategory("TV Series");
    setExternalRef({ id: item.id, media_type: (item.media_type ?? "movie") as "movie" | "tv" });
    if (uploadedTmdb.has(item.id)) {
      toast.message("Title already on D4MOVIES — you can still add another quality or episode link.");
    }
  };

  // Public upload: visitors and accounts can both submit direct links.

  const startUpload = async (key: SlotKey, bucket: BucketName, kind: string, file: File) => {
    if (!user) {
      toast.error("File upload needs an account. Paste a direct movie link instead — no account required.");
      return;
    }
    const jobId = await uploadManager.enqueue({
      file,
      bucket,
      kind,
      userId: user.id,
      label: key,
    });
    setSlot(key, { jobId, url: undefined, path: undefined });
  };

  const jobFor = (key: SlotKey) => {
    const id = slots[key].jobId;
    return id ? uploadManager.get(id) : undefined;
  };

  const cancelSlot = (key: SlotKey) => {
    const id = slots[key].jobId;
    if (id) uploadManager.cancel(id);
    setSlot(key, { jobId: undefined });
  };

  const addEpisodeLink = () => {
    const url = directUrl.trim();
    if (!url) return toast.error("Paste a direct movie / episode link first");
    if (!/^https?:\/\//i.test(url)) return toast.error("Link must start with http:// or https://");
    const label = isSeries
      ? `S${String(season).padStart(2, "0")}E${String(episode).padStart(2, "0")} · ${sourceQuality}`
      : sourceQuality;
    // prevent exact duplicate URL
    if (pendingSources.some((p) => p.url === url)) return toast.message("This link is already in the list");
    setPendingSources((prev) => [
      ...prev,
      { url, quality: sourceQuality, season: isSeries ? season : 1, episode: isSeries ? episode : 1, label },
    ]);
    setDirectUrl("");
    if (isSeries) setEpisode((e) => e + 1);
    toast.success(isSeries ? `Episode added — paste the next link or publish` : "Link added — add more or publish");
  };

  const removePending = (idx: number) => {
    setPendingSources((prev) => prev.filter((_, i) => i !== idx));
  };

  const submit = async () => {
    if (!title.trim()) return toast.error("Title is required");

    const anyUploading = (Object.keys(slots) as SlotKey[]).some((k) => {
      const j = jobFor(k);
      return j && (j.status === "uploading" || j.status === "queued" || j.status === "paused");
    });
    if (anyUploading) return toast.error("Wait for uploads to finish or cancel them.");

    // Resolve URLs from finished jobs
    const finished: Record<SlotKey, { url?: string; path?: string }> = {
      movie: {}, trailer: {}, poster: {}, backdrop: {}, subtitle: {}, thumbnail: {},
    };
    (Object.keys(slots) as SlotKey[]).forEach((k) => {
      const j = jobFor(k);
      if (j?.status === "done") finished[k] = { url: j.url, path: j.path };
    });

    const posterUrl = finished.poster.url ?? posterOverride ?? PLACEHOLDER_POSTER;
    const backdropUrl = finished.backdrop.url ?? backdropOverride ?? PLACEHOLDER_BACKDROP;
    const trailerUrl = finished.trailer.url ?? trailerYt ?? null;
    // Collect all episode/movie links (queued + current field)
    const linkList: { url: string; quality: string; season: number; episode: number; label: string }[] = [
      ...pendingSources,
    ];
    if (directUrl.trim()) {
      if (!/^https?:\/\//i.test(directUrl.trim())) {
        return toast.error("Direct link must start with http:// or https://");
      }
      linkList.push({
        url: directUrl.trim(),
        quality: sourceQuality,
        season: isSeries ? season : 1,
        episode: isSeries ? episode : 1,
        label: isSeries
          ? `S${String(season).padStart(2, "0")}E${String(episode).padStart(2, "0")} · ${sourceQuality}`
          : sourceQuality,
      });
    }
    const movieUrl = finished.movie.url ?? linkList[0]?.url ?? null;

    if (!movieUrl && !trailerUrl) {
      return toast.error("Add a direct movie link (MKV/MP4), upload a file, or select a title with a trailer.");
    }

    if (!movieUrl) {
      return toast.error("Paste a direct movie link (MKV/MP4) so people can stream and download.");
    }

    setSubmitting(true);
    try {
      const tmdbId = externalRef?.id ?? null;
      let movieId: string | null = null;
      let movieSlug: string = slug;

      // Reuse existing catalogue row if this TMDB title is already listed
      if (tmdbId != null) {
        const { data: existing } = await supabase
          .from("movies")
          .select("id, slug, movie_url")
          .eq("tmdb_id", tmdbId)
          .maybeSingle();
        if (existing?.id) {
          movieId = existing.id;
          movieSlug = existing.slug;
          await supabase
            .from("movies")
            .update({
              movie_url: movieUrl,
              trailer_url: trailerUrl ?? undefined,
              poster: posterUrl,
              backdrop: backdropUrl,
              description: description || undefined,
              actors: cast.split(",").map((c) => c.trim()).filter(Boolean),
              genres: genres.split(",").map((g) => g.trim()).filter(Boolean),
              director: director || undefined,
              rating: imdbRating || undefined,
              release_year: year,
              runtime_minutes: duration,
            })
            .eq("id", existing.id);
        }
      }

      if (!movieId) {
        const payload: Record<string, unknown> = {
          title: title.trim(),
          slug,
          description,
          poster: posterUrl,
          backdrop: backdropUrl,
          trailer_url: trailerUrl,
          movie_url: movieUrl,
          subtitle_url: finished.subtitle.url ?? null,
          thumbnail: finished.thumbnail.url ?? null,
          genres: genres.split(",").map((g) => g.trim()).filter(Boolean),
          actors: cast.split(",").map((c) => c.trim()).filter(Boolean),
          director: director || null,
          producer: producer || null,
          original_title: originalTitle || null,
          language,
          country,
          release_year: year,
          category,
          quality,
          runtime_minutes: duration,
          age_rating: ageRating,
          rating: imdbRating || 0,
          tags: tags.split(",").map((t) => t.trim()).filter(Boolean),
          tmdb_id: externalRef?.id ?? null,
          writers,
          trending: false,
          featured: false,
          top_rated: imdbRating >= 7.5,
        };
        if (user?.id) payload.created_by = user.id;

        const { data: inserted, error } = await supabase
          .from("movies")
          .insert(payload)
          .select("id, slug")
          .single();
        if (error || !inserted) {
          toast.error(error?.message ?? "Failed to publish — check Supabase RLS allows public inserts on movies.");
          return;
        }
        movieId = inserted.id;
        movieSlug = inserted.slug;
      }

      // Publish every queued episode/quality link
      const sourcesToInsert =
        linkList.length > 0
          ? linkList
          : [
              {
                url: (finished.movie.url || movieUrl || "").trim(),
                quality: sourceQuality,
                season: isSeries ? season : 1,
                episode: isSeries ? episode : 1,
                label: isSeries
                  ? `S${String(season).padStart(2, "0")}E${String(episode).padStart(2, "0")} · ${sourceQuality}`
                  : sourceQuality,
              },
            ];
      for (const src of sourcesToInsert) {
        if (!src.url) continue;
        const srcRes = await insertMovieSource({
          movieId,
          quality: src.quality || sourceQuality,
          url: src.url,
          userId: user?.id ?? null,
          label: src.label,
          season: isSeries ? src.season : null,
          episode: isSeries ? src.episode : null,
        });
        if (!srcRes.ok) toast.error(srcRes.error);
      }

      const doneIds = (Object.keys(slots) as SlotKey[])
        .map((k) => jobFor(k))
        .filter((j) => j?.status === "done")
        .map((j) => j!.id);
      if (doneIds.length && user?.id) await uploadManager.attachToMovie(doneIds, movieId, user.id);

      await queryClient.invalidateQueries({ queryKey: ["movies"] });
      setPendingSources([]);
      toast.success("Published with TMDB artwork — Stream, Trailer and Download are live.");
      nav({ to: "/movie/$id", params: { id: movieSlug } });
    } finally {
      setSubmitting(false);
    }
  };

  const results = (search.data ?? [])
    .filter((r) => r.media_type === "movie" || r.media_type === "tv")
    // Prefer titles not already on the catalogue for the suggestion list
    .filter((r) => !uploadedTmdb.has(r.id))
    .slice()
    .sort((a, b) => {
      const qa = debounced.trim().toLowerCase();
      const ta = (a.title ?? (a as any).name ?? "").toLowerCase();
      const tb = (b.title ?? (b as any).name ?? "").toLowerCase();
      const score = (title: string) => {
        if (title === qa) return 0;
        if (title.startsWith(qa)) return 1;
        if (title.includes(qa)) return 2;
        // prefer closer length / year recent
        return 3;
      };
      const sa = score(ta);
      const sb = score(tb);
      if (sa !== sb) return sa - sb;
      const ya = Number((a.release_date ?? a.first_air_date ?? "0").slice(0, 4));
      const yb = Number((b.release_date ?? b.first_air_date ?? "0").slice(0, 4));
      return yb - ya;
    })
    .slice(0, 12);


  return (
    <AppShell>
      <div className="relative pb-16">
        {/* Hero backdrop */}
        <div className="absolute inset-x-0 top-0 h-[36vh] overflow-hidden pointer-events-none">
          <img
            src="https://image.tmdb.org/t/p/w1280/8Gxv8gSFCU0XGDykEGv7zR1n2ua.jpg"
            alt=""
            className="h-full w-full object-cover object-top opacity-30"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-background/30 via-background/85 to-background" />
        </div>

        <div className="relative z-10 mx-auto max-w-3xl px-4 md:px-6 pt-2 space-y-5">
          <div className="text-center pt-1">
            <h1 className="text-2xl sm:text-3xl font-bold">
              Upload <span className="text-gradient-emerald">Movie Link</span>
            </h1>
            <p className="mt-1.5 text-xs sm:text-sm text-muted-foreground max-w-md mx-auto">
              Paste a link, search for a title, or use a direct MKV/MP4 URL to add it to D4Movies.
            </p>
          </div>

        {/* Smart search card */}
        <div className="rounded-2xl border border-primary/25 bg-black/50 backdrop-blur-md p-4 shadow-[0_0_30px_-12px_rgba(0,200,83,0.35)]">
          <div className="flex items-center gap-2 text-sm font-semibold mb-2.5 text-primary">
            <Link2 className="size-4" />
            Paste Movie Link or Search
          </div>
          <div className="relative">
            <div className="flex items-center gap-2 rounded-full border border-primary/40 bg-black/40 pl-3 pr-1.5 py-1.5">
              <SearchIcon className="size-4 text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => { setQuery(e.target.value); setSearchOpen(true); }}
                onFocus={() => setSearchOpen(true)}
                placeholder="Search movies, TV series or paste link…"
                className="bg-transparent flex-1 outline-none text-sm min-w-0"
              />
              {search.isFetching && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
              {query && (
                <button type="button" onClick={() => { setQuery(""); setSearchOpen(false); }} className="p-1 rounded hover:bg-white/10">
                  <X className="size-3.5" />
                </button>
              )}
              <button type="button" className="size-9 rounded-full bg-primary text-primary-foreground grid place-items-center shrink-0" aria-label="Search">
                <SearchIcon className="size-4" />
              </button>
            </div>
            {searchOpen && debounced.length >= 2 && results.length > 0 && (
              <div className="mt-3 rounded-2xl border border-primary/30 bg-black/70 backdrop-blur-xl p-3 shadow-[0_0_40px_-12px_rgba(0,200,83,0.35)] max-h-[min(58vh,480px)] overflow-y-auto">
                <div className="mb-2.5 flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
                    Matching titles · {results.length}
                  </p>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                  {results.map((r) => {
                    const t = r.title ?? (r as unknown as { name?: string }).name ?? "Untitled";
                    const date = r.release_date ?? r.first_air_date ?? "";
                    const year = date.slice(0, 4) || "";
                    return (
                      <button
                        key={`${r.media_type}-${r.id}`}
                        type="button"
                        onClick={() => pickResult(r)}
                        className="group text-left"
                      >
                        <div className="relative aspect-[2/3] overflow-hidden rounded-xl ring-1 ring-primary/20 bg-muted">
                          <img
                            src={tmdbPoster(r.poster_path, "w342")}
                            alt=""
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-transparent" />
                          {r.vote_average > 0 && (
                            <span className="absolute left-1.5 top-1.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                              ★ {r.vote_average.toFixed(1)}
                            </span>
                          )}
                          {uploadedTmdb.has(r.id) && (
                            <span className="absolute right-1.5 top-1.5 rounded-md bg-primary px-1.5 py-0.5 text-[9px] font-bold text-primary-foreground">
                              On site
                            </span>
                          )}
                          <div className="absolute bottom-0 inset-x-0 p-1.5">
                            <p className="text-[11px] font-semibold text-white line-clamp-2 leading-snug">{t}</p>
                            <p className="text-[10px] text-white/70">
                              {r.media_type === "tv" ? "TV" : "Movie"}{year ? ` · ${year}` : ""}
                            </p>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Idle: latest / popular posters to pick */}
            {debounced.length < 2 && !externalRef && (popular.data?.length ?? 0) > 0 && (
              <div className="mt-4">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-sm font-semibold text-primary">Latest & popular to add</p>
                  <span className="text-[10px] text-muted-foreground">Tap a poster</span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 max-h-[42vh] overflow-y-auto pr-0.5">
                  {(popular.data ?? []).slice(0, 16).map((r) => {
                    const t = r.title ?? (r as any).name ?? "Untitled";
                    const year = (r.release_date || r.first_air_date || "").slice(0, 4);
                    return (
                      <button key={r.id} type="button" onClick={() => pickResult({ ...r, media_type: r.media_type || "movie" })} className="group text-left">
                        <div className="relative aspect-[2/3] overflow-hidden rounded-xl ring-1 ring-white/10 bg-muted">
                          <img src={tmdbPoster(r.poster_path, "w342")} alt="" className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300" />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                          <div className="absolute bottom-0 inset-x-0 p-1.5">
                            <p className="text-[11px] font-semibold text-white line-clamp-2">{t}</p>
                            {year && <p className="text-[10px] text-white/70">{year}</p>}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          {externalRef && (
            <div className="mt-3 flex items-center gap-3 text-xs text-muted-foreground">
              <CheckCircle2 className="size-4 text-primary" />
              Metadata imported. Fields below were auto-filled — edit anything you need.
              <button
                onClick={() => { setExternalRef(null); setPosterOverride(null); setBackdropOverride(null); setTrailerYt(null); }}
                className="ml-auto underline hover:text-foreground"
              >
                Clear
              </button>
            </div>
          )}
          {(posterOverride || backdropOverride) && (
            <div className="mt-3 flex gap-3">
              {posterOverride && <img src={posterOverride} className="w-16 h-24 object-cover rounded-lg" alt="" />}
              {backdropOverride && <img src={backdropOverride} className="flex-1 h-24 object-cover rounded-lg" alt="" />}
            </div>
          )}
        </div>
        
{externalRef && (
  <>
    {/* Files */}
        <div className="grid md:grid-cols-2 gap-4">
          <FileDrop label="Movie file (optional)" accept="video/*,.mkv" hint="MP4 / WebM / MOV / MKV — or use a direct link below" slot={slots.movie} job={jobFor("movie")} onFile={(f) => startUpload("movie", "movies", "movie", f)} onCancel={() => cancelSlot("movie")} />
          <div className="glass rounded-2xl p-4 space-y-3">
            <div className="font-semibold text-sm">Direct stream / download link</div>
            <p className="text-xs text-muted-foreground">Paste the host URL (e.g. Ninja rocks / CDN .mkv). Users will play and download from this link.</p>
            <div>
              <Label className="text-xs">Quality for this link</Label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {QUALITY_OPTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setSourceQuality(q)}
                    className={`rounded-full px-3 py-1 text-xs font-semibold border transition ${
                      sourceQuality === q
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-white/5 border-white/15 text-muted-foreground"
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1.5">
                Tap quality, paste URL, then Add link. Repeat for 480p / 720p / 1080p / 4K.
              </p>
            </div>
            <Input
              value={directUrl}
              onChange={(e) => setDirectUrl(e.target.value)}
              placeholder="https://loadedfiles.net/…/Movie.S01E01.540p.mkv"
            />
            <div className="flex flex-wrap gap-2 mt-2">
              <Button type="button" size="sm" variant="outline" className="rounded-full h-8 text-xs" onClick={addEpisodeLink}>
                {isSeries ? "Add episode link" : "Add another link"}
              </Button>
              <span className="text-[11px] text-muted-foreground self-center">
                No login needed for links · add all episodes then Publish
              </span>
            </div>
            
            {title.trim().length > 2 && (
              <ExistingQualitiesHint title={title} tmdbId={externalRef?.id} />
            )}
            {pendingSources.length > 0 && (
              <div className="mt-2 space-y-1.5 rounded-xl border border-white/10 bg-white/[0.03] p-2">
                <div className="text-[11px] font-semibold text-muted-foreground px-1">
                  Queued links ({pendingSources.length})
                </div>
                {pendingSources.map((ps, i) => (
                  <div key={`${ps.url}-${i}`} className="flex items-center gap-2 rounded-lg bg-black/30 px-2 py-1.5 text-xs">
                    <span className="shrink-0 font-semibold text-primary">{ps.label}</span>
                    <span className="truncate text-muted-foreground flex-1">{ps.url}</span>
                    <button type="button" className="text-destructive shrink-0" onClick={() => removePending(i)} aria-label="Remove">
                      <X className="size-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            {isSeries && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs">Season</Label>
                  <Input type="number" min={1} value={season} onChange={(e) => setSeason(Math.max(1, +e.target.value || 1))} />
                </div>
                <div>
                  <Label className="text-xs">Episode</Label>
                  <Input type="number" min={1} value={episode} onChange={(e) => setEpisode(Math.max(1, +e.target.value || 1))} />
                </div>
              </div>
            )}
          </div>
          </div>
        

        {/* Metadata */}
        <div className="glass rounded-3xl p-5 md:p-6 grid md:grid-cols-2 gap-4">
          <Field label="Title *"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Movie title" /></Field>
          <Field label="Original title"><Input value={originalTitle} onChange={(e) => setOriginalTitle(e.target.value)} placeholder="Original language title" /></Field>
          <Field label="Category">
            <select value={category} onChange={(e) => setCategory(e.target.value as typeof CATEGORIES[number])} className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm">
              {CATEGORIES.map((c) => <option key={c} className="bg-background">{c}</option>)}
            </select>
          </Field>
          <Field label="Quality">
            <select value={quality} onChange={(e) => setQuality(e.target.value as typeof QUALITIES[number])} className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm">
              {QUALITIES.map((q) => <option key={q} className="bg-background">{q}</option>)}
            </select>
          </Field>
          <Field label="Release year"><Input type="number" value={year} onChange={(e) => setYear(+e.target.value)} /></Field>
          <Field label="Duration (min)"><Input type="number" value={duration} onChange={(e) => setDuration(+e.target.value)} /></Field>
          <Field label="Genres (comma separated)"><Input value={genres} onChange={(e) => setGenres(e.target.value)} /></Field>
          <Field label="Tags (comma separated)"><Input value={tags} onChange={(e) => setTags(e.target.value)} /></Field>
          <Field label="Country"><Input value={country} onChange={(e) => setCountry(e.target.value)} /></Field>
          <Field label="Language"><Input value={language} onChange={(e) => setLanguage(e.target.value)} /></Field>
          <Field label="Director"><Input value={director} onChange={(e) => setDirector(e.target.value)} /></Field>
          <Field label="Producer"><Input value={producer} onChange={(e) => setProducer(e.target.value)} /></Field>
          <Field label="Age rating">
            <select value={ageRating} onChange={(e) => setAgeRating(e.target.value)} className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm">
              {["G","PG","PG-13","R","NC-17","TV-MA"].map((r) => <option key={r} className="bg-background">{r}</option>)}
            </select>
          </Field>
          <Field label="Cast (comma separated)"><Input value={cast} onChange={(e) => setCast(e.target.value)} /></Field>
          <div className="md:col-span-2">
            <Label>Description</Label>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4} placeholder="Short synopsis…" />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3">
          <Button variant="outline" onClick={() => nav({ to: "/" })} className="rounded-full">Cancel</Button>
          <Button onClick={submit} disabled={submitting} className="rounded-full glow-emerald">
            {submitting ? <><Loader2 className="animate-spin" /> Publishing…</> : "Publish now"}
          </Button>
        </div>

        <p className="text-center text-xs text-muted-foreground">
          Uploads continue in the background — feel free to browse other pages.
        </p>
          </>
        )}
        </div>
      </div>
    </AppShell>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function FileDrop({
  label, accept, hint, slot, job, onFile, onCancel,
}: {
  label: string; accept: string; hint: string;
  slot: Slot;
  job: ReturnType<typeof uploadManager.get>;
  onFile: (f: File) => void;
  onCancel: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const status = job?.status;

  return (
    <div className="glass rounded-2xl p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div>
          <div className="font-semibold text-sm">{label}</div>
          <div className="text-xs text-muted-foreground">{hint}</div>
        </div>
        {status === "done" && <CheckCircle2 className="size-5 text-primary" />}
      </div>

      {!job && (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="rounded-xl border border-dashed border-white/15 py-6 hover:bg-white/5 grid place-items-center gap-1 text-sm text-muted-foreground"
        >
          <UploadCloud className="size-5" />
          Click to select file
        </button>
      )}

      {job && (status === "uploading" || status === "queued" || status === "paused") && (
        <div className="space-y-2">
          <div className="text-xs truncate">{job.name}</div>
          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div className="h-full bg-gradient-to-r from-primary to-gold transition-all" style={{ width: `${job.progress}%` }} />
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-muted-foreground">
              {status === "uploading" && `${job.progress}% · ${formatBytes(job.speed)}/s · ${formatEta(job.eta)}`}
              {status === "queued" && "Queued…"}
              {status === "paused" && `Paused at ${job.progress}%`}
            </span>
            <div className="flex items-center gap-1">
              {status === "uploading" && (
                <button className="p-1 hover:bg-white/10 rounded" onClick={() => uploadManager.pause(job.id)} aria-label="Pause">
                  <Pause className="size-3.5" />
                </button>
              )}
              {status === "paused" && (
                <button className="p-1 hover:bg-white/10 rounded" onClick={() => uploadManager.resume(job.id)} aria-label="Resume">
                  <Play className="size-3.5" />
                </button>
              )}
              <button className="text-destructive p-1 hover:bg-white/10 rounded" onClick={onCancel} aria-label="Cancel">
                <X className="size-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {job && status === "done" && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="truncate">{job.name} · {formatBytes(job.size)}</span>
          <button onClick={onCancel} className="inline-flex items-center gap-1 hover:text-foreground">
            <X className="size-3" /> Replace
          </button>
        </div>
      )}

      {job && status === "error" && (
        <div className="space-y-2">
          <div className="text-xs text-destructive">{job.error}</div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" className="rounded-full" onClick={() => uploadManager.retry(job.id)}>
              <RefreshCw className="size-3" /> Retry
            </Button>
            <Button size="sm" variant="ghost" className="rounded-full" onClick={onCancel}>Cancel</Button>
          </div>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
    </div>
  );
}


function ExistingQualitiesHint({ title, tmdbId }: { title: string; tmdbId?: number }) {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { supabase } = await import("@/integrations/supabase/client");
        let q = supabase.from("movies").select("id, title").ilike("title", `%${title.trim()}%`).limit(5);
        const { data: movies } = await q;
        if (!movies?.length) {
          if (!cancelled) setText(null);
          return;
        }
        const ids = movies.map((m) => m.id);
        const { data: sources } = await supabase
          .from("movie_sources")
          .select("quality, movie_id")
          .in("movie_id", ids);
        const qs = Array.from(new Set((sources || []).map((s) => s.quality).filter(Boolean)));
        if (!cancelled) {
          setText(
            qs.length
              ? `Already on D4MOVIES: ${qs.join(", ")} — add other qualities only`
              : "A title with this name exists — you can add more quality links",
          );
        }
      } catch {
        if (!cancelled) setText(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [title, tmdbId]);
  if (!text) return null;
  return (
    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-100">
      {text}
    </div>
  );
}
