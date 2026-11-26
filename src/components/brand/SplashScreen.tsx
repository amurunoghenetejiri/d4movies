import { useEffect, useState } from "react";

/**
 * Full-bleed branded splash (D4 Movies poster art) + spinning loader.
 * Skippable after a short delay.
 */
export function SplashScreen({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const [canSkip, setCanSkip] = useState(false);

  const finish = () => {
    setLeaving(true);
    setTimeout(onDone, 450);
  };

  useEffect(() => {
    const skipT = setTimeout(() => setCanSkip(true), 1800);
    const outT = setTimeout(() => setLeaving(true), 4200);
    const doneT = setTimeout(onDone, 4700);
    return () => {
      clearTimeout(skipT);
      clearTimeout(outT);
      clearTimeout(doneT);
    };
  }, [onDone]);

  return (
    <div
      className={`fixed inset-0 z-[100] overflow-hidden transition-opacity duration-500 ${
        leaving ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
      style={{ background: "#000" }}
    >
      {/* Exact splash artwork — full cover, sharp */}
      <img
        src="/splash-d4movies.png"
        alt="D4 Movies"
        className="absolute inset-0 h-full w-full object-cover object-center select-none"
        draggable={false}
        decoding="async"
      />
      {/* Soft vignette so spinner stays readable on any crop */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at 50% 70%, transparent 35%, rgba(0,0,0,0.35) 100%)",
        }}
      />

      {/* Spinning loader over the art (near bottom-center like the design) */}
      <div className="absolute inset-x-0 bottom-[18%] flex flex-col items-center gap-3">
        <div
          className="size-10 rounded-full border-[3px] border-white/15 border-t-primary border-r-primary/70"
          style={{ animation: "d4SplashSpin 0.85s linear infinite" }}
          aria-hidden
        />
        <p className="text-xs tracking-[0.28em] uppercase text-white/80">Loading Movies…</p>
      </div>

      {canSkip && (
        <button
          type="button"
          onClick={finish}
          className="absolute bottom-6 right-6 text-xs tracking-widest uppercase text-foreground/80 hover:text-foreground border border-white/20 rounded-full px-4 py-1.5 backdrop-blur-md bg-black/30"
        >
          Skip
        </button>
      )}

      <style>{`
        @keyframes d4SplashSpin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
