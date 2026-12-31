import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Film, Link2, Plus, Search, Trash2 } from "lucide-react";

type MovieOption = { id: string; title: string; slug: string; release_year: number | null };

function extractEmbedUrl(value: string): string {
  const raw = value.trim();
  if (!raw) throw new Error("Paste an iframe URL or iframe HTML.");

  const iframeTag = raw.match(/<iframe\\b[^>]*>/i)?.[0];
  const srcMatch = iframeTag?.match(/\\bsrc\\s*=\\s*(?:"([^"]+)"|'([^']+)'|([^\\s>]+))/i);
  const candidate = (srcMatch?.[1] || srcMatch?.[2] || srcMatch?.[3] || raw).trim();

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw new Error("No valid iframe src URL found. Paste the complete iframe code or a full https:// URL.");
  }
  if (url.protocol !== "https:") throw new Error("Use a secure https:// iframe URL.");
  if (url.username || url.password) throw new Error("Credentials are not allowed in embed URLs.");
  if (!url.hostname || !url.hostname.includes(".")) throw new Error("The iframe URL must contain a valid host name.");
  return url.toString();
}

export function ExternalIframeSourcesAdmin() {
  const [movies, setMovies] = useState<MovieOption[]>([]);
  const [movieId, setMovieId] = useState("");
  const [movieSearch, setMovieSearch] = useState("");
  const [embedInput, setEmbedInput] = useState("");
  const [provider, setProvider] = useState("");
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState<{id:string; title:string; url:string; label:string}[]>([]);
  const [loaded, setLoaded] = useState(false);

  const selected = useMemo(() => movies.find((m) => m.id === movieId), [movies, movieId]);
  const filteredMovies = useMemo(() => {
    const q = movieSearch.trim().toLowerCase();
    if (!q) return movies.slice(0, 30);
    return movies.filter((m) => `${m.title} ${m.release_year || ""}`.toLowerCase().includes(q)).slice(0, 50);
  }, [movies, movieSearch]);

  const loadMovies = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.from("movies")
        .select("id,title,slug,release_year").order("title").limit(5000);
      if (error) throw error;
      const list = (data || []) as MovieOption[];
      setMovies(list);
      setLoaded(true);
      return list;
    } catch (e:any) {
      toast.error(e?.message || "Could not load movies");
      return [];
    } finally { setLoading(false); }
  };

  const loadSaved = async (movieList = movies) => {
    try {
      const { data, error } = await supabase.from("movie_sources")
        .select("id,movie_id,url,label,quality")
        .eq("quality", "IFRAME")
        .order("created_at", {ascending:false})
        .limit(200);
      if (error) throw error;
      const byId = new Map(movieList.map((m) => [m.id, m.title]));
      setSaved(((data || []) as any[]).map((r) => ({
        id:r.id, title:byId.get(r.movie_id) || "Movie", url:r.url,
        label:r.label || "External iframe"
      })));
    } catch (e:any) {
      toast.error(e?.message || "Could not load saved iframe sources");
    }
  };

  useEffect(() => {
    void (async () => {
      const list = await loadMovies();
      await loadSaved(list);
    })();
  }, []);

  const add = async () => {
    if (!movieId) return toast.error("Search for and select a movie first.");
    let url = "";
    try { url = extractEmbedUrl(embedInput); }
    catch (e:any) { return toast.error(e?.message || "Enter a valid iframe URL or iframe HTML."); }
    setLoading(true);
    try {
      const { error } = await supabase.from("movie_sources").insert({
        movie_id: movieId, quality: "IFRAME", url,
        label: provider.trim() || "External iframe",
        season: null, episode: null,
      } as any);
      if (error) throw error;
      toast.success(`Iframe saved for ${selected?.title || "the selected movie"}.`);
      setEmbedInput("");
      setProvider("");
      await loadSaved();
    } catch (e:any) {
      toast.error(e?.message || "Could not save iframe. Check movie_sources permissions.");
    } finally { setLoading(false); }
  };

  const remove = async (id: string) => {
    try {
      const { error } = await supabase.from("movie_sources").delete().eq("id", id).eq("quality", "IFRAME");
      if (error) throw error;
      setSaved((old) => old.filter((x) => x.id !== id));
      toast.success("Iframe source removed.");
    } catch (e:any) { toast.error(e?.message || "Could not remove iframe."); }
  };

  return <section className="rounded-2xl border border-primary/20 bg-primary/[0.035] p-4 sm:p-5 space-y-4">
    <div className="flex items-center gap-2"><Link2 className="size-4 text-primary"/><h3 className="font-semibold">External iframe players</h3></div>
    <p className="text-xs text-muted-foreground">Search the D4MOVIES catalogue and select any movie, whether or not it has an uploaded video or direct link. Then paste an authorised iframe URL or complete iframe HTML. Only the iframe src is stored.</p>

    <div className="space-y-2">
      <label className="text-sm font-medium">1. Search and select a movie</label>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground"/>
        <Input value={movieSearch} onChange={(e)=>setMovieSearch(e.target.value)} placeholder="Search movie title or release year…" className="pl-9"/>
      </div>
      {selected && <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/40 bg-primary/10 p-3">
        <div className="min-w-0"><p className="text-sm font-semibold truncate">{selected.title}</p><p className="text-xs text-muted-foreground">{selected.release_year || "Year unknown"} · Selected movie</p></div>
        <Button type="button" size="sm" variant="ghost" onClick={()=>setMovieId("")}>Change</Button>
      </div>}
      {!selected && <div className="max-h-56 overflow-y-auto rounded-xl border border-white/10 divide-y divide-white/5">
        {filteredMovies.length ? filteredMovies.map((m)=><button type="button" key={m.id} onClick={()=>{setMovieId(m.id);setMovieSearch(`${m.title}${m.release_year ? ` (${m.release_year})` : ""}`);}} className="w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-primary/10">
          <span className="min-w-0"><span className="block text-sm font-medium truncate">{m.title}</span><span className="block text-xs text-muted-foreground">{m.release_year || "Year unknown"}</span></span>
          <span className="text-xs text-primary shrink-0">Select</span>
        </button>) : <p className="p-3 text-xs text-muted-foreground">{loading ? "Loading catalogue…" : "No matching movie found in the D4MOVIES catalogue."}</p>}
      </div>}
      <p className="text-[11px] text-muted-foreground">{movies.length} catalogue movies loaded. Movies do not need an existing video source to be selectable.</p>
    </div>

    <div className="space-y-2">
      <label className="text-sm font-medium">2. Add the external player</label>
      <Input value={provider} onChange={(e)=>setProvider(e.target.value)} placeholder="Provider name (optional)"/>
      <textarea value={embedInput} onChange={(e)=>setEmbedInput(e.target.value)} rows={5} placeholder={'Paste iframe URL or full code:\n<iframe src="https://provider.example/embed/123" width="100%" height="100%" allowfullscreen></iframe>'} className="w-full rounded-xl border border-input bg-background px-3 py-3 text-sm font-mono"/>
      <Button onClick={add} disabled={loading || !movieId || !embedInput.trim()} className="rounded-full"><Plus className="size-4 mr-1"/> Save iframe to selected movie</Button>
    </div>

    <div className="flex items-center justify-between gap-2"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Saved iframe sources</p><Button variant="outline" size="sm" onClick={()=>void loadSaved()} disabled={loading} className="rounded-full">Refresh</Button></div>
    {saved.length>0 ? <div className="space-y-2">{saved.map((s)=><div key={s.id} className="flex items-center gap-2 rounded-xl border border-white/10 p-3"><Film className="size-4 text-primary shrink-0"/><div className="min-w-0 flex-1"><p className="text-sm font-medium">{s.title} · {s.label}</p><p className="text-xs text-muted-foreground truncate">{s.url}</p></div><button onClick={()=>void remove(s.id)} className="rounded-lg p-2 hover:bg-white/10" aria-label="Remove iframe"><Trash2 className="size-4"/></button></div>)}</div> : <p className="text-xs text-muted-foreground">No iframe sources have been saved yet.</p>}
  </section>;
}
