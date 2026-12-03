import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { AuthLayout } from "@/components/auth/AuthLayout";

export const Route = createFileRoute("/auth/callback")({
  head: () => ({
    meta: [{ title: "Signing in — D4TECH Movies" }],
  }),
  component: AuthCallback,
});

function AuthCallback() {
  const nav = useNavigate();
  const [message, setMessage] = useState("Completing sign-in…");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // PKCE / hash tokens are handled by detectSessionInUrl
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!data.session) {
          // Exchange code if present in query
          const params = new URLSearchParams(window.location.search);
          const code = params.get("code");
          if (code) {
            const { error: exchErr } = await supabase.auth.exchangeCodeForSession(code);
            if (exchErr) throw exchErr;
          }
        }
        const again = await supabase.auth.getSession();
        if (!again.data.session) {
          setMessage("No session found. Try signing in again.");
          setTimeout(() => nav({ to: "/login" }), 2000);
          return;
        }
        if (!cancelled) {
          setMessage("Welcome back! Redirecting…");
          nav({ to: "/" });
        }
      } catch (e) {
        if (!cancelled) {
          setMessage(e instanceof Error ? e.message : "Sign-in failed");
          setTimeout(() => nav({ to: "/login" }), 2500);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [nav]);

  return (
    <AuthLayout title="Signing you in" subtitle={message} foot={null}>
      <div className="flex justify-center py-8">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    </AuthLayout>
  );
}
