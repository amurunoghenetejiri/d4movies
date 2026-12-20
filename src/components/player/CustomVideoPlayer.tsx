import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft, Settings, Pause, Play,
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
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);

  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  /** 0–1.5 (150% boost via Web Audio) */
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
    pointerId: number | null;
  }>({
    mode: null,
    startX: 0,
    startY: 0,
    startVol: 1,
    startBright: 1,
    startTime: 0,
    moved: false,
    pointerId: null,
  });

  const resumeKey = storageKey || (src ? `d4_resume_${src.slice(-48)}` : null);

  const ensureAudioGraph = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    try {
      if (!audioCtxRef.current) {
        const Ctx = window.AudioContext || (window as any).webkitAudioContext;
        if (!Ctx) return;
        audioCtxRef.current = new Ctx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") void ctx.resume();
      if (!sourceNodeRef.current) {
        sourceNodeRef.current = ctx.createMediaElementSource(v);
        gainRef.current = ctx.createGain();
        gainRef.current.gain.value = volume;
        sourceNodeRef.current.connect(gainRef.current);
        gainRef.current.connect(ctx.destination);
      }
    } catch {
      /* already connected or unsupported */
    }
  }, [volume]);

  const applyVolume = useCallback(
    (vol: number) => {
      const clamped = Math.max(0, Math.min(1.5, vol));
      setVolume(clamped);
      setMuted(clamped === 0);
      const v = videoRef.current;
      if (!v) return;
      // HTMLMediaElement max is 1; boost beyond with GainNode
      if (clamped <= 1) {
        v.volume = clamped;
        v.muted = clamped === 0;
        if (gainRef.current) gainRef.current.gain.value = 1;
      } else {
        v.volume = 1;
        v.muted = false;
        ensureAudioGraph();
        if (gainRef.current) gainRef.current.gain.value = clamped;
      }
    },
    [ensureAudioGraph],
  );

  const bumpUI = useCallback(() => {
    if (locked) return;
    setShowUI(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (!showSpeed && !showSubs && !showFit && !showSettings && !scrubbing && playing) {
        setShowUI(false);
      }
    }, 3200);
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

  const togglePlay = (e?: React.SyntheticEvent) => {
    e?.stopPropagation();
    e?.preventDefault();
    const v = videoRef.current;
    if (!v) return;
    ensureAudioGraph();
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
    }, 700);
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
        applyVolume(volume + 0.05);
        setShowVol(true);
        setTimeout(() => setShowVol(false), 600);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        applyVolume(volume - 0.05);
        setShowVol(true);
        setTimeout(() => setShowVol(false), 600);
      } else if (e.key === "f") void toggleFs();
      else if (e.key === "m") applyVolume(muted || volume === 0 ? 1 : 0);
      else if (e.key === "c") setSubsOn((s) => !s);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [volume, muted, locked]);

  const toggleFs = async (e?: React.SyntheticEvent) => {
    e?.stopPropagation();
    e?.preventDefault();
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        try {
          (screen.orientation as any)?.unlock?.();
        } catch {
          /* ignore */
        }
      } else {
        await el.requestFullscreen();
        try {
          await (screen.orientation as any)?.lock?.("landscape");
        } catch {
          /* ignore */
        }
      }
    } catch {
      /* ignore */
    }
    bumpUI();
  };

  const togglePiP = async (e?: React.SyntheticEvent) => {
    e?.stopPropagation();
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

  const takeScreenshot = (e?: React.SyntheticEvent) => {
    e?.stopPropagation();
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
    if (!v || !v.videoWidth) {
      setPreviewTime(t);
      return;
    }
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

  // --- Gesture layer only (not controls) ---
  const onGestureDown = (e: React.PointerEvent) => {
    if (locked) return;
    const v = videoRef.current;
    if (!v) return;
    const rect = containerRef.current!.getBoundingClientRect();
    const now = Date.now();
    const relX = e.clientX - rect.left;

    if (lastTap.current && now - lastTap.current.t < 320 && Math.abs(lastTap.current.x - e.clientX) < 60) {
      const third = rect.width / 3;
      if (relX < third) seekBy(-10);
      else if (relX > third * 2) seekBy(10);
      else togglePlay();
      lastTap.current = null;
      return;
    }
    lastTap.current = { t: now, x: e.clientX };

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
      startVol: volume,
      startBright: brightness,
      startTime: v.currentTime,
      moved: false,
      pointerId: e.pointerId,
    };
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  const onGestureMove = (e: React.PointerEvent) => {
    if (locked) return;
    const v = videoRef.current;
    if (!v) return;
    const g = gesture.current;
    if (g.pointerId == null) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (!g.mode) {
      if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
      g.moved = true;
      if (longPress.current) {
        clearTimeout(longPress.current);
        longPress.current = null;
      }
      if (Math.abs(dy) > Math.abs(dx) * 1.05) {
        const rect = containerRef.current!.getBoundingClientRect();
        // Left half → volume (pill RIGHT); Right half → brightness (pill LEFT)
        g.mode = e.clientX - rect.left < rect.width / 2 ? "vol" : "brightness";
      } else {
        g.mode = "seek";
        setScrubbing(true);
      }
    }
    if (g.mode === "vol") {
      e.preventDefault();
      applyVolume(g.startVol - dy / 180);
      setShowVol(true);
      setShowBright(false);
    } else if (g.mode === "brightness") {
      e.preventDefault();
      const nb = Math.max(0.3, Math.min(1.5, g.startBright - dy / 180));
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

  const onGestureUp = () => {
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
    // Single tap: toggle chrome only
    if (!gesture.current.moved && !gesture.current.mode && !locked) {
      setShowUI((s) => {
        if (!s) bumpUI();
        return !s;
      });
    }
    gesture.current = {
      mode: null,
      startX: 0,
      startY: 0,
      startVol: volume,
      startBright: brightness,
      startTime: 0,
      moved: false,
      pointerId: null,
    };
    setScrubbing(false);
    setPreviewUrl(null);
    setTimeout(() => {
      setShowVol(false);
      setShowBright(false);
    }, 500);
  };

  const progress = dur ? (cur / dur) * 100 : 0;
  const bufPct = dur ? Math.min(100, (buffered / dur) * 100) : 0;
  const objectFit =
    fit === "cover" ? "object-cover" : fit === "fill" ? "object-fill" : "object-contain";
  const pipOk =
    typeof document !== "undefined" &&
    "pictureInPictureEnabled" in document &&
    document.pictureInPictureEnabled;

  const onBarPointer = (clientX: number, target: HTMLElement) => {
    const rect = target.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const t = ratio * (dur || 0);
    setCur(t);
    capturePreview(t);
    return t;
  };

  const volPct = Math.round((volume / 1.5) * 100);

  return (
    <div
      ref={containerRef}
      className={`relative w-full bg-black overflow-hidden select-none ${
        sticky && !isFullscreen
          ? "sticky top-0 z-40 aspect-video max-h-[42vh] sm:max-h-[52vh] md:max-h-[62vh] lg:max-h-[70vh]"
          : "aspect-video max-h-[55vh] sm:max-h-[70vh]"
      } ${
        isFullscreen ? "!max-h-none !aspect-auto fixed inset-0 z-[100] h-[100dvh] w-screen" : ""
      } ${className || ""}`}
    >
      {/* Video */}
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

      {/* Gesture layer — behind controls */}
      <div
        className="absolute inset-0 z-10"
        style={{ touchAction: "none" }}
        onPointerDown={onGestureDown}
        onPointerMove={onGestureMove}
        onPointerUp={onGestureUp}
        onPointerCancel={onGestureUp}
      />

      {buffering && !error && (
        <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center">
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
        <div className="absolute inset-0 z-30 grid place-items-center bg-black/70 px-4">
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

      {/* Double-tap seek — gradient ring animation */}
      {skipFlash && (
        <div
          className={`pointer-events-none absolute inset-y-0 z-20 flex w-[34%] items-center justify-center ${
            skipFlash.side === "left" ? "left-0" : "right-0"
          }`}
        >
          <div
            className="flex size-[88px] flex-col items-center justify-center rounded-full text-white"
            style={{
              background: "radial-gradient(circle, rgba(0,230,118,0.28) 0%, transparent 70%)",
              boxShadow: "0 0 0 3px rgba(0,230,118,0.55), 0 0 0 7px rgba(255,213,79,0.28)",
            }}
          >
            <span className="text-2xl font-bold leading-none">
              {skipFlash.side === "left" ? "−" : "+"}
              {skipFlash.sec}s
            </span>
          </div>
        </div>
      )}

      {hold2x && (
        <div className="pointer-events-none absolute left-1/2 top-16 z-30 -translate-x-1/2 rounded-full bg-black/65 px-3 py-1 text-xs font-bold text-white">
          2×
        </div>
      )}

      {/* Volume on RIGHT */}
      {showVol && (
        <div className="pointer-events-none absolute right-4 top-1/2 z-30 flex -translate-y-1/2 flex-col items-center gap-1.5 rounded-full border border-white/10 bg-black/60 px-2.5 py-3 backdrop-blur-md">
          {muted || volume === 0 ? <VolumeX className="size-4 text-white" /> : <Volume2 className="size-4 text-white" />}
          <div className="h-28 w-2 rounded-full bg-white/15 overflow-hidden flex flex-col justify-end">
            <div className="w-full rounded-full" style={{ height: `${volPct}%`, background: GRAD_V }} />
          </div>
          <span className="text-[10px] font-semibold text-white">{Math.round(volume * 100)}%</span>
        </div>
      )}

      {/* Brightness on LEFT */}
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

      {scrubbing && (
        <div className="pointer-events-none absolute left-1/2 bottom-28 z-30 -translate-x-1/2 rounded-lg overflow-hidden border border-white/20 shadow-xl bg-black">
          {previewUrl && <img src={previewUrl} alt="" className="w-36 h-20 object-cover" />}
          <div className="text-center text-[11px] text-white py-0.5 tabular-nums px-2">{fmt(previewTime)}</div>
        </div>
      )}

      {locked && (
        <button
          type="button"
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

      {/* ===== CONTROLS (z-30, above gesture layer) ===== */}
      {!locked && (
        <div
          className={`absolute inset-0 z-30 transition-opacity duration-200 ${
            showUI ? "opacity-100" : "opacity-0 pointer-events-none"
          }`}
        >
          {/* INLINE */}
          {!isFullscreen && (
            <>
              <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/85 to-transparent pointer-events-none" />
              {onBack && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onBack();
                  }}
                  className="absolute left-2.5 top-2.5 size-10 rounded-full bg-black/50 grid place-items-center text-white"
                  aria-label="Back"
                >
                  <ArrowLeft className="size-5" />
                </button>
              )}
              {!playing && (
                <button
                  type="button"
                  onClick={togglePlay}
                  className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 size-14 rounded-full bg-black/55 text-white grid place-items-center"
                  aria-label="Play"
                >
                  <Play className="size-7 fill-current ml-0.5" />
                </button>
              )}
              <div className="absolute inset-x-0 bottom-0 px-3 pb-2.5 pt-2">
                <div className="flex items-center gap-2.5 text-white">
                  <button type="button" onClick={togglePlay} className="shrink-0 p-1.5 -m-1" aria-label="Play/Pause">
                    {playing ? <Pause className="size-5 fill-current" /> : <Play className="size-5 fill-current" />}
                  </button>
                  <div
                    className="relative flex-1 h-[3px] rounded-full bg-white/30 cursor-pointer touch-none"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setScrubbing(true);
                      onBarPointer(e.clientX, e.currentTarget);
                    }}
                    onPointerMove={(e) => {
                      if (!scrubbing && e.buttons === 0) return;
                      e.stopPropagation();
                      onBarPointer(e.clientX, e.currentTarget);
                    }}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      seekTo(cur);
                      setScrubbing(false);
                      setPreviewUrl(null);
                    }}
                  >
                    <div className="absolute inset-y-0 left-0 rounded-full bg-white/25" style={{ width: `${bufPct}%` }} />
                    <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${progress}%`, background: GRAD }} />
                    <div
                      className="absolute top-1/2 size-2.5 -translate-y-1/2 rounded-full bg-white"
                      style={{ left: `calc(${progress}% - 5px)`, boxShadow: "0 0 0 2px rgba(0,230,118,0.5)" }}
                    />
                  </div>
                  <span className="shrink-0 text-[11px] tabular-nums text-white/90">
                    {fmtClock(cur)}/{fmtClock(dur)}
                  </span>
                  {pipOk && (
                    <button type="button" onClick={togglePiP} className="shrink-0 p-1.5 -m-1" aria-label="PiP">
                      <PictureInPicture2 className="size-5" />
                    </button>
                  )}
                  <button type="button" onClick={toggleFs} className="shrink-0 p-1.5 -m-1" aria-label="Fullscreen">
                    <Maximize className="size-5" />
                  </button>
                </div>
              </div>
            </>
          )}

          {/* FULLSCREEN */}
          {isFullscreen && (
            <>
              <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/75 to-transparent pointer-events-none" />
              <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/85 to-transparent pointer-events-none" />

              <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 px-3 pt-3">
                <div className="flex items-start gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={toggleFs}
                    className="size-11 shrink-0 rounded-full bg-black/40 grid place-items-center text-white"
                    aria-label="Exit fullscreen"
                  >
                    <ArrowLeft className="size-5" />
                  </button>
                  <div className="min-w-0 pt-1.5">
                    <div className="text-[15px] font-semibold text-white truncate">{title || "Movie"}</div>
                    {episodeLabel && <div className="text-[11px] text-white/70 truncate mt-0.5">{episodeLabel}</div>}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowSettings((s) => !s);
                    setShowSpeed(false);
                    setShowSubs(false);
                    setShowFit(false);
                  }}
                  className="size-11 grid place-items-center text-white/90"
                  aria-label="Settings"
                >
                  <Settings className="size-5" />
                </button>
              </div>

              {!playing && (
                <button
                  type="button"
                  onClick={togglePlay}
                  className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 size-16 rounded-full bg-black/50 border border-white/25 text-white grid place-items-center"
                  aria-label="Play"
                >
                  <Play className="size-8 fill-current ml-1" />
                </button>
              )}

              <div className="absolute inset-x-0 bottom-0 px-4 pb-4">
                <div
                  className="relative mb-3 h-[3px] w-full rounded-full bg-white/30 cursor-pointer touch-none"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setScrubbing(true);
                    onBarPointer(e.clientX, e.currentTarget);
                  }}
                  onPointerMove={(e) => {
                    if (!scrubbing && e.buttons === 0) return;
                    e.stopPropagation();
                    onBarPointer(e.clientX, e.currentTarget);
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    seekTo(cur);
                    setScrubbing(false);
                    setPreviewUrl(null);
                  }}
                >
                  <div className="absolute inset-y-0 left-0 rounded-full bg-white/25" style={{ width: `${bufPct}%` }} />
                  <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${progress}%`, background: GRAD }} />
                  <div
                    className="absolute top-1/2 size-2.5 -translate-y-1/2 rounded-full bg-white"
                    style={{ left: `calc(${progress}% - 5px)`, boxShadow: "0 0 0 2px rgba(0,230,118,0.5)" }}
                  />
                </div>
                <div className="flex items-center gap-0.5 text-white">
                  <span className="text-[12px] tabular-nums text-white/90 shrink-0 min-w-[92px]">
                    {fmt(cur)} / {fmt(dur)}
                  </span>
                  <div className="flex-1" />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowSubs((s) => !s);
                      setShowSpeed(false);
                      setShowFit(false);
                      setShowSettings(false);
                    }}
                    className={`size-11 grid place-items-center ${subsOn ? "text-primary" : "text-white/90"}`}
                    aria-label="Subtitles"
                  >
                    <span className="text-[11px] font-bold border border-current rounded px-1 py-0.5">CC</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowSpeed((s) => !s);
                      setShowSubs(false);
                      setShowFit(false);
                      setShowSettings(false);
                    }}
                    className="size-11 grid place-items-center text-[12px] font-bold text-white/90"
                    aria-label="Speed"
                  >
                    {rate}×
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowFit((s) => !s);
                      setShowSpeed(false);
                      setShowSubs(false);
                      setShowSettings(false);
                    }}
                    className="size-11 grid place-items-center text-[10px] font-bold text-white/90"
                    aria-label="Fit"
                  >
                    FIT
                  </button>
                  {pipOk && (
                    <button type="button" onClick={togglePiP} className="size-11 grid place-items-center text-white/90" aria-label="PiP">
                      <PictureInPicture2 className="size-[18px]" />
                    </button>
                  )}
                  <button type="button" onClick={takeScreenshot} className="size-11 grid place-items-center text-white/90" aria-label="Screenshot">
                    <Camera className="size-[18px]" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setLocked(true);
                    }}
                    className="size-11 grid place-items-center text-white/90"
                    aria-label="Lock"
                  >
                    <Lock className="size-[18px]" />
                  </button>
                  <button type="button" onClick={toggleFs} className="size-11 grid place-items-center text-white/90" aria-label="Exit fullscreen">
                    <Minimize className="size-[18px]" />
                  </button>
                </div>
              </div>

              {(showSpeed || showFit || showSubs || showSettings) && (
                <div
                  className="absolute left-3 right-3 bottom-24 z-40 max-w-sm ml-auto rounded-2xl border border-white/15 bg-black/92 p-3 backdrop-blur-xl shadow-2xl"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-white/80">
                      {showSpeed ? "Speed" : showFit ? "Display" : showSubs ? "Subtitles" : "Settings"}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowSpeed(false);
                        setShowFit(false);
                        setShowSubs(false);
                        setShowSettings(false);
                      }}
                    >
                      <X className="size-4 text-white/60" />
                    </button>
                  </div>
                  {showSpeed && (
                    <div className="grid grid-cols-4 gap-2">
                      {RATES.map((r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => {
                            if (videoRef.current) videoRef.current.playbackRate = r;
                            setRate(r);
                            prevRate.current = r;
                            setShowSpeed(false);
                          }}
                          className={`rounded-xl py-2.5 text-sm font-semibold ${rate === r ? "text-black" : "bg-white/10 text-white"}`}
                          style={rate === r ? { background: GRAD } : undefined}
                        >
                          {r}×
                        </button>
                      ))}
                    </div>
                  )}
                  {showFit && (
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
                            try {
                              localStorage.setItem("d4_player_fit", mode);
                            } catch {
                              /* ignore */
                            }
                            setShowFit(false);
                          }}
                          className={`rounded-xl py-2.5 text-sm font-semibold ${fit === mode ? "text-black" : "bg-white/10 text-white"}`}
                          style={fit === mode ? { background: GRAD } : undefined}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                  {showSubs && (
                    <>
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
                    </>
                  )}
                  {showSettings && (
                    <div className="space-y-1">
                      <button
                        type="button"
                        className="w-full rounded-xl bg-white/10 px-3 py-2.5 text-left text-sm text-white"
                        onClick={() => {
                          setShowSettings(false);
                          setShowSpeed(true);
                        }}
                      >
                        Playback speed · {rate}×
                      </button>
                      <button
                        type="button"
                        className="w-full rounded-xl bg-white/10 px-3 py-2.5 text-left text-sm text-white"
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
                    </div>
                  )}
                </div>
              )}
            </>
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
