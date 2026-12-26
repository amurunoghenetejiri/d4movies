import { useEffect, useState } from "react";
import { Logo } from "./Logo";

/**
 * Splash: oversized centered logo (responsive); title + tagline small underneath.
 */
export function SplashScreen({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const outT = window.setTimeout(() => setLeaving(true), 2700);
    const doneT = window.setTimeout(onDone, 3200);
    return () => {
      window.clearTimeout(outT);
      window.clearTimeout(doneT);
    };
  }, [onDone]);

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden transition-opacity duration-500 ${
        leaving ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
      style={{
        background:
          "radial-gradient(ellipse at 50% 38%, #0c2418 0%, #050707 52%, #000 100%)",
      }}
    >
      <div className="pointer-events-none absolute inset-0">
        <div
          className="absolute left-1/2 top-[36%] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            width: "min(95vw, 560px)",
            height: "min(95vw, 560px)",
            background: "radial-gradient(circle, rgba(0,230,100,0.28) 0%, transparent 70%)",
            filter: "blur(56px)",
          }}
        />
      </div>

      <div
        className="relative z-10 flex w-full flex-col items-center px-4 text-center"
        style={{ animation: "splashIn .55s ease-out both" }}
      >
        {/* Dominant centered icon */}
        <div
          className="flex items-center justify-center drop-shadow-[0_0_40px_rgba(0,200,83,0.35)]"
          style={{
            width: "min(72vw, 280px)",
            height: "min(72vw, 280px)",
          }}
        >
          <Logo
            size={280}
            glow
            className="!w-full !h-full [&_img]:!w-full [&_img]:!h-full [&_img]:!max-w-full [&_img]:rounded-2xl"
          />
        </div>

        {/* Compact copy under icon */}
        <div className="mt-3 sm:mt-4 space-y-1">
          <h1 className="text-lg sm:text-xl md:text-2xl font-bold tracking-tight leading-none">
            <span className="text-gradient-emerald">D4</span>
            <span className="text-gradient-gold">MOVIES</span>
          </h1>
          <p className="text-[8px] sm:text-[9px] tracking-[0.32em] uppercase text-white/50">
            Stream · Discover · Enjoy
          </p>
          <p className="text-[8px] sm:text-[9px] tracking-[0.22em] uppercase text-white/35">
            Powered by <span className="text-emerald-400/90 font-semibold">D4TECH</span>
          </p>
        </div>

        <div className="mt-5 sm:mt-6 relative h-0.5 sm:h-1 w-24 sm:w-32 overflow-hidden rounded-full bg-white/10">
          <div
            className="absolute inset-y-0 left-0 w-1/3 rounded-full bg-gradient-to-r from-primary to-amber-300"
            style={{ animation: "splashBar 1.1s ease-in-out infinite" }}
          />
        </div>
      </div>

      <style>{`
        @keyframes splashIn {
          from { opacity: 0; transform: scale(0.88); }
          to { opacity: 1; transform: scale(1); }
        }
        @keyframes splashBar {
          0% { transform: translateX(-130%); }
          100% { transform: translateX(340%); }
        }
      `}</style>
    </div>
  );
}
