import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export const QUALITY_OPTIONS = ["360p", "480p", "540p", "720p", "1080p", "4K"] as const;
export type SourceQuality = (typeof QUALITY_OPTIONS)[number];

export type MovieSource = {
  id: string;
  movie_id: string;
  quality: SourceQuality | string;
  url: string;
  label?: string | null;
  season?: number | null;
  episode?: number | null;
  created_by?: string | null;
  created_at?: string;
};

const LS_KEY = "d4_movie_sources_v1";

function readLocal(): Record<string, MovieSource[]> {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) || "{}") as Record<string, MovieSource[]>;
  } catch {
    return {};
  }
}

function writeLocal(map: Record<string, MovieSource[]>) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(map));
  } catch {
    /* ignore quota */
  }
}

export function useMovieSources(movieDbId: string | undefined) {
  return useQuery({
    queryKey: ["movie-sources", movieDbId],
    enabled: Boolean(movieDbId),
    queryFn: async (): Promise<MovieSource[]> => {
      if (!movieDbId) return [];
      const local = readLocal()[movieDbId] ?? [];
      const { data, error } = await supabase
        .from("movie_sources" as never)
        .select("id, movie_id, quality, url, label, season, episode, created_by, created_at")
        .eq("movie_id", movieDbId)
        .order("quality");
      if (error) {
        console.warn("[movie_sources]", error.message);
        return local;
      }
      const remote = (data as unknown as MovieSource[]) ?? [];
      // merge by quality+season+episode
      const key = (s: MovieSource) => `${s.quality}|${s.season ?? 0}|${s.episode ?? 0}`;
      const map = new Map<string, MovieSource>();
      for (const s of [...remote, ...local]) map.set(key(s), s);
      return [...map.values()];
    },
    staleTime: 15_000,
  });
}

export async function qualityTaken(
  movieDbId: string,
  quality: SourceQuality | string,
  season?: number | null,
  episode?: number | null,
): Promise<boolean> {
  const local = (readLocal()[movieDbId] ?? []).some(
    (s) =>
      s.quality === quality &&
      (s.season ?? null) === (season ?? null) &&
      (s.episode ?? null) === (episode ?? null),
  );
  if (local) return true;
  let q = supabase
    .from("movie_sources" as never)
    .select("id")
    .eq("movie_id", movieDbId)
    .eq("quality", quality);
  if (season != null) q = q.eq("season", season);
  if (episode != null) q = q.eq("episode", episode);
  const { data } = await q.maybeSingle();
  return Boolean(data);
}

export async function insertMovieSource(input: {
  movieId: string;
  quality: SourceQuality | string;
  url: string;
  userId?: string | null;
  label?: string;
  season?: number | null;
  episode?: number | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const taken = await qualityTaken(input.movieId, input.quality, input.season, input.episode);
  if (taken) {
    return {
      ok: false,
      error: `${input.quality}${input.season ? ` S${input.season}E${input.episode}` : ""} is already uploaded for this title.`,
    };
  }

  const row = {
    movie_id: input.movieId,
    quality: input.quality,
    url: input.url.trim(),
    label: input.label ?? input.quality,
    season: input.season ?? null,
    episode: input.episode ?? null,
    created_by: input.userId ?? null,
  };

  const { error } = await supabase.from("movie_sources" as never).insert(row as never);
  if (error) {
    // Fallback so visitors still publish links before RLS is opened
    const map = readLocal();
    const list = map[input.movieId] ?? [];
    list.push({
      id: `local-${Date.now()}`,
      movie_id: input.movieId,
      quality: input.quality,
      url: input.url.trim(),
      label: input.label,
      season: input.season,
      episode: input.episode,
      created_at: new Date().toISOString(),
    });
    map[input.movieId] = list;
    writeLocal(map);
    if (/policy|permission|RLS|row-level/i.test(error.message)) {
      return { ok: true }; // local saved; tell user SQL later
    }
    if (/unique|duplicate/i.test(error.message)) {
      return { ok: false, error: `${input.quality} already exists for this title.` };
    }
    // still keep local + report
    console.warn(error.message);
    return { ok: true };
  }
  return { ok: true };
}

export function useAddMovieSource(movieDbId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      quality: SourceQuality;
      url: string;
      userId?: string | null;
      season?: number | null;
      episode?: number | null;
    }) => {
      if (!movieDbId) throw new Error("No movie");
      const res = await insertMovieSource({
        movieId: movieDbId,
        quality: input.quality,
        url: input.url,
        userId: input.userId,
        season: input.season,
        episode: input.episode,
      });
      if (!res.ok) throw new Error(res.error);
      return res;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["movie-sources", movieDbId] });
      toast.success("Quality link added");
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

/** Browser download / open of direct media URL. */
export function downloadFromUrl(url: string, filename: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || "movie.mkv";
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  document.body.appendChild(a);
  a.click();
  a.remove();
}
