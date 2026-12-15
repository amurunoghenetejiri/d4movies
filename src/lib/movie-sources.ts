import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export const QUALITY_OPTIONS = ["360p", "480p", "720p", "1080p", "4K"] as const;
export type SourceQuality = (typeof QUALITY_OPTIONS)[number];

export type MovieSource = {
  id: string;
  movie_id: string;
  quality: SourceQuality;
  url: string;
  label?: string | null;
  created_by?: string | null;
  created_at?: string;
};

export function useMovieSources(movieDbId: string | undefined) {
  return useQuery({
    queryKey: ["movie-sources", movieDbId],
    enabled: Boolean(movieDbId),
    queryFn: async (): Promise<MovieSource[]> => {
      if (!movieDbId) return [];
      const { data, error } = await supabase
        .from("movie_sources" as never)
        .select("id, movie_id, quality, url, label, created_by, created_at")
        .eq("movie_id", movieDbId)
        .order("quality");
      if (error) {
        // Table may not exist yet — silent empty
        console.warn("[movie_sources]", error.message);
        return [];
      }
      return (data as unknown as MovieSource[]) ?? [];
    },
    staleTime: 30_000,
  });
}

/** True if this quality already exists for the movie. */
export async function qualityTaken(movieDbId: string, quality: SourceQuality): Promise<boolean> {
  const { data } = await supabase
    .from("movie_sources" as never)
    .select("id")
    .eq("movie_id", movieDbId)
    .eq("quality", quality)
    .maybeSingle();
  return Boolean(data);
}

export async function insertMovieSource(input: {
  movieId: string;
  quality: SourceQuality;
  url: string;
  userId: string;
  label?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const taken = await qualityTaken(input.movieId, input.quality);
  if (taken) {
    return { ok: false, error: `${input.quality} is already uploaded for this movie. Pick another quality.` };
  }
  const { error } = await supabase.from("movie_sources" as never).insert({
    movie_id: input.movieId,
    quality: input.quality,
    url: input.url.trim(),
    label: input.label ?? input.quality,
    created_by: input.userId,
  } as never);
  if (error) {
    if (/unique|duplicate/i.test(error.message)) {
      return { ok: false, error: `${input.quality} already exists for this title.` };
    }
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export function useAddMovieSource(movieDbId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { quality: SourceQuality; url: string; userId: string }) => {
      if (!movieDbId) throw new Error("No movie");
      const res = await insertMovieSource({
        movieId: movieDbId,
        quality: input.quality,
        url: input.url,
        userId: input.userId,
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

/** Trigger browser download of a direct media URL (MKV/MP4). */
export function downloadFromUrl(url: string, filename: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || "movie";
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  document.body.appendChild(a);
  a.click();
  a.remove();
}
