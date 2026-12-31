import { useState } from "react";
import { ExternalLink, Maximize2 } from "lucide-react";

export function ExternalEmbedPlayer({ src, title, provider }: { src: string; title: string; provider?: string | null }) {
  const [failed, setFailed] = useState(false);
  let safeSrc = "";
  try {
    const url = new URL(src);
    if (url.protocol === "https:") safeSrc = url.toString();
  } catch { /* invalid saved source */ }

  if (!safeSrc || failed) return <div className="aspect-video w-full rounded-2xl border border-white/10 bg-black flex flex-col items-center justify-center gap-3 p-5 text-center"><p className="text-sm text-white/75">This external player could not be displayed.</p>{safeSrc && <a href={safeSrc} target="_blank" rel="noopener noreferrer" className="text-sm text-primary underline">Open provider player <ExternalLink className="inline size-3"/></a>}</div>;

  return <div className="relative w-full overflow-hidden rounded-xl bg-black aspect-video">
    <iframe
      src={safeSrc}
      title={`${title} — ${provider || "External player"}`}
      className="absolute inset-0 h-full w-full border-0"
      allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
      referrerPolicy="strict-origin"
      allowFullScreen
      onError={()=>setFailed(true)}
    />
    <a href={safeSrc} target="_blank" rel="noopener noreferrer" aria-label="Open external player" title="Open external player" className="absolute right-2 top-2 z-10 rounded-lg bg-black/65 p-2 text-white/80 hover:text-white"><Maximize2 className="size-4"/></a>
  </div>;
}
