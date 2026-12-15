type Props = {
  size?: number;
  withText?: boolean;
  className?: string;
  glow?: boolean;
};

/** Brand mark — keep file small; prefer compressed PNG in /public. */
export function Logo({ size = 40, withText = false, className = "", glow = false }: Props) {
  const px = Math.min(Math.max(size, 24), 120);
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <img
        src="/logo.png"
        alt="D4 Movies"
        width={px}
        height={px}
        decoding="async"
        fetchPriority="high"
        className={`rounded-lg object-contain shrink-0 ${glow ? "animate-float-glow" : ""}`}
        style={{ width: px, height: px, maxWidth: "100%" }}
        onError={(e) => {
          const el = e.currentTarget;
          if (el.src.indexOf("splash-d4movies") === -1) {
            el.src = "/splash-d4movies.png";
          }
        }}
      />
      {withText && (
        <span className="font-display text-base sm:text-lg font-bold tracking-tight whitespace-nowrap">
          <span className="text-gradient-emerald">D4</span>
          <span className="text-foreground/90">MOVIES</span>
        </span>
      )}
    </div>
  );
}
