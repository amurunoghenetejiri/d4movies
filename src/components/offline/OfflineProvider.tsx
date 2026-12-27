import { useEffect } from "react";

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

/** Registers SW + background cache. No offline banner. */
export function OfflineProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    if (typeof window === "undefined") return;

    let reg: ServiceWorkerRegistration | undefined;
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js")
        .then((r) => {
          reg = r;
          if (navigator.onLine) {
            r.active?.postMessage({ type: "PRECACHE_URLS", urls: WARM_URLS });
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
    return () => window.removeEventListener("online", onOnline);
  }, []);

  return <>{children}</>;
}

export function isBrowserOffline() {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}
