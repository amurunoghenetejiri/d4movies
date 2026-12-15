import { ArrowLeft } from "lucide-react";
import { useRouter } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

/** Go to previous history entry; only fall back to `fallback` if no history. */
export function BackButton({
  fallback = "/",
  className,
  label = "Back",
}: {
  fallback?: string;
  className?: string;
  label?: string;
}) {
  const router = useRouter();
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className={className ?? "rounded-full gap-1.5"}
      onClick={() => {
        try {
          if (typeof window !== "undefined" && window.history.length > 1) {
            window.history.back();
            return;
          }
        } catch {
          /* fall through */
        }
        void router.navigate({ to: fallback as never });
      }}
    >
      <ArrowLeft className="size-4" />
      {label}
    </Button>
  );
}
