import { useEffect, useState } from "react";
import { Logo } from "./Logo";

/**
 * Splash: large responsive logo centered; title + tagline smaller underneath.
 */
export function SplashScreen({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const outT = window.setTimeout(() => setLeaving(true), 2600);
    const doneT = window.setTimeout(onDone, 3100);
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
          "radial-gradient(ellipse at 50% 40%, #0a1f14 0%, #050707 55%, #000 100%)",
      }}
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute left-1/2 top-[38%] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-55"
          style={{
            width: "min(92vw, 520px)",
            height: "min(92vw, 520px)",
            background: "radial-gradient(circle, rgba(0,200,83,0.32) 0%, transparent 68%)",
            filter: "blur(48px)",
          }}
        />
      </div>

      <div
        className="relative z-10 flex w-full max-w-lg flex-col items-center px-5 text-center"
        style={{ animation: "splashIn .55s ease-out both" }}
      >
        {/* Large centered brand mark — scales with viewport */}
        <div
          className="flex items-center justify-center"
          style={{
            width: "min(58vw, 220px)",
            height: "min(58vw, 220px)",
          }}
        >
          <Logo
            size={220}
            glow
            className="!w-full !h-full [&_img]:!w-full [&_img]:!h-full [&_img]:!max-w-full"
          />
        </div>

        {/* Smaller text block under the icon */}
        <div className="mt-4 sm:mt-5 space-y-1.5">
          <div className="text-xl sm:text-2xl md:text-3xl font-bold tracking-tight leading-none">
            <span className="text-gradient-emerald">D4</span>
            <span className="text-gradient-gold">MOVIES</span>
          </div>
          <p className="text-[9px] sm:text-[10px] tracking-[0.35em] uppercase text-foreground/55">
            Stream · Discover · Enjoy
          </p>
          <p className="text-[9px] sm:text-[10px] tracking-[0.28em] uppercase text-foreground/40">
            Powered by <span className="text-gradient-emerald font-semibold">D4TECH</span>
          </p>
        </div>

        <div className="mt-6 sm:mt-8 relative h-1 w-28 sm:w-36 overflow-hidden rounded-full bg-white/10">
          <div
            className="absolute inset-y-0 left-0 w-1/3 rounded-full bg-gradient-to-r from-primary to-gold"
            style={{ animation: "splashBar 1.15s ease-in-out infinite" }}
          />
        </div>
      </div>

      <style>{`
        @keyframes splashIn {
          from { opacity: 0; transform: scale(0.9); }
          to { opacity: 1; transform: scale(1); }
        }
        @keyframes splashBar {
          0% { transform: translateX(-120%); }
          100% { transform: translateX(320%); }
        }
      `}</style>
    </div>
  );
}
