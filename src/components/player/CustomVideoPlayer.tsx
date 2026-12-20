import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft, Settings, Pause, Play, Subtitles,
  PictureInPicture2, Maximize, Minimize, Lock, Unlock,
  Camera, Volume2, VolumeX, Sun, X,
} from "lucide-react";

type Props = {
  src?: string | null;
  poster?: string;
  title?: string;
  episodeLabel?: string;
  subtitleUrl?: string | null;
  className?: string;
  onBack?: () => void;
  storageKey?: string;
  /** Sticky top player on movie page */
  sticky?: boolean;
};

type FitMode = "contain" | "cover" | "fill";
const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const GRAD = "linear-gradient(90deg, #00e676, #ffd54f)";
const GRAD_V = "linear-gradient(180deg, #00e676, #ffd54f)";

export function CustomVideoPlayer({
  src,
  poster,
  title,
  episodeLabel,
  subtitleUrl,
  className,
  onBack,
  storageKey,
  sticky = true,
}: Props) {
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
  const [buffered, setBuffered] = useState(0);
  const [rate, setRate] = useState(1);
  const [fit, setFit] = useState<FitMode>(() => {
    try {
      return (localStorage.getItem("d4_player_fit") as FitMode) || "contain";
    } catch {
      return "contain";
    }
  });
  const [skipFlash, setSkipFlash] = useState<{ side: "left" | "right"; sec: number } | null>(null);
  const [showVol, setShowVol] = useState(false);
  const [showBright, setShowBright] = useState(false);
  const [showSpeed, setShowSpeed] = useState(false);
  const [showSubs, setShowSubs] = useState(false);
  const [showFit, setShowFit] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [locked, setLocked] = useState(false);
  const [subsOn, setSubsOn] = useState(!!subtitleUrl);
  const [customSubUrl, setCustomSubUrl] = useState(subtitleUrl || "");
  const [scrubbing, setScrubbing] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewTime, setPreviewTime] = useState(0);
  const [buffering, setBuffering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hold2x, setHold2x] = useState(false);

  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipAccum = useRef(0);
  const lastTap = useRef<{ t: number; x: number } | null>(null);
  const longPress = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevRate = useRef(1);
  const gesture = useRef<{
    mode: null | "vol" | "brightness" | "seek";
    startX: number;
    startY: number;
    startVol: number;
    startBright: number;
    startTime: number;
    moved: boolean;
  }>({ mode: null, startX: 0, startY: 0, startVol: 1, startBright: 1, startTime: 0, moved: false });

  const resumeKey = storageKey || (src ? `d4_resume_${src.slice(-48)}` : null);

  const bumpUI = useCallback(() => {
    if (locked) return;
    setShowUI(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (!showSpeed && !showSubs && !showFit && !showSettings && !scrubbing && playing) {
        setShowUI(false);
      }
    }, 3000);
  }, [locked, showSpeed, showSubs, showFit, showSettings, scrubbing, playing]);

  const fmt = (s: number) => {
    if (!Number.isFinite(s) || s < 0) return "0:00";
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = Math.floor(s % 60);
    if (h > 0) return `${h}:${m.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}`;
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  const fmtClock = (s: number) => {
    if (!Number.isFinite(s) || s < 0) return "00:00";
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = Math.floor(s % 60);
    if (h > 0) return `${h}:${m.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}`;
    return `${m.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}`;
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

  const seekBy = (sec: number) => {
    const v = videoRef.current;
    if (!v) return;
    skipAccum.current += sec;
    const total = skipAccum.current;
    v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + sec));
    setSkipFlash({ side: sec < 0 ? "left" : "right", sec: Math.abs(total) });
    if (skipTimer.current) clearTimeout(skipTimer.current);
    skipTimer.current = setTimeout(() => {
      setSkipFlash(null);
      skipAccum.current = 0;
    }, 650);
    bumpUI();
  };

  const seekTo = (t: number) => {
    const v = videoRef.current;
    if (!v || !dur) return;
    v.currentTime = Math.max(0, Math.min(dur, t));
    setCur(v.currentTime);
  };

  useEffect(() => {
    const onFs = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onTime = () => {
      if (!scrubbing) setCur(v.currentTime);
      if (resumeKey && v.currentTime > 3) {
        try {
          localStorage.setItem(resumeKey, String(v.currentTime));
        } catch {
          /* ignore */
        }
      }
    };
    const onMeta = () => {
      setDur(v.duration || 0);
      if (resumeKey) {
        try {
          const saved = Number(localStorage.getItem(resumeKey) || 0);
          if (saved > 8 && saved < (v.duration || 0) - 12) {
            v.currentTime = saved;
            setCur(saved);
          }
        } catch {
          /* ignore */
        }
      }
    };
    const onProg = () => {
      try {
        if (v.buffered.length) setBuffered(v.buffered.end(v.buffered.length - 1));
      } catch {
        /* ignore */
      }
    };
    const onWait = () => setBuffering(true);
    const onPlaying = () => {
      setBuffering(false);
      setPlaying(true);
      setError(null);
    };
    const onPause = () => setPlaying(false);
    const onErr = () => setError("Could not load this stream");
    v.addEventListener("timeupdate", onTime);
    v.addEventListener("loadedmetadata", onMeta);
    v.addEventListener("progress", onProg);
    v.addEventListener("waiting", onWait);
    v.addEventListener("playing", onPlaying);
    v.addEventListener("pause", onPause);
    v.addEventListener("error", onErr);
    return () => {
      v.removeEventListener("timeupdate", onTime);
      v.removeEventListener("loadedmetadata", onMeta);
      v.removeEventListener("progress", onProg);
      v.removeEventListener("waiting", onWait);
      v.removeEventListener("playing", onPlaying);
      v.removeEventListener("pause", onPause);
      v.removeEventListener("error", onErr);
    };
  }, [src, scrubbing, resumeKey]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    for (let i = 0; i < v.textTracks.length; i++) {
      v.textTracks[i].mode = subsOn ? "showing" : "hidden";
    }
  }, [subsOn, customSubUrl, src]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (locked && e.key !== "Escape") return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === " " || e.key === "k") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "ArrowLeft") seekBy(-10);
      else if (e.key === "ArrowRight") seekBy(10);
      else if (e.key === "ArrowUp") {
        e.preventDefault();
        const nv = Math.min(1, volume + 0.05);
        if (videoRef.current) videoRef.current.volume = nv;
        setVolume(nv);
        setMuted(nv === 0);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        const nv = Math.max(0, volume - 0.05);
        if (videoRef.current) videoRef.current.volume = nv;
        setVolume(nv);
        setMuted(nv === 0);
      } else if (e.key === "f") void toggleFs();
      else if (e.key === "m") {
        const v = videoRef.current;
        if (!v) return;
        v.muted = !v.muted;
        setMuted(v.muted);
      } else if (e.key === "c") setSubsOn((s) => !s);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const lockLandscape = async () => {
    try {
      const o: any = screen.orientation;
      if (o?.lock) await o.lock("landscape");
    } catch {
      /* ignore */
    }
  };
  const unlockOrientation = async () => {
    try {
      const o: any = screen.orientation;
      if (o?.unlock) o.unlock();
    } catch {
      /* ignore */
    }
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
    } catch {
      /* ignore */
    }
    bumpUI();
  };

  const togglePiP = async () => {
    const v = videoRef.current as HTMLVideoElement & {
      requestPictureInPicture?: () => Promise<void>;
    };
    if (!v?.requestPictureInPicture) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await v.requestPictureInPicture();
    } catch {
      /* ignore */
    }
  };

  const takeScreenshot = () => {
    const v = videoRef.current;
    if (!v) return;
    const c = document.createElement("canvas");
    c.width = v.videoWidth || 1280;
    c.height = v.videoHeight || 720;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, c.width, c.height);
    c.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${(title || "frame").replace(/[^\w\s-]/g, "")}-${Math.floor(cur)}s.png`;
      a.click();
    }, "image/png");
  };

  const capturePreview = (t: number) => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    try {
      const c = document.createElement("canvas");
      c.width = 160;
      c.height = Math.round((160 * v.videoHeight) / v.videoWidth) || 90;
      const ctx = c.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(v, 0, 0, c.width, c.height);
      setPreviewUrl(c.toDataURL("image/jpeg", 0.72));
      setPreviewTime(t);
    } catch {
      setPreviewTime(t);
    }
  };

  const applyRate = (r: number) => {
    if (videoRef.current) videoRef.current.playbackRate = r;
    setRate(r);
    prevRate.current = r;
    setShowSpeed(false);
  };

  const setFitMode = (m: FitMode) => {
    setFit(m);
    try {
      localStorage.setItem("d4_player_fit", m);
    } catch {
      /* ignore */
    }
    setShowFit(false);
  };

  /**
   * Gestures:
   * - Single tap: toggle UI only (not play/pause)
   * - Double-tap left/right: ±10s
   * - Double-tap center: play/pause
   * - Left vertical swipe → VOLUME, pill on RIGHT
   * - Right vertical swipe → BRIGHTNESS, pill on LEFT
   * - Long press → 2x
   */
  const onPointerDown = (e: React.PointerEvent) => {
    if (locked) return;
    if ((e.target as HTMLElement).closest("[data-ctrl]")) return;
    const v = videoRef.current;
    if (!v) return;
    const rect = containerRef.current!.getBoundingClientRect();
    const now = Date.now();
    const relX = e.clientX - rect.left;

    if (lastTap.current && now - lastTap.current.t < 300 && Math.abs(lastTap.current.x - e.clientX) < 55) {
      const third = rect.width / 3;
      if (relX < third) seekBy(-10);
      else if (relX > third * 2) seekBy(10);
      else togglePlay();
      lastTap.current = null;
      return;
    }
    lastTap.current = { t: now, x: e.clientX };

    // Single tap will toggle UI on pointer up if not moved
    longPress.current = setTimeout(() => {
      if (videoRef.current) {
        prevRate.current = rate;
        videoRef.current.playbackRate = 2;
        setRate(2);
        setHold2x(true);
      }
    }, 450);

    gesture.current = {
      mode: null,
      startX: e.clientX,
      startY: e.clientY,
      startVol: v.volume,
      startBright: brightness,
      startTime: v.currentTime,
      moved: false,
    };
    try {
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (locked) return;
    const v = videoRef.current;
    if (!v) return;
    const g = gesture.current;
    if (!g.startX && !g.startY) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (!g.mode) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      g.moved = true;
      if (longPress.current) {
        clearTimeout(longPress.current);
        longPress.current = null;
      }
      if (Math.abs(dy) > Math.abs(dx) * 1.05) {
        const rect = containerRef.current!.getBoundingClientRect();
        // LEFT half → volume (pill on RIGHT)
        // RIGHT half → brightness (pill on LEFT)
        g.mode = e.clientX - rect.left < rect.width / 2 ? "vol" : "brightness";
      } else {
        g.mode = "seek";
        setScrubbing(true);
      }
    }
    if (g.mode === "vol") {
      e.preventDefault();
      const nv = Math.max(0, Math.min(1, g.startVol - dy / 200));
      v.volume = nv;
      setVolume(nv);
      setMuted(nv === 0);
      setShowVol(true);
      setShowBright(false);
    } else if (g.mode === "brightness") {
      e.preventDefault();
      const nb = Math.max(0.3, Math.min(1.5, g.startBright - dy / 200));
      setBrightness(nb);
      setShowBright(true);
      setShowVol(false);
    } else if (g.mode === "seek") {
      e.preventDefault();
      const next = Math.max(0, Math.min(v.duration || 0, g.startTime + dx / 4));
      setCur(next);
      capturePreview(next);
      bumpUI();
    }
  };

  const onPointerUp = () => {
    if (longPress.current) {
      clearTimeout(longPress.current);
      longPress.current = null;
    }
    if (hold2x && videoRef.current) {
      videoRef.current.playbackRate = prevRate.current || 1;
      setRate(prevRate.current || 1);
      setHold2x(false);
    }
    if (gesture.current.mode === "seek" && videoRef.current) {
      videoRef.current.currentTime = cur;
    }
    // Single tap (no move): toggle UI only
    if (!gesture.current.moved && !gesture.current.mode && !locked) {
      setShowUI((s) => !s);
      if (!showUI) bumpUI();
    }
    gesture.current = {
      mode: null,
      startX: 0,
      startY: 0,
      startVol: volume,
      startBright: brightness,
      startTime: 0,
      moved: false,
    };
    setScrubbing(false);
    setPreviewUrl(null);
    setTimeout(() => {
      setShowVol(false);
      setShowBright(false);
    }, 450);
  };

  const progress = dur ? (cur / dur) * 100 : 0;
  const bufPct = dur ? Math.min(100, (buffered / dur) * 100) : 0;
  const objectFit =
    fit === "cover" ? "object-cover" : fit === "fill" ? "object-fill" : "object-contain";
  const pipOk =
    typeof document !== "undefined" &&
    "pictureInPictureEnabled" in document &&
    document.pictureInPictureEnabled;

  const onBarDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const t = ratio * dur;
    setScrubbing(true);
    setCur(t);
    capturePreview(t);
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onBarMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!scrubbing && e.buttons === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const t = ratio * dur;
    setCur(t);
    capturePreview(t);
  };
  const onBarUp = () => {
    seekTo(cur);
    setScrubbing(false);
    setPreviewUrl(null);
  };

  const closeMenus = () => {
    setShowSpeed(false);
    setShowSubs(false);
    setShowFit(false);
    setShowSettings(false);
  };

  /** Slim progress — white track, gradient only on watched */
  const Progress = ({ thin = true }: { thin?: boolean }) => (
    <div
      className={`relative w-full rounded-full bg-white/30 cursor-pointer touch-none ${thin ? "h-[3px]" : "h-1.5"}`}
      onPointerDown={onBarDown}
      onPointerMove={onBarMove}
      onPointerUp={onBarUp}
      data-ctrl
    >
      <div className="absolute inset-y-0 left-0 rounded-full bg-white/25" style={{ width: `${bufPct}%` }} />
      <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${progress}%`, background: GRAD }} />
      <div
        className={`absolute top-1/2 -translate-y-1/2 rounded-full bg-white ${thin ? "size-2.5" : "size-3.5"}`}
        style={{
          left: `calc(${progress}% - ${thin ? 5 : 7}px)`,
          boxShadow: "0 0 0 2px rgba(0,230,118,0.55)",
        }}
      />
    </div>
  );

  return (
    <div
      ref={containerRef}
      className={`relative w-full bg-black overflow-hidden select-none touch-none ${
        sticky && !isFullscreen
          ? "sticky top-0 z-40 aspect-video max-h-[42vh] sm:max-h-[48vh] md:max-h-[56vh]"
          : "aspect-video max-h-[55vh] sm:max-h-[70vh]"
      } ${
        isFullscreen ? "!max-h-none !aspect-auto fixed inset-0 z-[100] h-[100dvh] w-screen !sticky-none" : ""
      } ${className || ""}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      style={{ touchAction: "none" }}
    >
      <div className="absolute inset-0" style={{ filter: `brightness(${brightness})` }}>
        <video
          ref={videoRef}
          src={src || undefined}
          poster={poster}
          playsInline
          className={`h-full w-full bg-black ${objectFit}`}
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

      {buffering && !error && (
        <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center">
          <div
            className="size-10 rounded-full animate-spin"
            style={{
              background: `conic-gradient(from 0deg, #00e676, #ffd54f, transparent 70%)`,
              WebkitMask: "radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))",
              mask: "radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2px))",
            }}
          />
        </div>
      )}

      {error && (
        <div className="absolute inset-0 z-30 grid place-items-center bg-black/70 px-4" data-ctrl>
          <p className="text-sm text-white/80 mb-3 text-center">{error}</p>
          <button
            type="button"
            className="rounded-full px-4 py-2 text-sm font-semibold text-black"
            style={{ background: GRAD }}
            onClick={() => {
              setError(null);
              videoRef.current?.load();
              void videoRef.current?.play();
            }}
          >
            Retry
          </button>
        </div>
      )}

      {/* Double-tap seek — tight side flash */}
      {skipFlash && (
        <div
          className={`pointer-events-none absolute inset-y-0 z-25 flex w-[30%] items-center justify-center ${
            skipFlash.side === "left" ? "left-0 bg-gradient-to-r from-black/50 to-transparent" : "right-0 bg-gradient-to-l from-black/50 to-transparent"
          }`}
        >
          <div className="flex flex-col items-center text-white animate-in fade-in zoom-in duration-200">
            <span className="text-3xl font-bold tracking-tight">
              {skipFlash.side === "left" ? "−" : "+"}
              {skipFlash.sec}
            </span>
            <span className="text-[10px] uppercase tracking-widest opacity-80">sec</span>
          </div>
        </div>
      )}

      {hold2x && (
        <div className="pointer-events-none absolute left-1/2 top-16 z-30 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-xs font-bold text-white backdrop-blur">
          2×
        </div>
      )}

      {/* Volume pill — always on RIGHT (triggered by left swipe) */}
      {showVol && (
        <div className="pointer-events-none absolute right-4 top-1/2 z-30 flex -translate-y-1/2 flex-col items-center gap-1.5 rounded-full border border-white/10 bg-black/60 px-2.5 py-3 backdrop-blur-md">
          {muted || volume === 0 ? <VolumeX className="size-4 text-white" /> : <Volume2 className="size-4 text-white" />}
          <div className="h-28 w-2 rounded-full bg-white/15 overflow-hidden flex flex-col justify-end">
            <div className="w-full rounded-full" style={{ height: `${Math.round(volume * 100)}%`, background: GRAD_V }} />
          </div>
          <span className="text-[10px] font-semibold text-white">{Math.round(volume * 100)}%</span>
        </div>
      )}

      {/* Brightness pill — always on LEFT (triggered by right swipe) */}
      {showBright && (
        <div className="pointer-events-none absolute left-4 top-1/2 z-30 flex -translate-y-1/2 flex-col items-center gap-1.5 rounded-full border border-white/10 bg-black/60 px-2.5 py-3 backdrop-blur-md">
          <Sun className="size-4 text-white" />
          <div className="h-28 w-2 rounded-full bg-white/15 overflow-hidden flex flex-col justify-end">
            <div
              className="w-full rounded-full"
              style={{
                height: `${Math.round(((brightness - 0.3) / 1.2) * 100)}%`,
                background: GRAD_V,
              }}
            />
          </div>
          <span className="text-[10px] font-semibold text-white">
            {Math.round(((brightness - 0.3) / 1.2) * 100)}%
          </span>
        </div>
      )}

      {scrubbing && (previewUrl || previewTime > 0) && (
        <div className="pointer-events-none absolute left-1/2 bottom-24 z-30 -translate-x-1/2 rounded-lg overflow-hidden border border-white/20 shadow-xl bg-black">
          {previewUrl && <img src={previewUrl} alt="" className="w-36 h-20 object-cover" />}
          <div className="text-center text-[11px] text-white py-0.5 tabular-nums px-2">{fmt(previewTime)}</div>
        </div>
      )}

      {locked && (
        <button
          type="button"
          data-ctrl
          onClick={() => {
            setLocked(false);
            bumpUI();
          }}
          className="absolute bottom-6 right-6 z-40 size-11 rounded-full bg-black/55 border border-white/20 grid place-items-center text-white"
          aria-label="Unlock"
        >
          <Unlock className="size-5" />
        </button>
      )}

      {/* ===== INLINE (not fullscreen) — slim MovieBox chrome ===== */}
      {!isFullscreen && !locked && (
        <div
          className={`absolute inset-0 z-20 transition-opacity ${showUI ? "opacity-100" : "opacity-0 pointer-events-none"}`}
        >
          <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/80 to-transparent pointer-events-none" />
          {onBack && (
            <button
              type="button"
              data-ctrl
              onClick={onBack}
              className="absolute left-2.5 top-2.5 z-20 size-9 rounded-full bg-black/45 grid place-items-center text-white"
              aria-label="Back"
            >
              <ArrowLeft className="size-5" />
            </button>
          )}
          {!playing && (
            <button
              type="button"
              data-ctrl
              onClick={togglePlay}
              className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 size-14 rounded-full bg-black/50 text-white grid place-items-center"
              aria-label="Play"
            >
              <Play className="size-7 fill-current ml-0.5" />
            </button>
          )}
          <div className="absolute inset-x-0 bottom-0 px-3 pb-2.5" data-ctrl>
            <div className="flex items-center gap-2.5 text-white">
              <button type="button" onClick={togglePlay} className="shrink-0 p-0.5" aria-label="Play/Pause">
                {playing ? <Pause className="size-[18px] fill-current" /> : <Play className="size-[18px] fill-current" />}
              </button>
              <div className="flex-1 min-w-0">
                <Progress thin />
              </div>
              <span className="shrink-0 text-[11px] tabular-nums text-white/90">
                {fmtClock(cur)}/{fmtClock(dur)}
              </span>
              {pipOk && (
                <button type="button" onClick={togglePiP} className="shrink-0 p-0.5" aria-label="PiP">
                  <PictureInPicture2 className="size-[18px]" />
                </button>
              )}
              <button type="button" onClick={toggleFs} className="shrink-0 p-0.5" aria-label="Fullscreen">
                <Maximize className="size-[18px]" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===== FULLSCREEN ===== */}
      {isFullscreen && !locked && (
        <div
          className={`absolute inset-0 z-20 transition-opacity duration-300 ${
            showUI ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
        >
          <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/75 to-transparent pointer-events-none" />
          <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/85 to-transparent pointer-events-none" />

          {/* Top */}
          <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 px-3 pt-3" data-ctrl>
            <div className="flex items-start gap-2 min-w-0">
              <button
                type="button"
                onClick={toggleFs}
                className="size-10 shrink-0 rounded-full bg-black/35 grid place-items-center text-white"
                aria-label="Exit fullscreen"
              >
                <ArrowLeft className="size-5" />
              </button>
              <div className="min-w-0 pt-1">
                <div className="text-[15px] font-semibold text-white truncate">{title || "Movie"}</div>
                {episodeLabel && (
                  <div className="text-[11px] text-white/70 truncate mt-0.5">{episodeLabel}</div>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                closeMenus();
                setShowSettings((s) => !s);
              }}
              className="size-10 grid place-items-center text-white/90"
              aria-label="Settings"
            >
              <Settings className="size-5" />
            </button>
          </div>

          {/* Center play only when paused — plain circle, no gradient ring */}
          {!playing && (
            <button
              type="button"
              data-ctrl
              onClick={togglePlay}
              className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 size-16 rounded-full bg-black/45 border border-white/30 text-white grid place-items-center backdrop-blur-sm"
              aria-label="Play"
            >
              <Play className="size-8 fill-current ml-1" />
            </button>
          )}

          {/* Bottom */}
          <div className="absolute inset-x-0 bottom-0 px-4 pb-4" data-ctrl>
            <div className="mb-3">
              <Progress thin />
            </div>
            <div className="flex items-center gap-1 text-white">
              <span className="text-[12px] tabular-nums text-white/90 shrink-0 min-w-[92px]">
                {fmt(cur)} / {fmt(dur)}
              </span>
              <div className="flex-1" />
              <button
                type="button"
                onClick={() => {
                  closeMenus();
                  setShowSubs((s) => !s);
                }}
                className={`size-10 grid place-items-center ${subsOn ? "text-primary" : "text-white/90"}`}
                aria-label="Subtitles"
              >
                <span className="text-[11px] font-bold border border-current rounded px-1 py-0.5">CC</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  closeMenus();
                  setShowSpeed((s) => !s);
                }}
                className="size-10 grid place-items-center text-[12px] font-bold text-white/90"
                aria-label="Speed"
              >
                {rate}×
              </button>
              <button
                type="button"
                onClick={() => {
                  closeMenus();
                  setShowFit((s) => !s);
                }}
                className="size-10 grid place-items-center text-[10px] font-bold text-white/90"
                aria-label="Fit"
              >
                FIT
              </button>
              {pipOk && (
                <button type="button" onClick={togglePiP} className="size-10 grid place-items-center text-white/90" aria-label="PiP">
                  <PictureInPicture2 className="size-[18px]" />
                </button>
              )}
              <button type="button" onClick={takeScreenshot} className="size-10 grid place-items-center text-white/90" aria-label="Screenshot">
                <Camera className="size-[18px]" />
              </button>
              <button type="button" onClick={() => setLocked(true)} className="size-10 grid place-items-center text-white/90" aria-label="Lock">
                <Lock className="size-[18px]" />
              </button>
              <button type="button" onClick={toggleFs} className="size-10 grid place-items-center text-white/90" aria-label="Exit fullscreen">
                <Minimize className="size-[18px]" />
              </button>
            </div>
          </div>

          {showSpeed && (
            <MenuPanel title="Speed" onClose={() => setShowSpeed(false)}>
              <div className="grid grid-cols-4 gap-2">
                {RATES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => applyRate(r)}
                    className={`rounded-xl py-2.5 text-sm font-semibold ${rate === r ? "text-black" : "bg-white/10 text-white"}`}
                    style={rate === r ? { background: GRAD } : undefined}
                  >
                    {r}×
                  </button>
                ))}
              </div>
            </MenuPanel>
          )}
          {showFit && (
            <MenuPanel title="Display" onClose={() => setShowFit(false)}>
              <div className="grid grid-cols-3 gap-2">
                {([
                  ["contain", "Fit"],
                  ["cover", "Fill"],
                  ["fill", "Stretch"],
                ] as const).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setFitMode(mode)}
                    className={`rounded-xl py-2.5 text-sm font-semibold ${fit === mode ? "text-black" : "bg-white/10 text-white"}`}
                    style={fit === mode ? { background: GRAD } : undefined}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </MenuPanel>
          )}
          {showSubs && (
            <MenuPanel title="Subtitles" onClose={() => setShowSubs(false)}>
              <button
                type="button"
                onClick={() => {
                  setSubsOn(false);
                  setShowSubs(false);
                }}
                className={`mb-1 w-full rounded-xl px-3 py-2.5 text-left text-sm ${!subsOn ? "text-black" : "bg-white/10 text-white"}`}
                style={!subsOn ? { background: GRAD } : undefined}
              >
                Off
              </button>
              {(customSubUrl || subtitleUrl) && (
                <button
                  type="button"
                  onClick={() => {
                    setSubsOn(true);
                    setShowSubs(false);
                  }}
                  className={`mb-2 w-full rounded-xl px-3 py-2.5 text-left text-sm ${subsOn ? "text-black" : "bg-white/10 text-white"}`}
                  style={subsOn ? { background: GRAD } : undefined}
                >
                  English
                </button>
              )}
              <input
                value={customSubUrl}
                onChange={(e) => setCustomSubUrl(e.target.value)}
                placeholder="Paste .vtt URL"
                className="w-full rounded-xl border border-white/10 bg-white/10 px-3 py-2 text-xs text-white outline-none"
              />
            </MenuPanel>
          )}
          {showSettings && (
            <MenuPanel title="Settings" onClose={() => setShowSettings(false)}>
              <button
                type="button"
                className="w-full rounded-xl bg-white/10 px-3 py-2.5 text-left text-sm text-white mb-1"
                onClick={() => {
                  setShowSettings(false);
                  setShowSpeed(true);
                }}
              >
                Playback speed · {rate}×
              </button>
              <button
                type="button"
                className="w-full rounded-xl bg-white/10 px-3 py-2.5 text-left text-sm text-white mb-1"
                onClick={() => {
                  setShowSettings(false);
                  setShowSubs(true);
                }}
              >
                Subtitles · {subsOn ? "On" : "Off"}
              </button>
              <button
                type="button"
                className="w-full rounded-xl bg-white/10 px-3 py-2.5 text-left text-sm text-white"
                onClick={() => {
                  setShowSettings(false);
                  setShowFit(true);
                }}
              >
                Display · {fit}
              </button>
            </MenuPanel>
          )}
        </div>
      )}

      {!src && (
        <div className="absolute inset-0 z-10 grid place-items-center bg-black/70 px-4 text-center text-sm text-white/70">
          No stream link yet — add a direct MKV/MP4 URL from Upload.
        </div>
      )}
    </div>
  );
}

function MenuPanel({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      data-ctrl
      className="absolute left-3 right-3 bottom-20 z-40 max-w-sm ml-auto rounded-2xl border border-white/15 bg-black/90 p-3 backdrop-blur-xl shadow-2xl"
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold text-white/80">{title}</span>
        <button type="button" onClick={onClose} aria-label="Close">
          <X className="size-4 text-white/60" />
        </button>
      </div>
      {children}
    </div>
  );
}
