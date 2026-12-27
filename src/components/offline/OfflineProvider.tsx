import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

/** Routes + assets to warm while online so offline browsing works better. */
const WARM_URLS = [
  "/",
  "/downloads",
  "/movies",
  "/search",
  "/settings",
  "/latest",
  "/trending",
  "/anime",
  "/tv-series",
  "/genres",
  "/manifest.webmanifest",
  "/logo.png",
  "/app-icon.png",
];

export function OfflineProvider({ children }: { children: React.ReactNode }) {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);

    let reg: ServiceWorkerRegistration | undefined;
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js")
        .then((r) => {
          reg = r;
          // Background warm-cache while online (Facebook-style shell)
          if (navigator.onLine) {
            r.active?.postMessage({ type: "PRECACHE_URLS", urls: WARM_URLS });
            // Also soft-fetch so SW can cache responses
            WARM_URLS.forEach((u) => {
              fetch(u, { credentials: "same-origin" }).catch(() => undefined);
            });
          }
        })
        .catch((err) => console.warn("[sw] register failed", err));
    }

    const onOnline = () => {
      reg?.active?.postMessage({ type: "PRECACHE_URLS", urls: WARM_URLS });
    };
    window.addEventListener("online", onOnline);

    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
      window.removeEventListener("online", onOnline);
    };
  }, []);

  return (
    <>
      {children}
      {offline && (
        <div className="fixed top-0 inset-x-0 z-[100] flex justify-center pointer-events-none pt-[env(safe-area-inset-top)]">
          <div className="pointer-events-auto m-2 flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-950/90 px-3 py-1.5 text-[11px] font-medium text-amber-100 shadow-lg backdrop-blur-md">
            <WifiOff className="size-3.5 shrink-0" />
            Offline · Shell cached · Play Downloads (including partial files)
          </div>
        </div>
      )}
    </>
  );
}

export function isBrowserOffline() {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}
