import { useEffect, useState } from "react";
import { Logo } from "./Logo";

/**
 * Classic splash: large centered logo, auto-dismiss ~2.8s, no "tap to continue".
 */
export function SplashScreen({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const outT = window.setTimeout(() => setLeaving(true), 2400);
    const doneT = window.setTimeout(onDone, 2900);
    return () => {
      window.clearTimeout(outT);
      window.clearTimeout(doneT);
    };
  }, [onDone]);

  return (
    <div
      className={`fixed inset-0 z-[100] grid place-items-center overflow-hidden transition-opacity duration-500 ${
        leaving ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
      style={{
        background:
          "radial-gradient(ellipse at 50% 42%, #0a1f14 0%, #050707 55%, #000 100%)",
      }}
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-50"
          style={{
            width: "min(90vw, 420px)",
            height: "min(90vw, 420px)",
            background: "radial-gradient(circle, rgba(0,200,83,0.28) 0%, transparent 65%)",
            filter: "blur(40px)",
          }}
        />
      </div>

      <div
        className="relative z-10 flex flex-col items-center px-6 text-center"
        style={{ animation: "splashIn .6s ease-out both" }}
      >
        <Logo size={120} glow className="mb-5 max-w-[42vw] sm:max-w-none" />
        <div className="text-3xl sm:text-4xl font-bold tracking-tight">
          <span className="text-gradient-emerald">D4</span>
          <span className="text-gradient-gold">MOVIES</span>
        </div>
        <div className="mt-2 text-[10px] sm:text-xs tracking-[0.4em] uppercase text-foreground/60">
          Powered by <span className="text-gradient-emerald font-semibold">D4TECH</span>
        </div>
        <div className="mt-8 relative h-1 w-36 overflow-hidden rounded-full bg-white/10">
          <div
            className="absolute inset-y-0 left-0 w-1/3 rounded-full bg-gradient-to-r from-primary to-gold"
            style={{ animation: "splashBar 1.2s ease-in-out infinite" }}
          />
        </div>
      </div>

      <style>{`
        @keyframes splashIn {
          from { opacity: 0; transform: scale(0.92); }
          to { opacity: 1; transform: scale(1); }
        }
        @keyframes splashBar {
          0% { transform: translateX(-120%); }
          100% { transform: translateX(360%); }
        }
      `}</style>
    </div>
  );
}
