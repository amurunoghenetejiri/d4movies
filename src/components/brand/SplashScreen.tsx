import { useEffect, useState } from "react";
import { Logo } from "./Logo";

/**
 * Original D4MOVIES splash: dark green field, concentric rings,
 * glowing logo, gold title, powered-by line, thin progress bar.
 */
export function SplashScreen({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const [canSkip, setCanSkip] = useState(false);
  const [progress, setProgress] = useState(0);

  const finish = () => {
    setLeaving(true);
    setTimeout(onDone, 450);
  };

  useEffect(() => {
    const skipT = setTimeout(() => setCanSkip(true), 1400);
    const outT = setTimeout(() => setLeaving(true), 3800);
    const doneT = setTimeout(onDone, 4300);
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / 3600);
      setProgress(p);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      clearTimeout(skipT);
      clearTimeout(outT);
      clearTimeout(doneT);
      cancelAnimationFrame(raf);
    };
  }, [onDone]);

  const rings = [
    { size: "w-[42vw] max-w-[11rem] md:max-w-[14rem]", opacity: 0.12 },
    { size: "w-[58vw] max-w-[16rem] md:max-w-[20rem]", opacity: 0.16 },
    { size: "w-[74vw] max-w-[21rem] md:max-w-[26rem]", opacity: 0.2 },
    { size: "w-[90vw] max-w-[26rem] md:max-w-[32rem]", opacity: 0.14 },
  ];

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden transition-opacity duration-500 ${
        leaving ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
      style={{
        background:
          "radial-gradient(ellipse at 50% 42%, #0a3d1a 0%, #03140a 45%, #000 100%)",
      }}
      role="status"
      aria-label="Loading D4 Movies"
    >
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
        {rings.map((r, i) => (
          <div
            key={i}
            className={`absolute aspect-square rounded-full border border-emerald-400/30 ${r.size}`}
            style={{
              opacity: r.opacity + 0.35,
              boxShadow: "0 0 40px rgba(57,255,20,0.08)",
              animation: `d4RingPulse ${2.2 + i * 0.4}s ease-in-out infinite`,
              animationDelay: `${i * 0.12}s`,
            }}
          />
        ))}
      </div>

      <div className="relative z-10 flex flex-col items-center gap-5 px-6">
        <div style={{ filter: "drop-shadow(0 0 32px rgba(57,255,20,0.6))" }}>
          <Logo size={112} glow />
        </div>

        <div className="text-center">
          <div
            className="font-display text-2xl md:text-[1.75rem] font-extrabold tracking-[0.14em]"
            style={{
              color: "#e8b923",
              textShadow: "0 0 24px rgba(232,185,35,0.4)",
            }}
          >
            D4MOVIES
          </div>
          <div className="mt-2 text-[10px] md:text-[11px] tracking-[0.38em] uppercase text-white/50">
            Powered by <span className="text-emerald-400/90 font-semibold tracking-[0.28em]">D4TECH</span>
          </div>
        </div>

        <div className="mt-3 h-[2px] w-36 md:w-44 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-600 via-emerald-400 to-emerald-300"
            style={{
              width: `${Math.round(progress * 100)}%`,
              boxShadow: "0 0 14px rgba(57,255,20,0.65)",
            }}
          />
        </div>
      </div>

      {canSkip && (
        <button
          type="button"
          onClick={finish}
          className="absolute bottom-8 right-6 text-[10px] tracking-[0.2em] uppercase text-white/70 hover:text-white border border-white/20 rounded-full px-4 py-1.5 backdrop-blur-md bg-black/30"
        >
          Skip
        </button>
      )}

      <style>{`
        @keyframes d4RingPulse {
          0%, 100% { opacity: 0.5; transform: scale(1); }
          50% { opacity: 1; transform: scale(1.015); }
        }
      `}</style>
    </div>
  );
}
