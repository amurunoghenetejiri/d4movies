import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

import appCss from "../styles.css?url";
import logoAsset from "@/assets/d4tech-logo.png.asset.json";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { Toaster } from "@/components/ui/sonner";
import { SplashScreen } from "@/components/brand/SplashScreen";
import { AuthProvider } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { FloatingUploadDock } from "@/components/upload/FloatingUploadDock";
import { InstallPrompt } from "@/components/pwa/InstallPrompt";
import { OfflineProvider } from "@/components/offline/OfflineProvider";
import { OfflineEmptyState } from "@/components/offline/OfflineEmptyState";
import { UploadManagerProvider } from "@/lib/upload-manager";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-gradient-emerald">404</h1>
        <h2 className="mt-4 text-xl font-semibold">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90 glow-emerald"
          >
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  const offline =
    (typeof navigator !== "undefined" && navigator.onLine === false) ||
    /failed to fetch|networkerror|load failed|offline|err_internet|err_name_not_resolved/i.test(
      String(error?.message || ""),
    );

  useEffect(() => {
    if (!offline) reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error, offline]);

  if (offline) {
    return (
      <div className="min-h-screen bg-background">
        <OfflineEmptyState
          onRetry={() => {
            router.invalidate();
            reset();
            if (typeof window !== "undefined") window.location.reload();
          }}
        />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight">Something went wrong</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          You can try again or go back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => { router.invalidate(); reset(); }}
            className="inline-flex items-center rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground"
          >
            Try again
          </button>
          <a href="/" className="inline-flex items-center rounded-full border border-border px-5 py-2.5 text-sm font-medium">
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "D4MOVIES — Stream. Discover. Enjoy." },
      {
        name: "description",
        content:
          "D4TECH Movies is a premium streaming platform to watch and download movies, TV series, anime, Nollywood, Bollywood, Hollywood, Korean and Chinese dramas in HD & 4K.",
      },
      { name: "author", content: "D4MOVIES" },
      { name: "theme-color", content: "#090909" },
      { property: "og:title", content: "D4MOVIES — Stream. Discover. Enjoy." },
      { property: "og:description", content: "Premium streaming for movies, series, anime and dramas from around the world." },
      { property: "og:site_name", content: "D4MOVIES" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:site", content: "@D4TECHMovies" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/png", href: logoAsset.url },
      { rel: "apple-touch-icon", href: logoAsset.url },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Sora:wght@500;600;700;800&family=Inter:wght@400;500;600;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  const [splash, setSplash] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      return sessionStorage.getItem("d4tech-splash-seen") !== "1";
    } catch {
      return true;
    }
  });

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      // Do not router.invalidate() on SIGNED_IN — it remounts the tree and can drop the fresh session in the UI.
      if (event === "SIGNED_OUT") {
        router.invalidate();
        return;
      }
      if (event === "SIGNED_IN" || event === "USER_UPDATED" || event === "TOKEN_REFRESHED") {
        queryClient.invalidateQueries();
      }
    });
    return () => sub.subscription.unsubscribe();
  }, [router, queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <OfflineProvider>
            <AuthProvider>
        <UploadManagerProvider>
          {splash && (
            <SplashScreen
              onDone={() => {
                try {
                  sessionStorage.setItem("d4tech-splash-seen", "1");
                } catch {
                  /* ignore */
                }
                setSplash(false);
              }}
            />
          )}
          <Outlet />
          <FloatingUploadDock />
          <InstallPrompt />
          <Toaster
            position="top-right"
            theme="dark"
            richColors
            closeButton
            expand
            duration={4000}
            toastOptions={{
              classNames: {
                toast:
                  "!bg-white/[0.06] !backdrop-blur-xl !border !border-white/10 !text-foreground !rounded-2xl !shadow-2xl",
                title: "!font-semibold",
                description: "!text-muted-foreground",
                actionButton: "!bg-primary !text-primary-foreground !rounded-full",
                cancelButton: "!bg-white/10 !text-foreground !rounded-full",
                closeButton: "!bg-white/10 !border-white/10 !text-foreground",
                success: "!border-primary/40",
                error: "!border-destructive/50",
                warning: "!border-gold/50",
                info: "!border-white/20",
              },
            }}
          />
        </UploadManagerProvider>
      </AuthProvider>
            </OfflineProvider>
    </QueryClientProvider>
  );
}
