import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

export function OfflineProvider({ children }: { children: React.ReactNode }) {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);

    // Register service worker for offline shell
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch((err) => {
        console.warn("[sw] register failed", err);
      });
    }

    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  return (
    <>
      {children}
      {offline && (
        <div className="fixed top-0 inset-x-0 z-[100] flex justify-center pointer-events-none pt-[env(safe-area-inset-top)]">
          <div className="pointer-events-auto m-2 flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-950/90 px-3 py-1.5 text-[11px] font-medium text-amber-100 shadow-lg backdrop-blur-md">
            <WifiOff className="size-3.5 shrink-0" />
            Offline mode · Downloads & saved movies still work
          </div>
        </div>
      )}
    </>
  );
}

export function isBrowserOffline() {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}
