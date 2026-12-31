import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Film, Link2, Plus, Trash2 } from "lucide-react";

type MovieOption = { id: string; title: string; slug: string; release_year: number | null };

function extractEmbedUrl(value: string): string {
  const raw = value.trim();
  if (!raw) throw new Error("Paste an iframe URL or iframe HTML.");

  // Accept a complete iframe tag, including multiline HTML and either quote style.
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
  const [embedInput, setEmbedInput] = useState("");
  const [provider, setProvider] = useState("");
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState<{id:string; title:string; url:string; label:string}[]>([]);
  const [loaded, setLoaded] = useState(false);

  const selected = useMemo(() => movies.find((m) => m.id === movieId), [movies, movieId]);

  const loadMovies = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.from("movies").select("id,title,slug,release_year").order("title").limit(1000);
      if (error) throw error;
      setMovies((data || []) as MovieOption[]);
      setLoaded(true);
    } catch (e:any) { toast.error(e?.message || "Could not load movies"); }
    finally { setLoading(false); }
  };

  const loadSaved = async () => {
    try {
      const { data, error } = await supabase.from("movie_sources").select("id,movie_id,url,label,quality").eq("quality", "IFRAME").order("created_at", {ascending:false}).limit(200);
      if (error) throw error;
      const rows = (data || []) as any[];
      const byId = new Map(movies.map((m) => [m.id, m.title]));
      setSaved(rows.map((r) => ({id:r.id,title:byId.get(r.movie_id) || "Movie",url:r.url,label:r.label || "External iframe"})));
    } catch { /* existing source table may be protected by RLS */ }
  };

  const add = async () => {
    if (!movieId) return toast.error("Choose a movie first.");
    let url = "";
    try { url = extractEmbedUrl(embedInput); }
    catch (e:any) { return toast.error(e?.message || "Enter a valid iframe URL or iframe HTML."); }
    setLoading(true);
    try {
      const { error } = await supabase.from("movie_sources").insert({
        movie_id: movieId, quality: "IFRAME", url, label: provider.trim() || "External iframe",
        season: null, episode: null,
      } as any);
      if (error) throw error;
      toast.success("External iframe saved for this movie.");
      setEmbedInput(""); setProvider("");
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
    <p className="text-xs text-muted-foreground">Add an authorised external embed for a movie that has no working D4 video file. Paste either the iframe URL or the complete iframe HTML. D4 extracts and stores only the iframe src URL.</p>
    <div className="grid gap-2 sm:grid-cols-2">
      <select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={movieId} onChange={(e)=>setMovieId(e.target.value)} onFocus={()=>{if(!loaded) void loadMovies();}}>
        <option value="">Select movie…</option>{movies.map((m)=><option key={m.id} value={m.id}>{m.title}{m.release_year ? ` (${m.release_year})` : ""}</option>)}
      </select>
      <Input value={provider} onChange={(e)=>setProvider(e.target.value)} placeholder="Provider name (e.g. Official partner)" />
    </div>
    <textarea value={embedInput} onChange={(e)=>setEmbedInput(e.target.value)} rows={4} placeholder={'Paste iframe URL or full code:\n<iframe src="https://provider.example/embed/123"></iframe>'} className="w-full rounded-xl border border-input bg-background px-3 py-3 text-sm font-mono"/>
    <div className="flex flex-wrap gap-2"><Button onClick={add} disabled={loading || !movieId || !embedInput.trim()} className="rounded-full"><Plus className="size-4 mr-1"/> Save iframe</Button><Button variant="outline" onClick={()=>{if(!loaded) void loadMovies(); else void loadSaved();}} disabled={loading} className="rounded-full">Refresh list</Button></div>
    {saved.length>0 && <div className="space-y-2"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Saved iframe sources</p>{saved.map((s)=><div key={s.id} className="flex items-center gap-2 rounded-xl border border-white/10 p-3"><Film className="size-4 text-primary shrink-0"/><div className="min-w-0 flex-1"><p className="text-sm font-medium">{s.title} · {s.label}</p><p className="text-xs text-muted-foreground truncate">{s.url}</p></div><button onClick={()=>void remove(s.id)} className="rounded-lg p-2 hover:bg-white/10" aria-label="Remove iframe"><Trash2 className="size-4"/></button></div>)}</div>}
  </section>;
}
