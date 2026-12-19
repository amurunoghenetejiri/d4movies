import { useEffect, useRef, useState } from "react";
import {
  Maximize, Minimize, Pause, Play, Volume2, VolumeX, RotateCcw,
} from "lucide-react";

type Props = {
  src: string;
  poster?: string;
  title?: string;
  className?: string;
  onBack?: () => void;
};

/**
 * Player restored from pre-redesign watch page (commit d945ca08):
 * - left vertical swipe = brightness
 * - right vertical swipe = volume
 * - horizontal swipe = seek
 * - double-tap left/right = ±10s with flash
 * - long-press = 2x speed
 * Keeps branded volume/brightness bars.
 */
export function CustomVideoPlayer({ src, poster, title, className, onBack }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [brightness, setBrightness] = useState(1);
  const [showUI, setShowUI] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);
  const [flashMsg, setFlashMsg] = useState<string | null>(null);
  const [skipFlash, setSkipFlash] = useState<"left" | "right" | null>(null);
  const [showVolBar, setShowVolBar] = useState(false);
  const [showBrightBar, setShowBrightBar] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTap = useRef<{ t: number; x: number } | null>(null);
  const gestureRef = useRef<{
    mode: null | "vol" | "brightness" | "seek";
    startX: number;
    startY: number;
    startVol: number;
    startBright: number;
    startTime: number;
  }>({ mode: null, startX: 0, startY: 0, startVol: 1, startBright: 1, startTime: 0 });
  const longPress = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [rate, setRate] = useState(1);

  const bumpUI = () => {
    setShowUI(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setShowUI(false), 3200);
  };

  const flash = (msg: string) => {
    setFlashMsg(msg);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlashMsg(null), 700);
  };

  const seekBy = (sec: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + sec));
    setSkipFlash(sec < 0 ? "left" : "right");
    flash(sec < 0 ? "-10s" : "+10s");
    setTimeout(() => setSkipFlash(null), 450);
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      void v.play().catch(() => {});
      setPlaying(true);
    } else {
      v.pause();
      setPlaying(false);
    }
    bumpUI();
  };

  useEffect(() => {
    const onFs = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onTime = () => setCur(v.currentTime);
    const onMeta = () => setDur(v.duration || 0);
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    v.addEventListener("timeupdate", onTime);
    v.addEventListener("loadedmetadata", onMeta);
    v.addEventListener("play", onPlay);
    v.addEventListener("pause", onPause);
    return () => {
      v.removeEventListener("timeupdate", onTime);
      v.removeEventListener("loadedmetadata", onMeta);
      v.removeEventListener("play", onPlay);
      v.removeEventListener("pause", onPause);
    };
  }, [src]);

  const fmt = (s: number) => {
    if (!Number.isFinite(s)) return "0:00";
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  const toggleFs = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await el.requestFullscreen();
    } catch {
      /* ignore */
    }
  };

  const onTouchStart = (e: React.TouchEvent) => {
    bumpUI();
    const v = videoRef.current;
    if (!v) return;
    const t = e.touches[0];
    const now = Date.now();
    const rect = containerRef.current!.getBoundingClientRect();
    const relX = t.clientX - rect.left;

    if (lastTap.current && now - lastTap.current.t < 300 && Math.abs(lastTap.current.x - t.clientX) < 40) {
      if (relX < rect.width / 3) seekBy(-10);
      else if (relX > (rect.width * 2) / 3) seekBy(10);
      else togglePlay();
      lastTap.current = null;
      return;
    }
    lastTap.current = { t: now, x: t.clientX };

    longPress.current = setTimeout(() => {
      if (videoRef.current) {
        videoRef.current.playbackRate = 2;
        setRate(2);
        flash("2x");
      }
    }, 450);

    gestureRef.current = {
      mode: null,
      startX: t.clientX,
      startY: t.clientY,
      startVol: v.volume,
      startBright: brightness,
      startTime: v.currentTime,
    };
  };

  const onTouchMove = (e: React.TouchEvent) => {
    const v = videoRef.current;
    if (!v) return;
    const t = e.touches[0];
    const g = gestureRef.current;
    const dx = t.clientX - g.startX;
    const dy = t.clientY - g.startY;
    if (!g.mode) {
      if (Math.abs(dy) < 12 && Math.abs(dx) < 12) return;
      if (longPress.current) {
        clearTimeout(longPress.current);
        longPress.current = null;
      }
      if (Math.abs(dy) > Math.abs(dx)) {
        const rect = containerRef.current!.getBoundingClientRect();
        g.mode = t.clientX - rect.left < rect.width / 2 ? "brightness" : "vol";
      } else {
        g.mode = "seek";
      }
    }
    if (g.mode === "vol") {
      const nv = Math.max(0, Math.min(1, g.startVol - dy / 200));
      v.volume = nv;
      setVolume(nv);
      setMuted(nv === 0);
      setShowVolBar(true);
      flash(`Vol ${Math.round(nv * 100)}%`);
    } else if (g.mode === "brightness") {
      const nb = Math.max(0.2, Math.min(1, g.startBright - dy / 200));
      setBrightness(nb);
      setShowBrightBar(true);
      flash(`Brightness ${Math.round(nb * 100)}%`);
    } else if (g.mode === "seek") {
      const nt = Math.max(0, Math.min(v.duration || 0, g.startTime + dx / 8));
      v.currentTime = nt;
      flash(fmt(nt));
    }
  };

  const onTouchEnd = () => {
    if (longPress.current) {
      clearTimeout(longPress.current);
      longPress.current = null;
    }
    if (videoRef.current && rate !== 1) {
      videoRef.current.playbackRate = 1;
      setRate(1);
    }
    gestureRef.current.mode = null;
    setTimeout(() => {
      setShowVolBar(false);
      setShowBrightBar(false);
    }, 500);
  };

  return (
    <div
      ref={containerRef}
      className={`relative w-full bg-black overflow-hidden select-none aspect-video max-h-[92dvh] ${className || ""}`}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onClick={bumpUI}
    >
      <div className="absolute inset-0" style={{ filter: `brightness(${brightness})` }}>
        <video
          ref={videoRef}
          src={src || undefined}
          poster={poster}
          playsInline
          className="h-full w-full object-contain bg-black"
          onClick={(e) => {
            e.stopPropagation();
            togglePlay();
          }}
        />
      </div>

      {/* Double-tap skip flash */}
      {skipFlash && (
        <div
          className={`pointer-events-none absolute inset-y-0 ${
            skipFlash === "left" ? "left-0" : "right-0"
          } w-1/3 flex items-center justify-center bg-black/25`}
        >
          <div className="rounded-full bg-black/50 px-3 py-2 text-sm font-bold text-white backdrop-blur-sm">
            {skipFlash === "left" ? "◀◀ -10s" : "+10s ▶▶"}
          </div>
        </div>
      )}

      {/* Volume bar (right) */}
      {showVolBar && (
        <div className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 flex flex-col items-center gap-1">
          <Volume2 className="size-4 text-white" />
          <div className="h-28 w-1.5 rounded-full bg-white/20 overflow-hidden">
            <div className="w-full bg-primary rounded-full origin-bottom" style={{ height: `${volume * 100}%` }} />
          </div>
          <span className="text-[10px] text-white font-semibold">{Math.round(volume * 100)}</span>
        </div>
      )}

      {/* Brightness bar (left) */}
      {showBrightBar && (
        <div className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 flex flex-col items-center gap-1">
          <div className="size-4 rounded-full border-2 border-yellow-300" />
          <div className="h-28 w-1.5 rounded-full bg-white/20 overflow-hidden">
            <div className="w-full bg-yellow-300 rounded-full origin-bottom" style={{ height: `${brightness * 100}%` }} />
          </div>
          <span className="text-[10px] text-white font-semibold">{Math.round(brightness * 100)}</span>
        </div>
      )}

      {flashMsg && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/60 px-4 py-2 text-sm font-semibold text-white backdrop-blur-md">
          {flashMsg}
        </div>
      )}

      {/* Center play */}
      {!playing && (
        <button
          type="button"
          onClick={togglePlay}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 size-14 rounded-full bg-primary/90 text-primary-foreground grid place-items-center shadow-lg z-10"
          aria-label="Play"
        >
          <Play className="size-6 fill-current ml-0.5" />
        </button>
      )}

      {/* Bottom chrome */}
      <div
        className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-3 pb-3 pt-10 transition-opacity ${
          showUI ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      >
        {title && <p className="text-xs text-white/80 mb-1 truncate">{title}</p>}
        <input
          type="range"
          min={0}
          max={100}
          value={dur ? (cur / dur) * 100 : 0}
          onChange={(e) => {
            const v = videoRef.current;
            if (!v || !dur) return;
            v.currentTime = ((+e.target.value) / 100) * dur;
          }}
          className="w-full accent-primary h-1 mb-2"
        />
        <div className="flex items-center gap-2 text-white">
          <button type="button" onClick={togglePlay} className="p-1.5" aria-label="Play/Pause">
            {playing ? <Pause className="size-5" /> : <Play className="size-5 fill-current" />}
          </button>
          <button
            type="button"
            onClick={() => {
              const v = videoRef.current;
              if (!v) return;
              v.muted = !v.muted;
              setMuted(v.muted);
            }}
            className="p-1.5"
            aria-label="Mute"
          >
            {muted || volume === 0 ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
          </button>
          <span className="text-[11px] tabular-nums text-white/80">
            {fmt(cur)} / {fmt(dur)}
          </span>
          <div className="flex-1" />
          {onBack && (
            <button type="button" onClick={onBack} className="p-1.5 text-xs text-white/80">
              Exit
            </button>
          )}
          <button type="button" onClick={toggleFs} className="p-1.5" aria-label="Fullscreen">
            {isFullscreen ? <Minimize className="size-5" /> : <Maximize className="size-5" />}
          </button>
        </div>
      </div>

      {!src && (
        <div className="absolute inset-0 grid place-items-center bg-black/70 text-sm text-white/70 px-4 text-center">
          No stream link yet — add a direct MKV/MP4 URL from Upload.
        </div>
      )}
    </div>
  );
}
