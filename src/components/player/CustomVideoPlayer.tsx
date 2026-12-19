import { useEffect, useRef, useState } from "react";
import {
  Maximize, Minimize, Pause, Play, Volume2, VolumeX,
  SkipBack, SkipForward, Subtitles, PictureInPicture2,
  ChevronLeft, X,
} from "lucide-react";

type Props = {
  src?: string | null;
  poster?: string;
  title?: string;
  subtitleUrl?: string | null;
  className?: string;
  onBack?: () => void;
};

type FitMode = "contain" | "cover" | "fill";
const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

/**
 * MovieBox-style player:
 * - Portrait: minimal chrome (back, progress, play, time, PiP, fullscreen)
 * - Fullscreen/landscape: full controls + speed / subtitles / fit
 */
export function CustomVideoPlayer({ src, poster, title, subtitleUrl, className, onBack }: Props) {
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
  const [rate, setRate] = useState(1);
  const [fit, setFit] = useState<FitMode>("contain");
  const [flashMsg, setFlashMsg] = useState<string | null>(null);
  const [skipFlash, setSkipFlash] = useState<"left" | "right" | null>(null);
  const [showVolBar, setShowVolBar] = useState(false);
  const [showBrightBar, setShowBrightBar] = useState(false);
  const [showSpeed, setShowSpeed] = useState(false);
  const [showSubs, setShowSubs] = useState(false);
  const [showFit, setShowFit] = useState(false);
  const [subsOn, setSubsOn] = useState(!!subtitleUrl);
  const [customSubUrl, setCustomSubUrl] = useState(subtitleUrl || "");
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTap = useRef<{ t: number; x: number } | null>(null);
  const longPress = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gestureRef = useRef<{
    mode: null | "vol" | "brightness" | "seek";
    startX: number;
    startY: number;
    startVol: number;
    startBright: number;
    startTime: number;
  }>({ mode: null, startX: 0, startY: 0, startVol: 1, startBright: 1, startTime: 0 });

  const bumpUI = () => {
    setShowUI(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (!showSpeed && !showSubs && !showFit) setShowUI(false);
    }, 3200);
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
    flash(sec < 0 ? "−10s" : "+10s");
    setTimeout(() => setSkipFlash(null), 450);
    bumpUI();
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

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    for (let i = 0; i < v.textTracks.length; i++) {
      v.textTracks[i].mode = subsOn ? "showing" : "hidden";
    }
  }, [subsOn, customSubUrl, src]);

  const fmt = (s: number) => {
    if (!Number.isFinite(s) || s < 0) return "0:00";
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = Math.floor(s % 60);
    if (h > 0) return `${h}:${m.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}`;
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  const lockLandscape = async () => {
    try {
      const o: any = screen.orientation;
      if (o?.lock) await o.lock("landscape");
    } catch { /* not supported on all browsers */ }
  };
  const unlockOrientation = async () => {
    try {
      const o: any = screen.orientation;
      if (o?.unlock) o.unlock();
    } catch { /* ignore */ }
  };

  const toggleFs = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        await unlockOrientation();
      } else {
        await el.requestFullscreen();
        await lockLandscape();
      }
    } catch { /* ignore */ }
    bumpUI();
  };

  const togglePiP = async () => {
    const v = videoRef.current as HTMLVideoElement & {
      requestPictureInPicture?: () => Promise<void>;
    };
    if (!v) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else if (v.requestPictureInPicture) await v.requestPictureInPicture();
    } catch {
      flash("PiP not supported");
    }
  };

  const applyRate = (r: number) => {
    if (videoRef.current) videoRef.current.playbackRate = r;
    setRate(r);
    setShowSpeed(false);
    flash(`${r}×`);
    bumpUI();
  };

  const onTouchStart = (e: React.TouchEvent) => {
    if (showSpeed || showSubs || showFit) return;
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
        flash("2×");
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
      } else g.mode = "seek";
    }
    if (g.mode === "vol") {
      const nv = Math.max(0, Math.min(1, g.startVol - dy / 200));
      v.volume = nv;
      setVolume(nv);
      setMuted(nv === 0);
      setShowVolBar(true);
    } else if (g.mode === "brightness") {
      const nb = Math.max(0.2, Math.min(1, g.startBright - dy / 200));
      setBrightness(nb);
      setShowBrightBar(true);
    } else if (g.mode === "seek") {
      v.currentTime = Math.max(0, Math.min(v.duration || 0, g.startTime + dx / 8));
    }
  };

  const onTouchEnd = () => {
    if (longPress.current) {
      clearTimeout(longPress.current);
      longPress.current = null;
    }
    gestureRef.current.mode = null;
    setTimeout(() => {
      setShowVolBar(false);
      setShowBrightBar(false);
    }, 400);
  };

  const progress = dur ? (cur / dur) * 100 : 0;
  const objectFit =
    fit === "cover" ? "object-cover" : fit === "fill" ? "object-fill" : "object-contain";

  return (
    <div
      ref={containerRef}
      className={`relative w-full bg-black overflow-hidden select-none aspect-video max-h-[55vh] sm:max-h-[70vh] ${className || ""}`}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onMouseMove={bumpUI}
    >
      <div className="absolute inset-0" style={{ filter: `brightness(${brightness})` }}>
        <video
          ref={videoRef}
          src={src || undefined}
          poster={poster}
          playsInline
          className={`h-full w-full bg-black ${objectFit}`}
          onClick={(e) => {
            e.stopPropagation();
            togglePlay();
          }}
        >
          {(customSubUrl || subtitleUrl) && (
            <track
              kind="subtitles"
              src={customSubUrl || subtitleUrl || undefined}
              srcLang="en"
              label="English"
              default={subsOn}
            />
          )}
        </video>
      </div>

      {skipFlash && (
        <div
          className={`pointer-events-none absolute inset-y-0 ${
            skipFlash === "left" ? "left-0" : "right-0"
          } w-1/3 flex items-center justify-center bg-black/20 z-10`}
        >
          <div className="rounded-full bg-black/55 px-3 py-2 text-sm font-bold text-white backdrop-blur-sm">
            {skipFlash === "left" ? "◀◀ −10s" : "+10s ▶▶"}
          </div>
        </div>
      )}

      {showVolBar && (
        <div className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 flex flex-col items-center gap-1 z-20">
          <Volume2 className="size-4 text-white" />
          <div className="h-28 w-1.5 rounded-full bg-white/20 overflow-hidden flex flex-col justify-end">
            <div className="w-full bg-primary rounded-full" style={{ height: `${volume * 100}%` }} />
          </div>
        </div>
      )}
      {showBrightBar && (
        <div className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 flex flex-col items-center gap-1 z-20">
          <div className="size-3.5 rounded-full border-2 border-yellow-300" />
          <div className="h-28 w-1.5 rounded-full bg-white/20 overflow-hidden flex flex-col justify-end">
            <div className="w-full bg-yellow-300 rounded-full" style={{ height: `${brightness * 100}%` }} />
          </div>
        </div>
      )}

      {flashMsg && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/60 px-4 py-2 text-sm font-semibold text-white backdrop-blur-md z-20">
          {flashMsg}
        </div>
      )}

      {/* TOP — minimal always */}
      <div
        className={`absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-black/60 to-transparent px-3 pt-3 pb-6 transition-opacity ${
          showUI ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      >
        <div className="flex items-center justify-between">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="size-9 rounded-full bg-black/35 backdrop-blur grid place-items-center text-white"
              aria-label="Back"
            >
              <ChevronLeft className="size-5" />
            </button>
          ) : (
            <span className="size-9" />
          )}
          {isFullscreen && (
            <div className="flex-1 text-center min-w-0 px-2">
              <p className="text-[10px] text-white/60">Now playing</p>
              <p className="text-sm font-semibold text-white truncate">{title || "Movie"}</p>
            </div>
          )}
          {isFullscreen && (
            <img
              src="/logo.png"
              alt=""
              className="h-6 w-auto opacity-90"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = "none";
              }}
            />
          )}
          {!isFullscreen && <span className="size-9" />}
        </div>
      </div>

      {!playing && (
        <button
          type="button"
          onClick={togglePlay}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 size-14 rounded-full bg-black/45 text-white grid place-items-center z-10 backdrop-blur-sm"
          aria-label="Play"
        >
          <Play className="size-7 fill-current ml-0.5" />
        </button>
      )}

      {/* Speed / Fit / Subs panels only in fullscreen */}
      {isFullscreen && showSpeed && (
        <div className="absolute inset-x-4 bottom-24 z-30 rounded-2xl border border-white/15 bg-black/90 backdrop-blur-xl p-3">
          <div className="flex justify-between mb-2">
            <span className="text-xs text-white/80 font-semibold">Speed</span>
            <button type="button" onClick={() => setShowSpeed(false)}><X className="size-4 text-white/60" /></button>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {RATES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => applyRate(r)}
                className={`rounded-xl py-2 text-sm font-semibold ${
                  rate === r ? "bg-primary text-primary-foreground" : "bg-white/10 text-white"
                }`}
              >
                {r}×
              </button>
            ))}
          </div>
        </div>
      )}

      {isFullscreen && showFit && (
        <div className="absolute inset-x-4 bottom-24 z-30 rounded-2xl border border-white/15 bg-black/90 backdrop-blur-xl p-3">
          <div className="flex justify-between mb-2">
            <span className="text-xs text-white/80 font-semibold">Video size</span>
            <button type="button" onClick={() => setShowFit(false)}><X className="size-4 text-white/60" /></button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {([
              ["contain", "Fit"],
              ["cover", "Fill"],
              ["fill", "Stretch"],
            ] as const).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  setFit(mode);
                  setShowFit(false);
                }}
                className={`rounded-xl py-2 text-sm font-semibold ${
                  fit === mode ? "bg-primary text-primary-foreground" : "bg-white/10 text-white"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {isFullscreen && showSubs && (
        <div className="absolute inset-x-4 bottom-24 z-30 rounded-2xl border border-white/15 bg-black/90 backdrop-blur-xl p-3">
          <div className="flex justify-between mb-2">
            <span className="text-xs text-white/80 font-semibold">Subtitles</span>
            <button type="button" onClick={() => setShowSubs(false)}><X className="size-4 text-white/60" /></button>
          </div>
          <button
            type="button"
            onClick={() => { setSubsOn(false); setShowSubs(false); }}
            className={`w-full text-left rounded-xl px-3 py-2.5 text-sm mb-1 ${!subsOn ? "bg-primary text-primary-foreground" : "bg-white/10 text-white"}`}
          >
            Off
          </button>
          {(customSubUrl || subtitleUrl) && (
            <button
              type="button"
              onClick={() => { setSubsOn(true); setShowSubs(false); }}
              className={`w-full text-left rounded-xl px-3 py-2.5 text-sm mb-2 ${subsOn ? "bg-primary text-primary-foreground" : "bg-white/10 text-white"}`}
            >
              English
            </button>
          )}
          <input
            value={customSubUrl}
            onChange={(e) => setCustomSubUrl(e.target.value)}
            placeholder="Paste .vtt URL"
            className="w-full rounded-xl bg-white/10 border border-white/10 px-3 py-2 text-xs text-white outline-none"
          />
        </div>
      )}

      {/* BOTTOM chrome */}
      <div
        className={`absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/80 to-transparent px-3 pb-3 pt-8 transition-opacity ${
          showUI ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      >
        {/* Progress always */}
        <div className="flex items-center gap-2 mb-2">
          {isFullscreen && (
            <span className="text-[10px] text-white/80 tabular-nums w-10">{fmt(cur)}</span>
          )}
          <input
            type="range"
            min={0}
            max={1000}
            value={Math.round(progress * 10)}
            onChange={(e) => {
              const v = videoRef.current;
              if (!v || !dur) return;
              v.currentTime = ((+e.target.value) / 1000) * dur;
            }}
            className="flex-1 h-1 accent-white cursor-pointer"
          />
          <span className="text-[10px] text-white/80 tabular-nums">
            {isFullscreen ? fmt(dur) : `${fmt(cur)}/${fmt(dur)}`}
          </span>
        </div>

        {/* PORTRAIT: MovieBox minimal */}
        {!isFullscreen && (
          <div className="flex items-center gap-3 text-white">
            <button type="button" onClick={togglePlay} className="p-1" aria-label="Play/Pause">
              {playing ? <Pause className="size-6 fill-current" /> : <Play className="size-6 fill-current" />}
            </button>
            <div className="flex-1" />
            <button type="button" onClick={togglePiP} className="p-1.5 opacity-90" aria-label="PiP">
              <PictureInPicture2 className="size-5" />
            </button>
            <button type="button" onClick={toggleFs} className="p-1.5" aria-label="Fullscreen">
              <Maximize className="size-5" />
            </button>
          </div>
        )}

        {/* FULLSCREEN / landscape: full controls */}
        {isFullscreen && (
          <div className="flex items-center gap-0.5 text-white">
            <button type="button" onClick={() => seekBy(-10)} className="p-2"><SkipBack className="size-5" /></button>
            <button type="button" onClick={togglePlay} className="p-2">
              {playing ? <Pause className="size-5" /> : <Play className="size-5 fill-current" />}
            </button>
            <button type="button" onClick={() => seekBy(10)} className="p-2"><SkipForward className="size-5" /></button>
            <button
              type="button"
              onClick={() => {
                const v = videoRef.current;
                if (!v) return;
                v.muted = !v.muted;
                setMuted(v.muted);
              }}
              className="p-2"
            >
              {muted || volume === 0 ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
            </button>
            <button
              type="button"
              onClick={() => { setShowSpeed((s) => !s); setShowSubs(false); setShowFit(false); }}
              className="px-2 py-1 rounded-full bg-white/10 text-xs font-semibold"
            >
              {rate}×
            </button>
            <div className="flex-1" />
            <button type="button" onClick={() => { setShowSubs((s) => !s); setShowSpeed(false); setShowFit(false); }} className={`p-2 ${subsOn ? "text-primary" : ""}`}>
              <Subtitles className="size-5" />
            </button>
            <button type="button" onClick={() => { setShowFit((s) => !s); setShowSpeed(false); setShowSubs(false); }} className="p-2 text-[10px] font-bold uppercase">
              {fit === "contain" ? "Fit" : fit === "cover" ? "Fill" : "Str"}
            </button>
            <button type="button" onClick={togglePiP} className="p-2"><PictureInPicture2 className="size-5" /></button>
            <button type="button" onClick={toggleFs} className="size-9 rounded-full bg-white/15 grid place-items-center ml-0.5">
              <Minimize className="size-4" />
            </button>
          </div>
        )}
      </div>

      {!src && (
        <div className="absolute inset-0 grid place-items-center bg-black/70 text-sm text-white/70 px-4 text-center z-10">
          No stream link yet — add a direct MKV/MP4 URL from Upload.
        </div>
      )}
    </div>
  );
}
