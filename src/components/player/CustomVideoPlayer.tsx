import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft, Settings, Pause, Play,
  PictureInPicture2, Maximize, Minimize, Lock, Unlock,
  Volume2, VolumeX, Sun, SkipBack, SkipForward,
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
  onPrevEpisode?: () => void;
  onNextEpisode?: () => void;
  hasPrevEpisode?: boolean;
  hasNextEpisode?: boolean;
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
  sticky = false,
  onPrevEpisode,
  onNextEpisode,
  hasPrevEpisode = false,
  hasNextEpisode = false,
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
  const [fit, setFit] = useState<FitMode>("contain");
  const [skipFlash, setSkipFlash] = useState<{ side: "left" | "right"; sec: number } | null>(null);
  const [showVol, setShowVol] = useState(false);
  const [showBright, setShowBright] = useState(false);
  const [showSpeed, setShowSpeed] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [locked, setLocked] = useState(false);
  const [scrubbing, setScrubbing] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hold2x, setHold2x] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skipAccum = useRef(0);
  const lastTap = useRef<{ t: number; x: number } | null>(null);
  const skipGestureUp = useRef(false);
  const lastToggleAt = useRef(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const sourceNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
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
    mode: null, startX: 0, startY: 0, startVol: 1, startBright: 1, startTime: 0, moved: false, pointerId: null,
  });
  const resumeKey = storageKey || (src ? `d4_resume_${src.slice(-48)}` : null);
    /** Volume 0–100% via standard HTMLMediaElement (reliable on mobile) */
  const applyVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    setVolume(clamped);
    setMuted(clamped === 0);
    const v = videoRef.current;
    if (!v) return;
    try {
      v.volume = clamped;
      v.muted = clamped === 0;
    } catch {
      /* ignore */
    }
  }, []);
  const bumpUI = useCallback(() => {
    if (locked) return;
    setShowUI(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (!showSpeed && !showSettings && !scrubbing && playing) setShowUI(false);
    }, 3200);
  }, [locked, showSpeed, showSettings, scrubbing, playing]);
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
    const now = Date.now();
    // Debounce rapid double-fire (pointer + click)
    if (now - lastToggleAt.current < 280) return;
    lastToggleAt.current = now;
    const v = videoRef.current;
    if (!v) return;
    if (v.muted || volume === 0) applyVolume(volume === 0 ? 1 : volume);
    if (v.paused) {
      void v.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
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
  // Hard reset when stream changes
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    setError(null);
    setBuffering(false);
    setCur(0);
    setDur(0);
    setBuffered(0);
    setPlaying(false);
    setSkipFlash(null);
    try {
      v.pause();
      v.dataset.retryAttempt = "0";
      if (src) {
        v.src = src;
        v.load();
      } else {
        v.removeAttribute("src");
        v.load();
      }
    } catch { /* ignore */ }
  }, [src]);
  useEffect(() => {
    const onFs = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // Publish player height so the movie page spacer matches exactly (no blank gap)
  useEffect(() => {
    if (!sticky || isFullscreen) {
      document.documentElement.style.removeProperty("--d4-player-h");
      return;
    }
    const el = containerRef.current;
    if (!el) return;
    const publish = () => {
      const h = el.getBoundingClientRect().height;
      if (h > 0) document.documentElement.style.setProperty("--d4-player-h", `${Math.round(h)}px`);
    };
    publish();
    const ro = new ResizeObserver(publish);
    ro.observe(el);
    window.addEventListener("resize", publish);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", publish);
      document.documentElement.style.removeProperty("--d4-player-h");
    };
  }, [sticky, isFullscreen, src]);
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onTime = () => {
      if (!scrubbing) setCur(v.currentTime);
      if (resumeKey && v.currentTime > 3) {
        try { localStorage.setItem(resumeKey, String(v.currentTime)); } catch { /* ignore */ }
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
        } catch { /* ignore */ }
      }
    };
    const onProg = () => {
      try {
        if (v.buffered.length) setBuffered(v.buffered.end(v.buffered.length - 1));
      } catch { /* ignore */ }
    };
    const onWait = () => setBuffering(true);
    const onPlaying = () => {
      setBuffering(false);
      setPlaying(true);
      setError(null);
      // Guarantee audible output after user gesture
      try {
        if (v.volume === 0 || v.muted) {
          v.volume = volume > 0 ? volume : 1;
          v.muted = false;
          setVolume(v.volume);
          setMuted(false);
        }
      } catch { /* ignore */ }
    };
    const onPause = () => setPlaying(false);
    const onErr = () => {
      const code = v.error?.code;
      if (!src) return;
      const isBlob = (src || "").startsWith("blob:");
      if (isBlob) {
        setError(
          code === 4
            ? "This partial file can't play yet (format needs more data). Let it download further, or finish the download."
            : "Could not play downloaded file. Try Resume download, then Play again.",
        );
      } else {
        const cur = v.getAttribute("src") || v.src || "";
        const attempt = Number(v.dataset.retryAttempt || "0");
        try {
          // Unwrap proxy → direct
          if (attempt < 1 && cur.includes("/api/family-media") && cur.includes("stream=")) {
            const u = new URL(cur, window.location.origin);
            const remote = u.searchParams.get("stream");
            if (remote) {
              v.dataset.retryAttempt = "1";
              v.src = remote;
              v.load();
              void v.play().catch(() => undefined);
              return;
            }
          }
          // archive.org/download → resolve ia* DIRECT (no proxy)
          if (attempt < 2 && /archive\.org/i.test(cur)) {
            v.dataset.retryAttempt = "2";
            void (async () => {
              try {
                let next = cur;
                try {
                  const res = await fetch(`/api/resolve-media?url=${encodeURIComponent(cur)}`);
                  const data = (await res.json()) as { url?: string };
                  if (data.url) next = data.url;
                } catch { /* keep cur */ }
                // Strip any accidental proxy wrapping
                if (next.includes("stream=")) {
                  try {
                    next = new URL(next, window.location.origin).searchParams.get("stream") || next;
                  } catch { /* */ }
                }
                v.src = next;
                v.load();
                await v.play().catch(() => undefined);
              } catch {
                setError("Could not load this Archive stream");
              }
            })();
            return;
          }
        } catch {
          /* ignore */
        }
        setError("Could not load this stream");
      }
    };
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

  // Reset error + force reload whenever the stream URL changes (blob partial play)
  useEffect(() => {
    setError(null);
    setBuffering(!!src);
    const v = videoRef.current;
    if (!v || !src) return;
    try {
      if (v.getAttribute("src") !== src) {
        v.src = src;
      }
      v.load();
    } catch {
      /* ignore */
    }
  }, [src]);

  const toggleFs = async (e?: React.SyntheticEvent) => {
    e?.stopPropagation();
    e?.preventDefault();
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        try { (screen.orientation as any)?.unlock?.(); } catch { /* ignore */ }
      } else {
        await el.requestFullscreen();
        try { await (screen.orientation as any)?.lock?.("landscape"); } catch { /* ignore */ }
      }
    } catch { /* ignore */ }
    bumpUI();
  };

  const togglePip = async (e?: React.SyntheticEvent) => {
    e?.stopPropagation();
    e?.preventDefault();
    const v = videoRef.current;
    if (!v) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled && typeof v.requestPictureInPicture === "function") {
        await v.requestPictureInPicture();
      }
    } catch { /* ignore */ }
    bumpUI();
  };

  // Laptop / desktop keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || (e.target as HTMLElement)?.isContentEditable) return;
      if (!videoRef.current) return;
      switch (e.key) {
        case " ":
        case "k":
        case "K":
          e.preventDefault();
          togglePlay();
          break;
        case "ArrowRight":
        case "l":
        case "L":
          e.preventDefault();
          seekBy(10);
          break;
        case "ArrowLeft":
        case "j":
        case "J":
          e.preventDefault();
          seekBy(-10);
          break;
        case "ArrowUp":
          e.preventDefault();
          applyVolume((videoRef.current?.volume ?? volume) + 0.07);
          setShowVol(true);
          setTimeout(() => setShowVol(false), 800);
          bumpUI();
          break;
        case "ArrowDown":
          e.preventDefault();
          applyVolume((videoRef.current?.volume ?? volume) - 0.07);
          setShowVol(true);
          setTimeout(() => setShowVol(false), 800);
          bumpUI();
          break;
        case "f":
        case "F":
          e.preventDefault();
          void toggleFs();
          break;
        case "m":
        case "M": {
          e.preventDefault();
          const cur = videoRef.current?.volume ?? volume;
          const isMuted = videoRef.current?.muted || cur === 0;
          applyVolume(isMuted ? (volume || 1) : 0);
          setShowVol(true);
          setTimeout(() => setShowVol(false), 800);
          break;
        }
        case "p":
        case "P":
          e.preventDefault();
          void togglePip();
          break;
        case "Escape":
          if (document.fullscreenElement) void document.exitFullscreen();
          break;
        default:
          break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const onGestureDown = (e: React.PointerEvent) => {
    if (locked) return;
    const v = videoRef.current;
    if (!v) return;
    const rect = containerRef.current!.getBoundingClientRect();
    const now = Date.now();
    const relX = e.clientX - rect.left;
    if (lastTap.current && now - lastTap.current.t < 420 && Math.abs(lastTap.current.x - e.clientX) < 100) {
      const third = rect.width / 3;
      if (longPress.current) { clearTimeout(longPress.current); longPress.current = null; }
      if (relX < third) seekBy(-10);
      else if (relX > third * 2) seekBy(10);
      else togglePlay();
      lastTap.current = null;
      skipGestureUp.current = true; // don't toggle UI on the matching pointerup
      gesture.current = { mode: null, startX: 0, startY: 0, startVol: volume, startBright: brightness, startTime: 0, moved: true, pointerId: null };
      e.preventDefault();
      e.stopPropagation();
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
    try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* ignore */ }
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
      if (longPress.current) { clearTimeout(longPress.current); longPress.current = null; }
      if (Math.abs(dy) > Math.abs(dx) * 1.05) {
        const rect = containerRef.current!.getBoundingClientRect();
        // Left swipe → volume (pill on right); right swipe → brightness (pill on left)
        g.mode = e.clientX - rect.left < rect.width / 2 ? "vol" : "brightness";
      } else {
        g.mode = "seek";
        setScrubbing(true);
      }
    }
    if (g.mode === "vol") {
      e.preventDefault();
      applyVolume(g.startVol - dy / 160);
      setShowVol(true);
      setShowBright(false);
    } else if (g.mode === "brightness") {
      e.preventDefault();
      setBrightness(Math.max(0.3, Math.min(1.5, g.startBright - dy / 160)));
      setShowBright(true);
      setShowVol(false);
    } else if (g.mode === "seek") {
      e.preventDefault();
      const next = Math.max(0, Math.min(v.duration || 0, g.startTime + dx / 4));
      setCur(next);
      bumpUI();
    }
  };
  const onGestureUp = () => {
    if (longPress.current) { clearTimeout(longPress.current); longPress.current = null; }
    if (hold2x && videoRef.current) {
      videoRef.current.playbackRate = prevRate.current || 1;
      setRate(prevRate.current || 1);
      setHold2x(false);
    }
    if (gesture.current.mode === "seek" && videoRef.current) {
      videoRef.current.currentTime = cur;
    }
    if (skipGestureUp.current) {
      skipGestureUp.current = false;
      gesture.current = { mode: null, startX: 0, startY: 0, startVol: volume, startBright: brightness, startTime: 0, moved: false, pointerId: null };
      setScrubbing(false);
      setTimeout(() => { setShowVol(false); setShowBright(false); }, 500);
      return;
    }
    if (!gesture.current.moved && !gesture.current.mode && !locked) {
      setShowUI((s) => {
        if (!s) bumpUI();
        return !s;
      });
    }
    gesture.current = { mode: null, startX: 0, startY: 0, startVol: volume, startBright: brightness, startTime: 0, moved: false, pointerId: null };
    setScrubbing(false);
    setTimeout(() => { setShowVol(false); setShowBright(false); }, 500);
  };
  const progress = dur ? (cur / dur) * 100 : 0;
  const bufPct = dur ? Math.min(100, (buffered / dur) * 100) : 0;
  const objectFit = fit === "cover" ? "object-cover" : fit === "fill" ? "object-fill" : "object-contain";
  const volPct = Math.round(volume * 100);
  const volLabel = `${Math.round(Math.max(0, Math.min(100, volume * 100)))}%`;
  const onBarPointer = (clientX: number, target: HTMLElement) => {
    const rect = target.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const t = ratio * (dur || 0);
    setCur(t);
    return t;
  };
  const SeekBar = ({ tall }: { tall?: boolean }) => (
    <div
      className={`relative w-full flex items-center cursor-pointer touch-none ${tall ? "h-6 mb-3" : "h-5 flex-1"}`}
      onPointerDown={(e) => {
        e.stopPropagation();
        e.preventDefault();
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
        setScrubbing(true);
        seekTo(onBarPointer(e.clientX, e.currentTarget));
      }}
      onPointerMove={(e) => {
        if (!scrubbing) return;
        e.stopPropagation();
        e.preventDefault();
        onBarPointer(e.clientX, e.currentTarget);
      }}
      onPointerUp={(e) => {
        e.stopPropagation();
        seekTo(cur);
        setScrubbing(false);
      }}
      onPointerCancel={() => setScrubbing(false)}
    >
      <div className={`relative w-full rounded-full bg-white/30 ${tall ? "h-[6px]" : "h-[5px]"}`}>
        <div className="absolute inset-y-0 left-0 rounded-full bg-white/25" style={{ width: `${bufPct}%` }} />
        <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${progress}%`, background: GRAD }} />
        <div
          className={`absolute top-1/2 -translate-y-1/2 rounded-full bg-white ${tall ? "size-4" : "size-3"}`}
          style={{ left: `calc(${progress}% - ${tall ? 8 : 6}px)`, boxShadow: "0 0 0 2px rgba(0,230,118,0.4)" }}
        />
      </div>
    </div>
  );
  return (
    <div
      ref={containerRef}
      className={`relative w-full bg-black overflow-hidden select-none ${
        !isFullscreen
          ? `${sticky ? "sticky top-0 z-40" : ""} aspect-video max-h-[42vh] sm:max-h-[52vh] md:max-h-[58vh] lg:max-h-[64vh]`
          : "fixed inset-0 z-[100] h-[100dvh] w-screen !max-h-none !aspect-auto"
      } ${className || ""}`}
    >
      <div className="absolute inset-0" style={{ filter: `brightness(${brightness})` }}>
        <video
          ref={videoRef}
          src={src || undefined}
          poster={poster}
          playsInline
          preload="metadata"
          controlsList="nodownload"
          className={`h-full w-full bg-black ${objectFit}`}
          {...(src && /archive\.org/i.test(src)
            ? {}
            : { referrerPolicy: (src || "").startsWith("/api/") ? "origin" : "no-referrer" })}
        >
          {subtitleUrl && (
            <track kind="subtitles" src={subtitleUrl} srcLang="en" label="English" default />
          )}
        </video>
      </div>
      <div
        className="absolute inset-0 z-[25]"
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
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-black/70 px-4 text-center text-sm text-white/80">
          <p>{error}</p>
          {!!src && /archive\.org/i.test(src) && (
            <button
              type="button"
              className="rounded-full bg-primary px-4 py-2 text-xs font-medium text-primary-foreground"
              onClick={() => {
                let u = src || "";
                try {
                  if (u.includes("stream=")) {
                    u = new URL(u, window.location.origin).searchParams.get("stream") || u;
                  }
                } catch { /* */ }
                window.open(u, "_blank", "noopener,noreferrer");
              }}
            >
              Open Archive link in browser
            </button>
          )}
        </div>
      )}
      {skipFlash && (
        <div
          className={`pointer-events-none absolute inset-y-0 z-20 flex w-[34%] items-center justify-center ${
            skipFlash.side === "left" ? "left-0" : "right-0"
          }`}
        >
          <div
            className="flex size-14 sm:size-16 md:size-[72px] flex-col items-center justify-center rounded-full text-white"
            style={{
              background: "radial-gradient(circle, rgba(0,230,118,0.28) 0%, transparent 70%)",
              boxShadow: "0 0 0 2px rgba(0,230,118,0.55), 0 0 0 5px rgba(255,213,79,0.22)",
            }}
          >
            <span className="text-sm sm:text-base md:text-lg font-bold leading-none">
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
      {showVol && (
        <div className="pointer-events-none absolute right-2 sm:right-3 md:right-5 top-1/2 z-30 flex -translate-y-1/2 flex-col items-center gap-1 sm:gap-1.5 rounded-full border border-white/15 bg-black/70 px-1.5 sm:px-2.5 py-2 sm:py-3 backdrop-blur-md shadow-lg max-h-[55%] sm:max-h-[70%]">
          {muted || volume === 0 ? <VolumeX className="size-3.5 sm:size-4 text-white shrink-0" /> : <Volume2 className="size-3.5 sm:size-4 text-white shrink-0" />}
          <div className="h-16 sm:h-24 md:h-28 w-1.5 sm:w-2 rounded-full bg-white/15 overflow-hidden flex flex-col justify-end shrink-0">
            <div className="w-full rounded-full transition-[height] duration-75" style={{ height: `${volPct}%`, background: GRAD_V }} />
          </div>
          <span className="text-[9px] sm:text-[10px] font-semibold text-white tabular-nums leading-none">{volLabel}</span>
        </div>
      )}
      {showBright && (
        <div className="pointer-events-none absolute left-2 sm:left-3 md:left-5 top-1/2 z-30 flex -translate-y-1/2 flex-col items-center gap-1 sm:gap-1.5 rounded-full border border-white/15 bg-black/70 px-1.5 sm:px-2.5 py-2 sm:py-3 backdrop-blur-md shadow-lg max-h-[55%] sm:max-h-[70%]">
          <Sun className="size-3.5 sm:size-4 text-white shrink-0" />
          <div className="h-16 sm:h-24 md:h-28 w-1.5 sm:w-2 rounded-full bg-white/15 overflow-hidden flex flex-col justify-end shrink-0">
            <div className="w-full rounded-full transition-[height] duration-75" style={{ height: `${Math.round(((brightness - 0.3) / 1.2) * 100)}%`, background: GRAD_V }} />
          </div>
          <span className="text-[9px] sm:text-[10px] font-semibold text-white tabular-nums leading-none">
            {Math.round(((brightness - 0.3) / 1.2) * 100)}%
          </span>
        </div>
      )}
      {locked && (
        <button
          type="button"
          onClick={() => setLocked(false)}
          className="pointer-events-auto absolute right-3 top-3 z-40 size-11 rounded-full bg-black/50 grid place-items-center text-white"
          aria-label="Unlock"
        >
          <Unlock className="size-5" />
        </button>
      )}
      {!locked && (
        <div className={`absolute inset-0 z-30 transition-opacity duration-200 pointer-events-none ${showUI ? "opacity-100" : "opacity-0"}`}>
          {!isFullscreen && (
            <>
              <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/85 to-transparent pointer-events-none" />
              {onBack && (
                <button type="button" onClick={(e) => { e.stopPropagation(); onBack(); }} className="pointer-events-auto absolute left-2.5 top-2.5 size-10 rounded-full bg-black/50 grid place-items-center text-white" aria-label="Back">
                  <ArrowLeft className="size-5" />
                </button>
              )}
              {!playing && (
                <button type="button" onClick={togglePlay} className="pointer-events-auto absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 size-14 rounded-full bg-black/55 text-white grid place-items-center" aria-label="Play">
                  <Play className="size-7 fill-current ml-0.5" />
                </button>
              )}
              <div className="absolute inset-x-0 bottom-0 px-2.5 pb-2 pt-1.5 pointer-events-auto">
                <div className="flex items-center gap-1 text-white">
                  {(hasPrevEpisode || hasNextEpisode) && (
                    <button
                      type="button"
                      disabled={!hasPrevEpisode}
                      onClick={(e) => { e.stopPropagation(); onPrevEpisode?.(); }}
                      className="shrink-0 p-0.5 disabled:opacity-30"
                      aria-label="Previous episode"
                    >
                      <SkipBack className="size-3.5 fill-current" />
                    </button>
                  )}
                  <button type="button" onClick={togglePlay} className="shrink-0 p-1 -m-0.5" aria-label="Play/Pause">
                    {playing ? <Pause className="size-4 fill-current" /> : <Play className="size-4 fill-current" />}
                  </button>
                  {(hasPrevEpisode || hasNextEpisode) && (
                    <button
                      type="button"
                      disabled={!hasNextEpisode}
                      onClick={(e) => { e.stopPropagation(); onNextEpisode?.(); }}
                      className="shrink-0 p-0.5 disabled:opacity-30"
                      aria-label="Next episode"
                    >
                      <SkipForward className="size-3.5 fill-current" />
                    </button>
                  )}
                  <SeekBar />
                  <span className="shrink-0 text-[10px] tabular-nums text-white/90">
                    {fmtClock(cur)}/{fmtClock(dur)}
                  </span>
                  <button type="button" onClick={togglePip} className="shrink-0 p-0.5" aria-label="Picture in picture">
                    <PictureInPicture2 className="size-4" />
                  </button>
                  <button type="button" onClick={toggleFs} className="shrink-0 p-0.5" aria-label="Fullscreen">
                    <Maximize className="size-4" />
                  </button>
                </div>
              </div>
            </>
          )}
          {isFullscreen && (
            <>
              <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/80 to-transparent pointer-events-none" />
              <div className="absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-black/90 to-transparent pointer-events-none" />
              <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-3 px-3 pt-3 pointer-events-auto">
                <div className="flex items-start gap-2 min-w-0">
                  <button type="button" onClick={toggleFs} className="size-11 shrink-0 rounded-full bg-black/40 grid place-items-center text-white" aria-label="Exit fullscreen">
                    <ArrowLeft className="size-5" />
                  </button>
                  <div className="min-w-0 pt-1.5">
                    <div className="text-[15px] font-semibold text-white truncate">{title || "Now playing"}</div>
                    {episodeLabel && <div className="text-xs text-white/70 truncate">{episodeLabel}</div>}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button type="button" onClick={() => setLocked(true)} className="size-11 grid place-items-center text-white/90" aria-label="Lock">
                    <Lock className="size-5" />
                  </button>
                  <button type="button" onClick={() => { setShowSettings((s) => !s); setShowSpeed(false); }} className="size-11 grid place-items-center text-white/90" aria-label="Settings">
                    <Settings className="size-5" />
                  </button>
                </div>
              </div>
              {!playing && (
                <button type="button" onClick={togglePlay} className="pointer-events-auto absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 size-16 rounded-full bg-black/50 border border-white/25 text-white grid place-items-center" aria-label="Play">
                  <Play className="size-8 fill-current ml-1" />
                </button>
              )}
              <div className="absolute inset-x-0 bottom-0 px-4 pb-5 pointer-events-auto">
                <SeekBar tall />
                <div className="flex items-center justify-between gap-2 text-white">
                  <div className="flex items-center gap-1.5">
                    {(hasPrevEpisode || hasNextEpisode) && (
                      <button
                        type="button"
                        disabled={!hasPrevEpisode}
                        onClick={(e) => { e.stopPropagation(); onPrevEpisode?.(); }}
                        className="p-1 disabled:opacity-30"
                        aria-label="Previous episode"
                      >
                        <SkipBack className="size-3.5 fill-current" />
                      </button>
                    )}
                    <button type="button" onClick={togglePlay} className="p-1" aria-label="Play/Pause">
                      {playing ? <Pause className="size-6 fill-current" /> : <Play className="size-6 fill-current" />}
                    </button>
                    {(hasPrevEpisode || hasNextEpisode) && (
                      <button
                        type="button"
                        disabled={!hasNextEpisode}
                        onClick={(e) => { e.stopPropagation(); onNextEpisode?.(); }}
                        className="p-1 disabled:opacity-30"
                        aria-label="Next episode"
                      >
                        <SkipForward className="size-3.5 fill-current" />
                      </button>
                    )}
                    <button type="button" onClick={() => applyVolume(muted || volume === 0 ? 1 : 0)} className="p-1" aria-label="Mute">
                      {muted || volume === 0 ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
                    </button>
                    <span className="text-xs tabular-nums text-white/90">{fmtClock(cur)} / {fmtClock(dur)}</span>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <button type="button" onClick={togglePip} className="p-1.5" aria-label="Picture in picture">
                      <PictureInPicture2 className="size-5" />
                    </button>
                    <button type="button" onClick={toggleFs} className="p-1.5" aria-label="Exit fullscreen">
                      <Minimize className="size-5" />
                    </button>
                  </div>
                </div>
              </div>
              {(showSettings || showSpeed) && (
                <div className="absolute right-3 bottom-28 z-40 w-52 rounded-2xl border border-white/10 bg-black/85 p-2 backdrop-blur-md pointer-events-auto">
                  {showSettings && (
                    <div className="space-y-1">
                      <button type="button" className="w-full rounded-xl bg-white/10 px-3 py-2.5 text-left text-sm text-white" onClick={() => { setShowSettings(false); setShowSpeed(true); }}>
                        Playback speed · {rate}×
                      </button>
                      <button type="button" className="w-full rounded-xl bg-white/10 px-3 py-2.5 text-left text-sm text-white" onClick={() => setFit((f) => (f === "contain" ? "cover" : f === "cover" ? "fill" : "contain"))}>
                        Display · {fit}
                      </button>
                    </div>
                  )}
                  {showSpeed && (
                    <div className="grid grid-cols-4 gap-1">
                      {RATES.map((r) => (
                        <button
                          key={r}
                          type="button"
                          className={`rounded-lg py-2 text-xs font-semibold ${rate === r ? "text-black" : "bg-white/10 text-white"}`}
                          style={rate === r ? { background: GRAD } : undefined}
                          onClick={() => {
                            setRate(r);
                            if (videoRef.current) videoRef.current.playbackRate = r;
                            setShowSpeed(false);
                          }}
                        >
                          {r}×
                        </button>
                      ))}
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
