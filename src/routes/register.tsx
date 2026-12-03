import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/register")({
  head: () => ({
    meta: [
      { title: "Create Account — D4TECH Movies" },
      { name: "description", content: "Create a D4TECH Movies account with your email and password or Google account." },
      { property: "og:title", content: "Create Account — D4TECH Movies" },
      { property: "og:description", content: "Join D4TECH Movies with a new account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Register,
});

function Register() {
  const nav = useNavigate();
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmationSent, setConfirmationSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) { toast.error("Password must be at least 8 characters"); return; }
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: window.location.origin,
          data: { full_name: name },
        },
      });
      if (error) { toast.error(error.message); return; }
      if (!data.session) {
        setConfirmationSent(true);
        return;
      }
      toast.success("Account created!");
      nav({ to: "/" });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to create your account right now.");
    } finally {
      setLoading(false);
    }
  };

  const google = async () => {
    setLoading(true);
    try {
      const redirectTo = `${window.location.origin}/auth/callback`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          // Stay on this app after Google; Supabase handles the provider callback
          skipBrowserRedirect: false,
        },
      });
      if (error) toast.error(error.message ?? "Google sign-up failed");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Google sign-up failed.");
      setLoading(false);
    }
  };

  if (confirmationSent) {
    return (
      <AuthLayout
        title="Check your email"
        subtitle={`A confirmation link was sent to ${email}. Open it to finish creating your account.`}
        foot={<>Already confirmed? <Link to="/login" className="text-primary">Sign in</Link></>}
      >
        <div role="status" className="rounded-md border border-primary/30 bg-primary/10 p-4 text-sm text-foreground">
          Your profile will be ready as soon as your email is confirmed.
        </div>
        <Button type="button" variant="ghost" className="mt-3 w-full rounded-md" onClick={() => setConfirmationSent(false)}>
          Use a different email
        </Button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Join D4TECH"
      subtitle="Create your D4TECH Movies account."
      foot={<>Already have an account? <Link to="/login" className="text-primary">Sign in</Link></>}
    >
      <form className="space-y-4" onSubmit={submit}>
        <div><Label htmlFor="name">Name</Label><Input id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required className="mt-1" placeholder="Your name" /></div>
        <div><Label htmlFor="email">Email</Label><Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required className="mt-1" placeholder="you@example.com" /></div>
        <div><Label htmlFor="pw">Password</Label><Input id="pw" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required className="mt-1" placeholder="At least 8 characters" /></div>
        <Button type="submit" className="w-full rounded-md glow-emerald" disabled={loading}>{loading ? "Creating..." : "Create account"}</Button>
        <div className="flex items-center gap-3 py-1 text-xs text-muted-foreground">
          <span aria-hidden="true" className="h-px flex-1 bg-border" />
          <span>or</span>
          <span aria-hidden="true" className="h-px flex-1 bg-border" />
        </div>
        <Button type="button" variant="google" className="h-11 w-full gap-[10px] rounded-md px-3 text-sm font-medium shadow-none [&_svg]:size-[18px]" onClick={google} disabled={loading}>
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
            <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
          </svg>
          Sign up with Google
        </Button>
        <Button asChild variant="ghost" className="w-full rounded-md"><Link to="/">Continue as guest</Link></Button>
      </form>
    </AuthLayout>
  );
}
