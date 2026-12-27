import { WifiOff, RefreshCw, Download, Home } from "lucide-react";
import { Link } from "@tanstack/react-router";

type Props = {
  title?: string;
  subtitle?: string;
  onRetry?: () => void;
  showDownloads?: boolean;
};

/** Full-page offline / no-connection state — no top banner. */
export function OfflineEmptyState({
  title = "No internet connection",
  subtitle = "Check your Wi‑Fi or mobile data. You can still open Downloads and play movies you’ve already saved on this device.",
  onRetry,
  showDownloads = true,
}: Props) {
  return (
    <div className="flex min-h-[70vh] w-full flex-col items-center justify-center px-6 py-16 text-center">
      <div className="relative mb-6">
        <div
          className="absolute inset-0 rounded-full opacity-40 blur-2xl"
          style={{ background: "radial-gradient(circle, rgba(0,230,118,0.25), transparent 70%)" }}
        />
        <div className="relative grid size-24 place-items-center rounded-full border border-white/10 bg-white/5">
          <WifiOff className="size-11 text-white/70" strokeWidth={1.5} />
          {/* broken signal arcs */}
          <span className="pointer-events-none absolute -right-1 top-3 size-3 rounded-full bg-red-500/90 ring-2 ring-black" />
        </div>
      </div>

      <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">{title}</h1>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">{subtitle}</p>

      <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground glow-emerald"
          >
            <RefreshCw className="size-4" /> Try again
          </button>
        )}
        {showDownloads && (
          <Link
            to="/downloads"
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-medium text-white hover:bg-white/10"
          >
            <Download className="size-4" /> Downloads
          </Link>
        )}
        <Link
          to="/"
          className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-medium text-white hover:bg-white/10"
        >
          <Home className="size-4" /> Home
        </Link>
      </div>
    </div>
  );
}
