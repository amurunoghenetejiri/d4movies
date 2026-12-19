import { useEffect, useRef, useState, useCallback } from "react";
import { ArrowLeft, Play, Pause, Maximize, Minimize } from "lucide-react";

type Props = {
  src?: string | null;
  poster?: string;
  title?: string;
  onBack?: () => void;
  className?: string;
};

/**
 * Branded player: volume (right swipe vertical), brightness (left),
 * double-tap ±10s, no pinch-zoom, no native chrome menu.
 */
export function CustomVideoPlayer({ src, poster, title, onBack, className }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [brightness, setBrightness] = useState(1);
  const [volume, setVolume] = useState(1);
  const [showUI, setShowUI] = useState(true);
  const [hint, setHint] = useState<string | null>(null);
  const [volHud, setVolHud] = useState<number | null>(null);
  const [brightHud, setBrightHud] = useState<number | null>(null);
  const [skipFlash, setSkipFlash] = useState<"back" | "fwd" | null>(null);
  const [isFs, setIsFs] = useState(false);

  const gesture = useRef<{
    mode: null | "vol" | "brightness" | "seek";
    startX: number;
    startY: number;
    startVol: number;
    startBright: number;
    startTime: number;
  }>({ mode: null, startX: 0, startY: 0, startVol: 1, startBright: 1, startTime: 0 });

  const lastTap = useRef<{ t: number; x: number }>({ t: 0, x: 0 });
  const hideT = useRef<number | null>(null);

  const flash = (msg: string) => {
    setHint(msg);
    window.setTimeout(() => setHint(null), 900);
  };

  const bumpUI = () => {
    setShowUI(true);
    if (hideT.current) window.clearTimeout(hideT.current);
    hideT.current = window.setTimeout(() => setShowUI(false), 2800);
  };

  const fmt = (s: number) => {
    if (!Number.isFinite(s)) return "0:00";
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${String(sec).padStart(2, "0")}`;
  };

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      void v.play();
      setPlaying(true);
    } else {
      v.pause();
      setPlaying(false);
    }
    bumpUI();
  }, []);

  const seekBy = (delta: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + delta));
    setSkipFlash(delta > 0 ? "fwd" : "back");
    window.setTimeout(() => setSkipFlash(null), 700);
  };

  const toggleFs = async () => {
    const el = boxRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFs(false);
      } else {
        await el.requestFullscreen();
        setIsFs(true);
      }
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    const onFs = () => setIsFs(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // Prevent browser zoom on double-tap
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const block = (e: TouchEvent) => {
      if (e.touches.length > 1) e.preventDefault();
    };
    el.addEventListener("touchmove", block, { passive: false });
    return () => el.removeEventListener("touchmove", block);
  }, []);

  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    const t = e.touches[0];
    const v = videoRef.current;
    gesture.current = {
      mode: null,
      startX: t.clientX,
      startY: t.clientY,
      startVol: v?.volume ?? volume,
      startBright: brightness,
      startTime: v?.currentTime ?? 0,
    };

    const now = Date.now();
    if (now - lastTap.current.t < 280) {
      const rect = boxRef.current?.getBoundingClientRect();
      if (rect) {
        const left = t.clientX - rect.left < rect.width / 2;
        seekBy(left ? -10 : 10);
        e.preventDefault();
      }
      lastTap.current = { t: 0, x: 0 };
      return;
    }
    lastTap.current = { t: now, x: t.clientX };
  };

  const onTouchMove = (e: React.TouchEvent) => {
    const v = videoRef.current;
    if (!v || e.touches.length !== 1) return;
    const t = e.touches[0];
    const g = gesture.current;
    const dx = t.clientX - g.startX;
    const dy = t.clientY - g.startY;
    if (!g.mode) {
      if (Math.abs(dx) < 14 && Math.abs(dy) < 14) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        const rect = boxRef.current!.getBoundingClientRect();
        g.mode = t.clientX - rect.left < rect.width / 2 ? "brightness" : "vol";
      } else {
        g.mode = "seek";
      }
    }
    if (g.mode === "vol") {
      const nv = Math.max(0, Math.min(1, g.startVol - dy / 220));
      v.volume = nv;
      setVolume(nv);
      setVolHud(nv);
    } else if (g.mode === "brightness") {
      const nb = Math.max(0.25, Math.min(1.4, g.startBright - dy / 220));
      setBrightness(nb);
      setBrightHud(nb);
    } else if (g.mode === "seek") {
      const nt = Math.max(0, Math.min(v.duration || 0, g.startTime + dx / 4));
      v.currentTime = nt;
      flash(fmt(nt));
    }
  };

  const onTouchEnd = () => {
    gesture.current.mode = null;
    window.setTimeout(() => {
      setVolHud(null);
      setBrightHud(null);
    }, 400);
  };

  return (
    <div
      ref={boxRef}
      className={`relative w-full bg-black overflow-hidden select-none touch-manipulation ${className ?? "aspect-video"}`}
      style={{ touchAction: "none" }}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onMouseMove={bumpUI}
    >
      {src ? (
        <video
          ref={videoRef}
          src={src}
          poster={poster}
          playsInline
          controls={false}
          className="h-full w-full object-contain bg-black"
          style={{ filter: `brightness(${brightness})` }}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
          onTimeUpdate={(e) => {
            const t = e.currentTarget;
            setProgress(t.duration ? (t.currentTime / t.duration) * 100 : 0);
            setDuration(t.duration || 0);
          }}
          onClick={(e) => {
            e.stopPropagation();
            // single click toggles UI / play when center
            togglePlay();
          }}
        />
      ) : (
        <div className="relative h-full w-full min-h-[200px]">
          {poster && <img src={poster} alt="" className="h-full w-full object-cover opacity-70" />}
          <div className="absolute inset-0 grid place-items-center">
            <button
              type="button"
              onClick={togglePlay}
              className="size-11 rounded-full bg-white/90 text-black grid place-items-center shadow-lg"
            >
              <Play className="size-4 fill-current ml-0.5" />
            </button>
          </div>
        </div>
      )}

      {/* Back */}
      {onBack && (
        <button
          type="button"
          aria-label="Back"
          onClick={onBack}
          className="absolute left-2 top-2 z-20 size-9 rounded-full bg-black/50 backdrop-blur-md grid place-items-center text-white border border-white/15"
        >
          <ArrowLeft className="size-4" />
        </button>
      )}

      {/* Skip flash */}
      {skipFlash && (
        <div
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 z-20 rounded-2xl bg-black/70 px-4 py-3 text-white text-sm font-bold backdrop-blur-md ${
            skipFlash === "fwd" ? "right-8" : "left-8"
          }`}
        >
          {skipFlash === "fwd" ? "+10s ››" : "‹‹ −10s"}
        </div>
      )}

      {/* Volume HUD (right) */}
      {volHud != null && (
        <div className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-2">
          <div className="h-28 w-1.5 rounded-full bg-white/20 overflow-hidden flex flex-col-reverse">
            <div
              className="w-full bg-gradient-to-t from-primary to-emerald-300 transition-all"
              style={{ height: `${Math.round(volHud * 100)}%` }}
            />
          </div>
          <span className="text-[10px] font-semibold text-white bg-black/50 px-1.5 py-0.5 rounded">
            {Math.round(volHud * 100)}%
          </span>
        </div>
      )}

      {/* Brightness HUD (left) */}
      {brightHud != null && (
        <div className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-2">
          <div className="h-28 w-1.5 rounded-full bg-white/20 overflow-hidden flex flex-col-reverse">
            <div
              className="w-full bg-gradient-to-t from-amber-300 to-yellow-100 transition-all"
              style={{ height: `${Math.round(((brightHud - 0.25) / 1.15) * 100)}%` }}
            />
          </div>
          <span className="text-[10px] font-semibold text-white bg-black/50 px-1.5 py-0.5 rounded">
            {Math.round(brightHud * 100)}%
          </span>
        </div>
      )}

      {hint && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 rounded-2xl bg-black/75 px-4 py-2 text-sm font-semibold text-white backdrop-blur-md">
          {hint}
        </div>
      )}

      {/* Controls bar */}
      <div
        className={`absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/85 to-transparent px-3 pb-2 pt-8 transition-opacity ${
          showUI || !playing ? "opacity-100" : "opacity-0"
        }`}
      >
        <input
          type="range"
          min={0}
          max={100}
          value={progress}
          onChange={(e) => {
            const v = videoRef.current;
            if (!v || !v.duration) return;
            v.currentTime = (Number(e.target.value) / 100) * v.duration;
          }}
          className="w-full h-1 accent-primary cursor-pointer"
        />
        <div className="mt-1.5 flex items-center gap-2 text-white">
          <button type="button" onClick={togglePlay} className="size-8 grid place-items-center rounded-full bg-white/15">
            {playing ? <Pause className="size-3.5 fill-current" /> : <Play className="size-3.5 fill-current ml-0.5" />}
          </button>
          <span className="text-[11px] tabular-nums text-white/80">
            {fmt(videoRef.current?.currentTime || 0)} / {fmt(duration)}
          </span>
          <span className="flex-1 truncate text-[11px] text-white/60">{title}</span>
          <button type="button" onClick={() => void toggleFs()} className="size-8 grid place-items-center rounded-full bg-white/15">
            {isFs ? <Minimize className="size-3.5" /> : <Maximize className="size-3.5" />}
          </button>
        </div>
      </div>

      {/* Center play when paused */}
      {!playing && src && (
        <button
          type="button"
          onClick={togglePlay}
          className="absolute left-1/2 top-1/2 z-[5] -translate-x-1/2 -translate-y-1/2 size-11 rounded-full bg-white/90 text-black grid place-items-center shadow-xl"
        >
          <Play className="size-4 fill-current ml-0.5" />
        </button>
      )}
    </div>
  );
}
