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
 * MovieBox-style player
 * Portrait: play | slim track (white) + filled gradient only on watched | time | PiP | FS
 * Landscape FS: left vertical rail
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
  const [scrubbing, setScrubbing] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTap = useRef<{ t: number; x: number } | null>(null);
  const longPress = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevRate = useRef(1);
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
      if (!showSpeed && !showSubs && !showFit && !scrubbing) setShowUI(false);
    }, 3200);
  };

  const flash = (msg: string) => {
    setFlashMsg(msg);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlashMsg(null), 650);
  };

  const seekBy = (sec: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + sec));
    setSkipFlash(sec < 0 ? "left" : "right");
    setTimeout(() => setSkipFlash(null), 420);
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
    const onTime = () => {
      if (!scrubbing) setCur(v.currentTime);
    };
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
  }, [src, scrubbing]);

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

  /** MovieBox timer: 0:00/1:34:17 style */
  const fmtClock = (s: number) => {
    if (!Number.isFinite(s) || s < 0) return "00:00";
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = Math.floor(s % 60);
    if (h > 0) {
      return `${h}:${m.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}`;
    }
    return `${m.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}`;
  };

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
    prevRate.current = r;
    setShowSpeed(false);
    flash(`${r}×`);
    bumpUI();
  };

  const seekToRatio = (ratio: number) => {
    const v = videoRef.current;
    if (!v || !dur) return;
    const t = Math.max(0, Math.min(dur, ratio * dur));
    v.currentTime = t;
    setCur(t);
  };

  const onBarPointer = (e: React.PointerEvent<HTMLDivElement>, vertical = false) => {
    const rect = e.currentTarget.getBoundingClientRect();
    let ratio: number;
    if (vertical) {
      ratio = 1 - (e.clientY - rect.top) / rect.height;
    } else {
      ratio = (e.clientX - rect.left) / rect.width;
    }
    seekToRatio(Math.max(0, Math.min(1, ratio)));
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
    const third = rect.width / 3;

    if (lastTap.current && now - lastTap.current.t < 300 && Math.abs(lastTap.current.x - t.clientX) < 50) {
      if (relX < third) seekBy(-10);
      else if (relX > third * 2) seekBy(10);
      else togglePlay();
      lastTap.current = null;
      return;
    }
    lastTap.current = { t: now, x: t.clientX };

    longPress.current = setTimeout(() => {
      if (videoRef.current) {
        prevRate.current = rate;
        videoRef.current.playbackRate = 2;
        setRate(2);
        flash("2×");
      }
    }, 480);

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
      if (Math.abs(dy) < 14 && Math.abs(dx) < 14) return;
      if (longPress.current) {
        clearTimeout(longPress.current);
        longPress.current = null;
      }
      if (Math.abs(dy) > Math.abs(dx) * 1.15) {
        const rect = containerRef.current!.getBoundingClientRect();
        g.mode = t.clientX - rect.left < rect.width / 2 ? "brightness" : "vol";
      } else {
        g.mode = "seek";
        setScrubbing(true);
      }
    }
    if (g.mode === "vol") {
      const nv = Math.max(0, Math.min(1, g.startVol - dy / 180));
      v.volume = nv;
      setVolume(nv);
      setMuted(nv === 0);
      setShowVolBar(true);
      setShowBrightBar(false);
    } else if (g.mode === "brightness") {
      const nb = Math.max(0.2, Math.min(1, g.startBright - dy / 180));
      setBrightness(nb);
      setShowBrightBar(true);
      setShowVolBar(false);
    } else if (g.mode === "seek") {
      const next = Math.max(0, Math.min(v.duration || 0, g.startTime + dx / 5.5));
      v.currentTime = next;
      setCur(next);
      bumpUI();
    }
  };

  const onTouchEnd = () => {
    if (longPress.current) {
      clearTimeout(longPress.current);
      longPress.current = null;
    }
    if (videoRef.current && rate === 2 && prevRate.current !== 2) {
      videoRef.current.playbackRate = prevRate.current || 1;
      setRate(prevRate.current || 1);
    }
    gestureRef.current.mode = null;
    setScrubbing(false);
    setTimeout(() => {
      setShowVolBar(false);
      setShowBrightBar(false);
    }, 450);
  };

  const progress = dur ? (cur / dur) * 100 : 0;
  const objectFit =
    fit === "cover" ? "object-cover" : fit === "fill" ? "object-fill" : "object-contain";

  /** Slim progress: white track, gradient only on watched portion */
  const ProgressBar = ({ vertical = false }: { vertical?: boolean }) => {
    if (vertical) {
      return (
        <div
          className="relative h-full w-1.5 rounded-full bg-white/30 touch-none cursor-pointer"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setScrubbing(true);
            onBarPointer(e, true);
          }}
          onPointerMove={(e) => {
            if (e.buttons) onBarPointer(e, true);
          }}
          onPointerUp={() => setScrubbing(false)}
        >
          <div
            className="absolute bottom-0 left-0 right-0 rounded-full"
            style={{
              height: `${progress}%`,
              background: "linear-gradient(180deg, #FFD700 0%, #00C853 100%)",
            }}
          />
          <div
            className="absolute left-1/2 size-3 -translate-x-1/2 rounded-full bg-white shadow"
            style={{ bottom: `calc(${progress}% - 6px)` }}
          />
        </div>
      );
    }
    return (
      <div
        className="relative h-[3px] flex-1 rounded-full bg-white/35 touch-none cursor-pointer"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setScrubbing(true);
          onBarPointer(e, false);
        }}
        onPointerMove={(e) => {
          if (e.buttons) onBarPointer(e, false);
        }}
        onPointerUp={() => setScrubbing(false)}
      >
        <div
          className="absolute inset-y-0 left-0 rounded-full"
          style={{
            width: `${progress}%`,
            background: "linear-gradient(90deg, #00C853 0%, #FFD700 100%)",
          }}
        />
        <div
          className="absolute top-1/2 size-[11px] -translate-y-1/2 rounded-full bg-white shadow-md"
          style={{ left: `calc(${progress}% - 5px)` }}
        />
      </div>
    );
  };

  return (
    <div
      ref={containerRef}
      className={`relative w-full bg-black overflow-hidden select-none aspect-video max-h-[55vh] sm:max-h-[70vh] ${
        isFullscreen ? "!max-h-none !aspect-auto fixed inset-0 z-[100] h-[100dvh] w-screen" : ""
      } ${className || ""}`}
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
            bumpUI();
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

      {skipFlash === "left" && (
        <div className="pointer-events-none absolute inset-y-0 left-0 z-20 flex w-[32%] items-center justify-center bg-gradient-to-r from-black/45 to-transparent">
          <div className="flex flex-col items-center gap-1 text-white">
            <span className="text-2xl font-bold">−10</span>
          </div>
        </div>
      )}
      {skipFlash === "right" && (
        <div className="pointer-events-none absolute inset-y-0 right-0 z-20 flex w-[32%] items-center justify-center bg-gradient-to-l from-black/45 to-transparent">
          <div className="flex flex-col items-center gap-1 text-white">
            <span className="text-2xl font-bold">+10</span>
          </div>
        </div>
      )}

      {showVolBar && (
        <div className="pointer-events-none absolute left-1/2 top-[42%] z-30 flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 rounded-full bg-black/75 px-3 py-2 backdrop-blur-md shadow-lg">
          <Volume2 className="size-4 text-white shrink-0" />
          <div className="h-1.5 w-28 rounded-full bg-white/25 overflow-hidden">
            <div className="h-full rounded-full bg-white" style={{ width: `${Math.round(volume * 100)}%` }} />
          </div>
        </div>
      )}
      {showBrightBar && (
        <div className="pointer-events-none absolute left-1/2 top-[42%] z-30 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5 rounded-full bg-black/75 px-2.5 py-3 backdrop-blur-md shadow-lg">
          <div className="size-3.5 rounded-full border-2 border-yellow-200" />
          <div className="h-24 w-1.5 rounded-full bg-white/25 overflow-hidden flex flex-col justify-end">
            <div className="w-full rounded-full bg-white" style={{ height: `${Math.round(brightness * 100)}%` }} />
          </div>
        </div>
      )}

      {flashMsg && !showVolBar && !showBrightBar && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 z-30 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/60 px-4 py-2 text-sm font-semibold text-white backdrop-blur-md">
          {flashMsg}
        </div>
      )}

      {/* ===== PORTRAIT — MovieBox chrome ===== */}
      {!isFullscreen && (
        <>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className={`absolute left-3 top-3 z-20 size-9 rounded-full bg-black/45 backdrop-blur grid place-items-center text-white transition-opacity ${
                showUI ? "opacity-100" : "opacity-0 pointer-events-none"
              }`}
              aria-label="Back"
            >
              <ChevronLeft className="size-5" />
            </button>
          )}

          {!playing && (
            <button
              type="button"
              onClick={togglePlay}
              className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 size-14 rounded-full bg-black/50 text-white grid place-items-center backdrop-blur-sm"
              aria-label="Play"
            >
              <Play className="size-7 fill-current ml-0.5" />
            </button>
          )}

          {/* Single row: play | slim bar | time | PiP | FS  — like MovieBox / Other Mommy */}
          <div
            className={`absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-3 pb-2.5 pt-8 transition-opacity ${
              showUI ? "opacity-100" : "opacity-0 pointer-events-none"
            }`}
          >
            <div className="flex items-center gap-2.5 text-white">
              <button type="button" onClick={togglePlay} className="shrink-0 p-0.5" aria-label="Play/Pause">
                {playing ? (
                  <Pause className="size-[18px] fill-current" />
                ) : (
                  <Play className="size-[18px] fill-current" />
                )}
              </button>

              <ProgressBar />

              <span className="shrink-0 text-[11px] tabular-nums text-white/90 tracking-tight">
                {fmtClock(cur)}/{fmtClock(dur)}
              </span>

              <button type="button" onClick={togglePiP} className="shrink-0 p-0.5 opacity-95" aria-label="PiP">
                <PictureInPicture2 className="size-[18px]" />
              </button>
              <button type="button" onClick={toggleFs} className="shrink-0 p-0.5" aria-label="Fullscreen">
                <Maximize className="size-[18px]" />
              </button>
            </div>
          </div>
        </>
      )}

      {/* ===== FULLSCREEN LANDSCAPE ===== */}
      {isFullscreen && (
        <>
          <div
            className={`absolute right-4 top-1/2 z-20 -translate-y-1/2 transition-opacity ${
              showUI ? "opacity-100" : "opacity-0 pointer-events-none"
            }`}
          >
            <p
              className="max-h-[70vh] overflow-hidden text-sm font-medium text-white/90"
              style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
            >
              {title || "Movie"}
            </p>
          </div>

          <div
            className={`absolute left-0 inset-y-0 z-20 flex items-stretch gap-2 pl-2 py-5 transition-opacity ${
              showUI ? "opacity-100" : "opacity-0 pointer-events-none"
            }`}
          >
            <div className="flex flex-col items-center justify-between text-white py-1 w-9">
              <button type="button" onClick={togglePlay} className="p-1.5">
                {playing ? <Pause className="size-5 fill-current" /> : <Play className="size-5 fill-current" />}
              </button>
              <button type="button" onClick={() => seekBy(-10)} className="p-1.5">
                <SkipBack className="size-4" />
              </button>
              <button type="button" onClick={() => seekBy(10)} className="p-1.5">
                <SkipForward className="size-4" />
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
              >
                {muted || volume === 0 ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSpeed((s) => !s);
                  setShowSubs(false);
                  setShowFit(false);
                }}
                className="rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] font-bold"
              >
                {rate}×
              </button>
              <div className="flex-1 min-h-2" />
              <button
                type="button"
                onClick={() => {
                  setShowFit((s) => !s);
                  setShowSpeed(false);
                  setShowSubs(false);
                }}
                className="p-1.5 text-[10px] font-bold uppercase"
              >
                Fit
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSubs((s) => !s);
                  setShowSpeed(false);
                  setShowFit(false);
                }}
                className={`p-1.5 ${subsOn ? "text-primary" : ""}`}
              >
                <Subtitles className="size-4" />
              </button>
              <button type="button" onClick={togglePiP} className="p-1.5">
                <PictureInPicture2 className="size-4" />
              </button>
              <button type="button" onClick={toggleFs} className="size-8 rounded-full bg-white/15 grid place-items-center">
                <Minimize className="size-4" />
              </button>
            </div>

            <div className="relative flex w-6 flex-col items-center justify-center py-6">
              <span
                className="mb-1 text-[9px] text-white/80 tabular-nums"
                style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
              >
                {fmtClock(cur)}
              </span>
              <div className="relative flex-1 w-full flex justify-center min-h-[40vh] py-2">
                <ProgressBar vertical />
              </div>
              <span
                className="mt-1 text-[9px] text-white/80 tabular-nums"
                style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
              >
                {fmtClock(dur)}
              </span>
            </div>
          </div>

          {!playing && (
            <button
              type="button"
              onClick={togglePlay}
              className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 size-14 rounded-full bg-black/40 text-white grid place-items-center backdrop-blur-sm"
            >
              <Play className="size-7 fill-current ml-0.5" />
            </button>
          )}

          {showSpeed && (
            <div className="absolute left-16 bottom-8 z-40 w-56 rounded-2xl border border-white/15 bg-black/90 p-3 backdrop-blur-xl">
              <div className="mb-2 flex justify-between">
                <span className="text-xs font-semibold text-white/80">Speed</span>
                <button type="button" onClick={() => setShowSpeed(false)}>
                  <X className="size-4 text-white/60" />
                </button>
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
          {showFit && (
            <div className="absolute left-16 bottom-8 z-40 w-56 rounded-2xl border border-white/15 bg-black/90 p-3 backdrop-blur-xl">
              <div className="mb-2 flex justify-between">
                <span className="text-xs font-semibold text-white/80">Fit</span>
                <button type="button" onClick={() => setShowFit(false)}>
                  <X className="size-4 text-white/60" />
                </button>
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
          {showSubs && (
            <div className="absolute left-16 bottom-8 z-40 w-64 rounded-2xl border border-white/15 bg-black/90 p-3 backdrop-blur-xl">
              <div className="mb-2 flex justify-between">
                <span className="text-xs font-semibold text-white/80">Language</span>
                <button type="button" onClick={() => setShowSubs(false)}>
                  <X className="size-4 text-white/60" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSubsOn(false);
                  setShowSubs(false);
                }}
                className={`mb-1 w-full rounded-xl px-3 py-2.5 text-left text-sm ${
                  !subsOn ? "bg-primary text-primary-foreground" : "bg-white/10 text-white"
                }`}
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
                  className={`mb-2 w-full rounded-xl px-3 py-2.5 text-left text-sm ${
                    subsOn ? "bg-primary text-primary-foreground" : "bg-white/10 text-white"
                  }`}
                >
                  English
                </button>
              )}
              <input
                value={customSubUrl}
                onChange={(e) => setCustomSubUrl(e.target.value)}
                placeholder="Paste .vtt subtitle URL"
                className="w-full rounded-xl border border-white/10 bg-white/10 px-3 py-2 text-xs text-white outline-none"
              />
            </div>
          )}
        </>
      )}

      {!src && (
        <div className="absolute inset-0 z-10 grid place-items-center bg-black/70 px-4 text-center text-sm text-white/70">
          No stream link yet — add a direct MKV/MP4 URL from Upload.
        </div>
      )}
    </div>
  );
}
