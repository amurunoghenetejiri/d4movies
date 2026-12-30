import { Loader2, X } from "lucide-react";

type Props = {
  open: boolean;
  title: string;
  statusLine: string;
  progress: number; // 0–100
  sourceUrl?: string;
  onClose?: () => void;
};

/**
 * MovieBox-style bottom sheet: "Resources Detector" / Analysing from {family URL}
 * Only used for Admin family sources — not third-party pirate hosts.
 */
export function FamilyResourcesDetector({
  open,
  title,
  statusLine,
  progress,
  sourceUrl,
  onClose,
}: Props) {
  if (!open) return null;
  const pct = Math.max(5, Math.min(100, progress));

  return (
    <div className="fixed inset-0 z-[100] flex flex-col justify-end">
      <button
        type="button"
        className="absolute inset-0 bg-black/55"
        aria-label="Close"
        onClick={onClose}
      />
      <div className="relative rounded-t-2xl bg-[#1a1a1a] border-t border-white/10 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" />
        <div className="flex items-start justify-between gap-2 mb-2">
          <div>
            <h3 className="text-sm font-semibold text-white">Resources Detector</h3>
            <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1">{title}</p>
          </div>
          {onClose && (
            <button type="button" onClick={onClose} className="rounded-full p-1.5 hover:bg-white/10">
              <X className="size-4" />
            </button>
          )}
        </div>

        <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden mb-4">
          <div
            className="h-full rounded-full transition-all duration-500 ease-out"
            style={{
              width: `${pct}%`,
              background: "linear-gradient(90deg, #00c853, #69f0ae)",
            }}
          />
        </div>

        <div className="flex flex-col items-center justify-center py-6 gap-3">
          <div className="size-12 rounded-full border border-white/15 grid place-items-center">
            <Loader2 className="size-6 text-primary animate-spin" />
          </div>
          <p className="text-sm text-center text-white/90 px-2 leading-relaxed">
            {statusLine || "Analysing…"}
          </p>
          {sourceUrl && (
            <p className="text-[11px] text-muted-foreground text-center break-all px-2 max-w-full">
              {sourceUrl}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
