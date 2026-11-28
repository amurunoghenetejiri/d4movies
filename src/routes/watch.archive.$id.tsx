import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { getArchiveMovie } from "@/lib/archive-movies";
import { ArrowLeft, Download, Pause, Play, SkipBack, SkipForward, Sun, Volume2, VolumeX } from "lucide-react";

export const Route = createFileRoute("/watch/archive/$id")({
  head: ({ params }) => ({
    meta: [{ title: `Watch — D4MOVIES` }, { name: "robots", content: "noindex" }],
  }),
  component: ArchiveWatch,
});

function ArchiveWatch() {
  const { id } = Route.useParams();
  const m = getArchiveMovie(id);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(false);
  const [brightness, setBrightness] = useState(1);
  const [vol, setVol] = useState(0.9);
  const [hint, setHint] = useState<string | null>(null);
  const lastTap = useRef(0);

  useEffect(() => {
    const v = videoRef.current;
    if (v) v.volume = vol;
  }, [vol]);

  if (!m) {
    return (
      <div className="min-h-dvh grid place-items-center bg-black text-muted-foreground">
        Title not found. <Link to="/" className="text-primary ml-2">Home</Link>
      </div>
    );
  }

  const flash = (t: string) => {
    setHint(t);
    window.setTimeout(() => setHint(null), 700);
  };

  const seek = (delta: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min((v.duration || 0) - 1, v.currentTime + delta));
    flash(delta > 0 ? `+${delta}s` : `${delta}s`);
  };

  const onTap = (e: React.MouseEvent | React.TouchEvent) => {
    const now = Date.now();
    const clientX = "touches" in e ? e.changedTouches[0]?.clientX ?? 0 : (e as React.MouseEvent).clientX;
    const w = window.innerWidth;
    if (now - lastTap.current < 280) {
      if (clientX < w * 0.35) seek(-10);
      else if (clientX > w * 0.65) seek(10);
      else {
        const v = videoRef.current;
        if (v) {
          if (v.paused) { v.play(); setPlaying(true); }
          else { v.pause(); setPlaying(false); }
        }
      }
      lastTap.current = 0;
    } else {
      lastTap.current = now;
    }
  };

  return (
    <div className="fixed inset-0 z-[80] bg-black flex flex-col">
      <div className="absolute top-0 inset-x-0 z-20 flex items-center gap-2 p-3 bg-gradient-to-b from-black/80 to-transparent">
        <Link to="/" className="grid size-9 place-items-center rounded-full bg-white/10">
          <ArrowLeft className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-sm truncate">{m.title}</div>
          <div className="text-[10px] text-muted-foreground">{m.year} · Free to watch</div>
        </div>
        <a
          href={m.downloadUrl}
          download
          className="grid size-9 place-items-center rounded-full bg-white/10"
          aria-label="Download"
        >
          <Download className="size-4" />
        </a>
      </div>

      <div
        className="flex-1 relative grid place-items-center"
        onClick={onTap}
        onTouchEnd={onTap}
        style={{ filter: `brightness(${brightness})` }}
      >
        <video
          ref={videoRef}
          src={m.streamUrl}
          className="max-h-full max-w-full w-full"
          playsInline
          autoPlay
          controls={false}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        />
        {hint && (
          <div className="absolute text-2xl font-bold text-white drop-shadow-lg pointer-events-none">{hint}</div>
        )}
      </div>

      <div className="z-20 p-3 pb-6 bg-gradient-to-t from-black via-black/90 to-transparent space-y-3">
        <div className="flex items-center justify-center gap-4">
          <button type="button" onClick={() => seek(-10)} className="grid size-10 place-items-center rounded-full bg-white/10">
            <SkipBack className="size-5" />
          </button>
          <button
            type="button"
            onClick={() => {
              const v = videoRef.current;
              if (!v) return;
              if (v.paused) { void v.play(); setPlaying(true); }
              else { v.pause(); setPlaying(false); }
            }}
            className="grid size-14 place-items-center rounded-full bg-primary text-primary-foreground"
          >
            {playing ? <Pause className="size-6 fill-current" /> : <Play className="size-6 fill-current" />}
          </button>
          <button type="button" onClick={() => seek(10)} className="grid size-10 place-items-center rounded-full bg-white/10">
            <SkipForward className="size-5" />
          </button>
        </div>
        <div className="flex items-center gap-3 max-w-lg mx-auto">
          <button type="button" onClick={() => { setMuted((m) => !m); if (videoRef.current) videoRef.current.muted = !muted; }}>
            {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
          </button>
          <input type="range" min={0} max={1} step={0.05} value={muted ? 0 : vol} onChange={(e) => { setVol(Number(e.target.value)); setMuted(false); if (videoRef.current) videoRef.current.muted = false; }} className="flex-1" />
          <Sun className="size-4" />
          <input type="range" min={0.5} max={1.5} step={0.05} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} className="w-24" />
        </div>
        <p className="text-center text-[10px] text-muted-foreground">Double-tap left/right to skip · Drag volume & brightness</p>
      </div>
    </div>
  );
}
