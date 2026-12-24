import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import {
  Bell, User, Shield, FileText, LifeBuoy, Mail, ChevronRight,
  PlayCircle, Subtitles, MonitorPlay, LogOut, Save, Loader2, Camera,
} from "lucide-react";

export const Route = createFileRoute("/settings")({
  head: () => ({ meta: [{ title: "Settings — D4MOVIES" }] }),
  component: SettingsPage,
});

async function uploadAvatar(userId: string, file: File): Promise<string> {
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/jpeg/, "jpg");
  const path = `${userId}/avatar-${Date.now()}.${ext}`;
  const buckets = ["avatars", "profiles", "media"];
  let lastErr: any = null;
  for (const bucket of buckets) {
    const { error } = await supabase.storage.from(bucket).upload(path, file, {
      upsert: true,
      contentType: file.type || "image/jpeg",
      cacheControl: "3600",
    });
    if (!error) {
      const { data } = supabase.storage.from(bucket).getPublicUrl(path);
      if (data?.publicUrl) return data.publicUrl;
    }
    lastErr = error;
  }
  // Fallback: data URL (small images only)
  if (file.size > 1_200_000) throw lastErr || new Error("Image too large; try under 1MB");
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read image"));
    reader.readAsDataURL(file);
  });
  return dataUrl;
}

function SettingsPage() {
  const { user, profile, loading, refreshProfile, signOut } = useAuth();
  const nav = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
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
      setPreview(profile.avatar_url);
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
    try { localStorage.setItem("d4_prefs", JSON.stringify(next)); } catch { /* ignore */ }
    toast.success("Preference saved");
  };

  const onPickPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !user) {
      if (!user) { toast.error("Sign in to change photo"); nav({ to: "/login" }); }
      return;
    }
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image file");
      return;
    }
    setUploading(true);
    try {
      const url = await uploadAvatar(user.id, file);
      const { error } = await supabase.from("profiles").update({ avatar_url: url } as any).eq("id", user.id);
      if (error) throw error;
      setPreview(url);
      await refreshProfile();
      toast.success("Profile photo updated");
    } catch (err: any) {
      toast.error(err?.message || "Could not upload photo");
    } finally {
      setUploading(false);
    }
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

  const avatarSrc = preview || profile?.avatar_url;

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl px-4 md:px-6 pt-6 pb-24">
        <div className="mb-6">
          <p className="text-[11px] uppercase tracking-widest text-primary font-semibold">Account</p>
          <h1 className="text-2xl md:text-3xl font-bold mt-1">
            <span className="text-gradient-emerald">Settings</span>
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Profile, photo, playback, and privacy.</p>
        </div>

        <section className="glass rounded-2xl p-5 mb-4 border border-white/5">
          <div className="flex flex-col items-center gap-3 mb-5">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={!user || uploading}
              className="relative size-24 overflow-hidden rounded-full ring-4 ring-primary/30 bg-primary/15 grid place-items-center group"
              aria-label="Change profile photo"
            >
              {avatarSrc ? (
                <img src={avatarSrc} alt="" className="h-full w-full object-cover object-center" />
              ) : (
                <User className="size-10 text-primary" />
              )}
              <span className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity grid place-items-center">
                {uploading ? <Loader2 className="size-6 animate-spin text-white" /> : <Camera className="size-6 text-white" />}
              </span>
            </button>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onPickPhoto} />
            <div className="text-center">
              <p className="font-semibold">{profile?.full_name || user?.email || "Guest"}</p>
              <p className="text-xs text-muted-foreground">{user?.email || "Not signed in"}</p>
              {user && (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  className="mt-2 text-xs text-primary font-medium"
                >
                  {uploading ? "Uploading…" : "Change profile photo"}
                </button>
              )}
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
              <Button asChild className="flex-1 rounded-full"><Link to="/login">Sign in</Link></Button>
              <Button asChild variant="outline" className="flex-1 rounded-full"><Link to="/register">Create account</Link></Button>
            </div>
          )}
        </section>

        <section className="glass rounded-2xl p-5 mb-4 border border-white/5 space-y-4">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <MonitorPlay className="size-4 text-primary" /> Playback
          </h2>
          <PrefRow icon={<PlayCircle className="size-4" />} label="Auto-play next" checked={prefs.autoPlay} onChange={(v) => savePrefs({ ...prefs, autoPlay: v })} />
          <PrefRow icon={<Subtitles className="size-4" />} label="Subtitles by default" checked={prefs.subtitles} onChange={(v) => savePrefs({ ...prefs, subtitles: v })} />
          <PrefRow icon={<MonitorPlay className="size-4" />} label="Prefer HD when available" checked={prefs.hd} onChange={(v) => savePrefs({ ...prefs, hd: v })} />
          <PrefRow icon={<Bell className="size-4" />} label="Notifications" checked={prefs.notifications} onChange={(v) => savePrefs({ ...prefs, notifications: v })} />
        </section>

        <section className="glass rounded-2xl overflow-hidden mb-4 border border-white/5 divide-y divide-white/5">
          {[
            { to: "/privacy", label: "Privacy policy", icon: Shield },
            { to: "/dmca", label: "DMCA / Copyright", icon: FileText },
            { to: "/faq", label: "Help & FAQ", icon: LifeBuoy },
            { to: "/contact", label: "Contact support", icon: Mail },
          ].map((item) => (
            <Link key={item.to} to={item.to as any} className="flex items-center gap-3 px-5 py-3.5 hover:bg-white/5 transition-colors">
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
  icon, label, checked, onChange,
}: { icon: React.ReactNode; label: string; checked: boolean; onChange: (v: boolean) => void }) {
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
