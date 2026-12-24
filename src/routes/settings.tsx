import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import {
  Bell, User, Shield, FileText, LifeBuoy, Mail, ChevronRight,
  PlayCircle, Subtitles, MonitorPlay, LogOut, Save, Loader2,
} from "lucide-react";

export const Route = createFileRoute("/settings")({
  head: () => ({ meta: [{ title: "Settings — D4MOVIES" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const { user, profile, loading, refreshProfile, signOut } = useAuth();
  const nav = useNavigate();
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [saving, setSaving] = useState(false);
  const [prefs, setPrefs] = useState({
    autoPlay: true,
    notifications: true,
    subtitles: true,
    hd: true,
  });

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name ?? "");
      setUsername(profile.username ?? "");
    }
  }, [profile]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("d4_prefs");
      if (raw) setPrefs((p) => ({ ...p, ...JSON.parse(raw) }));
    } catch { /* ignore */ }
  }, []);

  const savePrefs = (next: typeof prefs) => {
    setPrefs(next);
    try {
      localStorage.setItem("d4_prefs", JSON.stringify(next));
    } catch { /* ignore */ }
    toast.success("Preference saved");
  };

  const saveProfile = async () => {
    if (!user) {
      toast.error("Sign in to update profile");
      nav({ to: "/login" });
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: fullName.trim() || null,
          username: username.trim() || null,
        } as any)
        .eq("id", user.id);
      if (error) throw error;
      await refreshProfile();
      toast.success("Profile updated");
    } catch (e: any) {
      toast.error(e?.message || "Could not save profile");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <AppShell>
        <div className="pt-32 text-center text-muted-foreground text-sm">Loading settings…</div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl px-4 md:px-6 pt-6 pb-20">
        <div className="mb-6">
          <p className="text-[11px] uppercase tracking-widest text-primary font-semibold">Account</p>
          <h1 className="text-2xl md:text-3xl font-bold mt-1">
            <span className="text-gradient-emerald">Settings</span>
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Profile, playback, and privacy.</p>
        </div>

        {/* Profile card */}
        <section className="glass rounded-2xl p-5 mb-4 border border-white/5">
          <div className="flex items-center gap-3 mb-4">
            <div className="size-12 rounded-full bg-primary/20 grid place-items-center text-primary">
              <User className="size-6" />
            </div>
            <div className="min-w-0">
              <p className="font-semibold truncate">{profile?.full_name || user?.email || "Guest"}</p>
              <p className="text-xs text-muted-foreground truncate">{user?.email || "Not signed in"}</p>
            </div>
          </div>

          {user ? (
            <div className="space-y-3">
              <div>
                <Label htmlFor="fn" className="text-xs">Full name</Label>
                <Input id="fn" value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-1 rounded-xl" />
              </div>
              <div>
                <Label htmlFor="un" className="text-xs">Username</Label>
                <Input id="un" value={username} onChange={(e) => setUsername(e.target.value)} className="mt-1 rounded-xl" />
              </div>
              <Button onClick={saveProfile} disabled={saving} className="w-full rounded-full glow-emerald">
                {saving ? <Loader2 className="size-4 animate-spin mr-2" /> : <Save className="size-4 mr-2" />}
                Save profile
              </Button>
            </div>
          ) : (
            <div className="flex gap-2">
              <Button asChild className="flex-1 rounded-full">
                <Link to="/login">Sign in</Link>
              </Button>
              <Button asChild variant="outline" className="flex-1 rounded-full">
                <Link to="/register">Create account</Link>
              </Button>
            </div>
          )}
        </section>

        {/* Playback */}
        <section className="glass rounded-2xl p-5 mb-4 border border-white/5 space-y-4">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <MonitorPlay className="size-4 text-primary" /> Playback
          </h2>
          <PrefRow
            icon={<PlayCircle className="size-4" />}
            label="Auto-play next"
            checked={prefs.autoPlay}
            onChange={(v) => savePrefs({ ...prefs, autoPlay: v })}
          />
          <PrefRow
            icon={<Subtitles className="size-4" />}
            label="Subtitles by default"
            checked={prefs.subtitles}
            onChange={(v) => savePrefs({ ...prefs, subtitles: v })}
          />
          <PrefRow
            icon={<MonitorPlay className="size-4" />}
            label="Prefer HD when available"
            checked={prefs.hd}
            onChange={(v) => savePrefs({ ...prefs, hd: v })}
          />
          <PrefRow
            icon={<Bell className="size-4" />}
            label="Notifications"
            checked={prefs.notifications}
            onChange={(v) => savePrefs({ ...prefs, notifications: v })}
          />
        </section>

        {/* Links */}
        <section className="glass rounded-2xl overflow-hidden mb-4 border border-white/5 divide-y divide-white/5">
          {[
            { to: "/privacy", label: "Privacy policy", icon: Shield },
            { to: "/dmca", label: "DMCA / Copyright", icon: FileText },
            { to: "/faq", label: "Help & FAQ", icon: LifeBuoy },
            { to: "/contact", label: "Contact support", icon: Mail },
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to as any}
              className="flex items-center gap-3 px-5 py-3.5 hover:bg-white/5 transition-colors"
            >
              <item.icon className="size-4 text-muted-foreground" />
              <span className="flex-1 text-sm">{item.label}</span>
              <ChevronRight className="size-4 text-muted-foreground" />
            </Link>
          ))}
        </section>

        {user && (
          <Button
            variant="outline"
            className="w-full rounded-full border-destructive/40 text-destructive hover:bg-destructive/10"
            onClick={async () => {
              await signOut();
              toast.success("Signed out");
              nav({ to: "/" });
            }}
          >
            <LogOut className="size-4 mr-2" /> Sign out
          </Button>
        )}
      </div>
    </AppShell>
  );
}

function PrefRow({
  icon,
  label,
  checked,
  onChange,
}: {
  icon: React.ReactNode;
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 text-sm">
        <span className="text-muted-foreground">{icon}</span>
        {label}
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}
