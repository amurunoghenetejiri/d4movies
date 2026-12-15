import { useEffect, useState } from "react";
import { Logo } from "./Logo";

/**
 * Fast, responsive splash — max ~2.4s, skippable after 0.8s.
 * Orb sizes use vw so phones stay tight; logo capped with max size.
 */
export function SplashScreen({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const [canSkip, setCanSkip] = useState(false);

  const finish = () => {
    setLeaving(true);
    window.setTimeout(onDone, 320);
  };

  useEffect(() => {
    const skipT = window.setTimeout(() => setCanSkip(true), 700);
    const outT = window.setTimeout(() => setLeaving(true), 2000);
    const doneT = window.setTimeout(onDone, 2350);
    return () => {
      window.clearTimeout(skipT);
      window.clearTimeout(outT);
      window.clearTimeout(doneT);
    };
  }, [onDone]);

  return (
    <div
      className={`fixed inset-0 z-[100] grid place-items-center overflow-hidden transition-opacity duration-300 ${
        leaving ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
      style={{
        background:
          "radial-gradient(ellipse at 50% 42%, #0a1f14 0%, #050707 58%, #000 100%)",
      }}
      onClick={() => canSkip && finish()}
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute left-1/2 top-[42%] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-60"
          style={{
            width: "min(70vw, 280px)",
            height: "min(70vw, 280px)",
            background: "radial-gradient(circle, rgba(0,200,83,0.32) 0%, transparent 68%)",
            filter: "blur(36px)",
          }}
        />
        <div
          className="absolute left-[18%] top-[68%] rounded-full opacity-40"
          style={{
            width: "min(40vw, 160px)",
            height: "min(40vw, 160px)",
            background: "radial-gradient(circle, rgba(255,215,0,0.18) 0%, transparent 70%)",
            filter: "blur(28px)",
          }}
        />
      </div>

      <div className="relative z-10 flex flex-col items-center px-6 text-center">
        <div
          className="mb-4"
          style={{ animation: "splashIn .45s ease-out both" }}
        >
          <Logo size={72} glow className="!size-auto max-w-[28vw] sm:max-w-none" />
        </div>
        <div
          className="text-2xl sm:text-3xl font-bold tracking-tight"
          style={{ animation: "splashIn .5s .12s ease-out both" }}
        >
          <span className="text-gradient-emerald">D4</span>
          <span className="text-gradient-gold">MOVIES</span>
        </div>
        <div
          className="mt-2 text-[10px] sm:text-[11px] tracking-[0.35em] uppercase text-foreground/65"
          style={{ animation: "splashIn .5s .2s ease-out both" }}
        >
          Powered by <span className="text-gradient-emerald font-semibold">D4TECH</span>
        </div>
        <div className="mt-5 relative h-1 w-40 sm:w-52 overflow-hidden rounded-full bg-white/10">
          <div
            className="absolute inset-y-0 left-0 w-1/3 rounded-full bg-gradient-to-r from-primary to-gold"
            style={{ animation: "splashBar 1.1s ease-in-out infinite" }}
          />
        </div>
        {canSkip && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              finish();
            }}
            className="mt-6 text-[10px] tracking-widest uppercase text-foreground/60 hover:text-foreground"
          >
            Tap to continue
          </button>
        )}
      </div>

      <style>{`
        @keyframes splashIn {
          from { opacity: 0; transform: translateY(10px) scale(0.96); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes splashBar {
          0% { transform: translateX(-120%); }
          100% { transform: translateX(360%); }
        }
      `}</style>
    </div>
  );
}
