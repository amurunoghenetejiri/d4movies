import { useEffect, useState } from "react";

/**
 * Full-bleed branded splash — exact D4 Movies poster art + dual green spinner.
 * Matches the official loading frame (spinner under the tagline).
 */
export function SplashScreen({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const [canSkip, setCanSkip] = useState(false);

  const finish = () => {
    setLeaving(true);
    setTimeout(onDone, 480);
  };

  useEffect(() => {
    const skipT = setTimeout(() => setCanSkip(true), 1600);
    const outT = setTimeout(() => setLeaving(true), 4000);
    const doneT = setTimeout(onDone, 4500);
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
      role="status"
      aria-label="Loading D4 Movies"
    >
      <img
        src="/splash-d4movies.png"
        alt="D4 Movies"
        className="absolute inset-0 h-full w-full object-cover object-center select-none"
        draggable={false}
        decoding="async"
      />

      {/* Soft vignette so spinner stays readable */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at 50% 72%, transparent 30%, rgba(0,0,0,0.4) 100%)",
        }}
      />

      {/* Dual-ring green spinner (matches poster loading mark) */}
      <div className="absolute inset-x-0 bottom-[16%] md:bottom-[18%] flex flex-col items-center gap-3.5">
        <div className="relative size-11 md:size-12" aria-hidden>
          {/* Outer ring */}
          <div
            className="absolute inset-0 rounded-full border-[2.5px] border-transparent"
            style={{
              borderTopColor: "#39ff14",
              borderRightColor: "rgba(57,255,20,0.45)",
              animation: "d4SplashSpin 0.9s linear infinite",
            }}
          />
          {/* Inner ring (counter-spin for dual-spinner look) */}
          <div
            className="absolute inset-[5px] rounded-full border-[2px] border-transparent"
            style={{
              borderBottomColor: "#39ff14",
              borderLeftColor: "rgba(57,255,20,0.35)",
              animation: "d4SplashSpinRev 1.15s linear infinite",
            }}
          />
          {/* Soft glow */}
          <div
            className="absolute inset-2 rounded-full"
            style={{
              boxShadow: "0 0 18px 2px rgba(57,255,20,0.35)",
              animation: "d4SplashPulse 1.4s ease-in-out infinite",
            }}
          />
        </div>
        <p
          className="text-[11px] md:text-xs tracking-[0.32em] uppercase"
          style={{ color: "rgba(255,255,255,0.88)", textShadow: "0 0 12px rgba(57,255,20,0.35)" }}
        >
          Loading Movies…
        </p>
      </div>

      {canSkip && (
        <button
          type="button"
          onClick={finish}
          className="absolute bottom-6 right-6 text-[10px] tracking-[0.2em] uppercase text-white/85 hover:text-white border border-white/25 rounded-full px-4 py-1.5 backdrop-blur-md bg-black/35 transition-colors"
        >
          Skip
        </button>
      )}

      <style>{`
        @keyframes d4SplashSpin {
          to { transform: rotate(360deg); }
        }
        @keyframes d4SplashSpinRev {
          to { transform: rotate(-360deg); }
        }
        @keyframes d4SplashPulse {
          0%, 100% { opacity: 0.35; }
          50% { opacity: 0.7; }
        }
      `}</style>
    </div>
  );
}
