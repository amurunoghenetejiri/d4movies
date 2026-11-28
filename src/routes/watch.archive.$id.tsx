import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { getArchiveMovie } from "@/lib/archive-movies";
import {
  ArrowLeft, Download, Maximize, Minimize, Pause, Play,
  SkipBack, SkipForward, Sun, Volume2, VolumeX, Settings2,
} from "lucide-react";
import { z } from "zod";

const searchSchema = z.object({ q: z.string().optional().catch(undefined) });

export const Route = createFileRoute("/watch/archive/$id")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [{ title: `Watch — D4MOVIES` }, { name: "robots", content: "noindex" }],
  }),
  component: ArchiveWatch,
});

function ArchiveWatch() {
  const { id } = Route.useParams();
  const { q: qualityPref } = Route.useSearch();
  const m = getArchiveMovie(id);
  const videoRef = useRef<HTMLVideoElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(false);
  const [vol, setVol] = useState(0.9);
  const [brightness, setBrightness] = useState(1);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [showUI, setShowUI] = useState(true);
  const [hint, setHint] = useState<string | null>(null);
  const [fs, setFs] = useState(false);
  const [showQual, setShowQual] = useState(false);
  const [src, setSrc] = useState("");
  const [quality, setQuality] = useState("");
  const lastTap = useRef(0);
  const hideT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!m) return;
    const pick =
      m.qualities.find((x) => x.label === qualityPref) ||
      m.qualities[0];
    setQuality(pick?.label ?? "Auto");
    setSrc(pick?.url ?? m.streamUrl);
  }, [m, qualityPref]);

  useEffect(() => {
    const v = videoRef.current;
    if (v) v.volume = muted ? 0 : vol;
  }, [vol, muted]);

  useEffect(() => {
    const onFs = () => setFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const bumpUI = () => {
    setShowUI(true);
    if (hideT.current) clearTimeout(hideT.current);
    hideT.current = setTimeout(() => setShowUI(false), 3200);
  };

  if (!m) {
    return (
      <div className="min-h-dvh grid place-items-center bg-black text-muted-foreground">
        Title not found.{" "}
        <Link to="/" className="text-primary ml-2">
          Home
        </Link>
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
    v.currentTime = Math.max(0, Math.min((v.duration || 0) - 0.5, v.currentTime + delta));
    flash(delta > 0 ? `+${delta}s` : `${delta}s`);
  };

  const toggle = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      void v.play();
      setPlaying(true);
    } else {
      v.pause();
      setPlaying(false);
    }
  };

  const onTap = (e: React.MouseEvent | React.TouchEvent) => {
    bumpUI();
    const now = Date.now();
    const clientX =
      "changedTouches" in e ? e.changedTouches[0]?.clientX ?? 0 : (e as React.MouseEvent).clientX;
    const w = window.innerWidth;
    if (now - lastTap.current < 280) {
      if (clientX < w * 0.33) seek(-10);
      else if (clientX > w * 0.66) seek(10);
      else toggle();
      lastTap.current = 0;
    } else {
      lastTap.current = now;
    }
  };

  const fmt = (s: number) => {
    if (!isFinite(s)) return "0:00";
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  const changeQuality = (label: string) => {
    const v = videoRef.current;
    const t = v?.currentTime ?? 0;
    const q = m.qualities.find((x) => x.label === label);
    if (!q) return;
    setQuality(label);
    setSrc(q.url);
    setShowQual(false);
    flash(label);
    requestAnimationFrame(() => {
      const nv = videoRef.current;
      if (nv) {
        nv.currentTime = t;
        void nv.play();
        setPlaying(true);
      }
    });
  };

  return (
    <div ref={shellRef} className="fixed inset-0 z-[90] bg-black flex flex-col select-none">
      {/* Top bar */}
      <div
        className={`absolute top-0 inset-x-0 z-30 flex items-center gap-2 p-3 bg-gradient-to-b from-black/90 to-transparent transition-opacity ${
          showUI ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      >
        <Link
          to="/movie/archive/$id"
          params={{ id: m.id }}
          className="grid size-10 place-items-center rounded-full bg-white/10 backdrop-blur"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-sm truncate">{m.title}</div>
          <div className="text-[10px] text-white/60">
            {m.year} · {quality || "Auto"} · D4MOVIES player
          </div>
        </div>
        <a
          href={src || m.downloadUrl}
          download
          className="grid size-10 place-items-center rounded-full bg-white/10"
          aria-label="Download"
        >
          <Download className="size-4" />
        </a>
        <button
          type="button"
          className="grid size-10 place-items-center rounded-full bg-white/10"
          onClick={() => setShowQual((s) => !s)}
        >
          <Settings2 className="size-4" />
        </button>
      </div>

      {showQual && (
        <div className="absolute top-14 right-3 z-40 rounded-2xl border border-white/15 bg-black/90 backdrop-blur p-2 min-w-[140px] shadow-2xl">
          <div className="text-[10px] uppercase tracking-wider text-white/50 px-2 py-1">Quality</div>
          {m.qualities.map((q) => (
            <button
              key={q.label}
              type="button"
              onClick={() => changeQuality(q.label)}
              className={`w-full text-left px-3 py-2 rounded-xl text-sm ${
                quality === q.label ? "bg-primary text-primary-foreground" : "hover:bg-white/10"
              }`}
            >
              {q.label}
              {q.sizeMb ? ` · ${q.sizeMb}MB` : ""}
            </button>
          ))}
        </div>
      )}

      {/* Video stage */}
      <div
        className="flex-1 relative grid place-items-center bg-black"
        onClick={onTap}
        onTouchEnd={onTap}
        style={{ filter: `brightness(${brightness})` }}
      >
        {src && (
          <video
            key={src}
            ref={videoRef}
            src={src}
            className="max-h-full max-w-full w-full h-full object-contain"
            playsInline
            autoPlay
            controls={false}
            crossOrigin="anonymous"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onTimeUpdate={() => {
              const v = videoRef.current;
              if (!v) return;
              setProgress(v.currentTime);
              setDuration(v.duration || 0);
            }}
            onLoadedMetadata={() => {
              const v = videoRef.current;
              if (v) setDuration(v.duration || 0);
            }}
            onError={() =>
              setErr("Could not load this stream. Try another quality or download.")
            }
            onCanPlay={() => setErr(null)}
          />
        )}
        {hint && (
          <div className="absolute text-3xl font-bold text-white drop-shadow-lg pointer-events-none">
            {hint}
          </div>
        )}
        {err && (
          <div className="absolute bottom-24 left-4 right-4 text-center text-sm text-red-300 bg-black/70 rounded-xl p-3">
            {err}
          </div>
        )}
      </div>

      {/* Controls */}
      <div
        className={`z-30 p-3 pb-6 bg-gradient-to-t from-black via-black/95 to-transparent space-y-3 transition-opacity ${
          showUI ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      >
        <input
          type="range"
          min={0}
          max={duration || 1}
          step={0.1}
          value={progress}
          onChange={(e) => {
            const t = Number(e.target.value);
            setProgress(t);
            if (videoRef.current) videoRef.current.currentTime = t;
          }}
          className="w-full accent-emerald-400"
        />
        <div className="flex justify-between text-[10px] text-white/50 px-0.5">
          <span>{fmt(progress)}</span>
          <span>{fmt(duration)}</span>
        </div>

        <div className="flex items-center justify-center gap-5">
          <button type="button" onClick={() => seek(-10)} className="grid size-11 place-items-center rounded-full bg-white/10">
            <SkipBack className="size-5" />
          </button>
          <button
            type="button"
            onClick={toggle}
            className="grid size-14 place-items-center rounded-full bg-emerald-500 text-black shadow-[0_0_30px_rgba(16,185,129,0.5)]"
          >
            {playing ? <Pause className="size-6 fill-current" /> : <Play className="size-6 fill-current ml-0.5" />}
          </button>
          <button type="button" onClick={() => seek(10)} className="grid size-11 place-items-center rounded-full bg-white/10">
            <SkipForward className="size-5" />
          </button>
        </div>

        <div className="flex items-center gap-3 max-w-lg mx-auto">
          <button
            type="button"
            onClick={() => {
              setMuted((x) => !x);
              if (videoRef.current) videoRef.current.muted = !muted;
            }}
          >
            {muted || vol === 0 ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : vol}
            onChange={(e) => {
              setVol(Number(e.target.value));
              setMuted(false);
              if (videoRef.current) videoRef.current.muted = false;
            }}
            className="flex-1 accent-emerald-400"
          />
          <Sun className="size-4 text-white/70" />
          <input
            type="range"
            min={0.5}
            max={1.4}
            step={0.05}
            value={brightness}
            onChange={(e) => setBrightness(Number(e.target.value))}
            className="w-20 accent-emerald-400"
          />
          <button
            type="button"
            className="grid size-9 place-items-center rounded-full bg-white/10"
            onClick={() => {
              const el = shellRef.current;
              if (!el) return;
              if (document.fullscreenElement) void document.exitFullscreen();
              else void el.requestFullscreen();
            }}
          >
            {fs ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
          </button>
        </div>
        <p className="text-center text-[10px] text-white/40">
          Double-tap left/right to skip · Tap center to play/pause
        </p>
      </div>
    </div>
  );
}
