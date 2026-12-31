import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import {
  Database,
  Download,
  Eye,
  EyeOff,
  Film,
  Flag,
  Globe,
  HardDrive,
  Link2,
  Loader2,
  Pencil,
  Pin,
  Play,
  Plus,
  Search,
  Shield,
  ShieldOff,
  Star,
  Trash2,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  listAdminSources,
  addAdminSource,
  removeAdminSource,
  toggleAdminSource,
  searchAdminSourcesFirst,
  type AdminSource,
  type SourceHit,
} from "@/lib/admin-sources";
import { toast } from "sonner";
import { ExternalIframeSourcesAdmin } from "@/components/admin/ExternalIframeSourcesAdmin";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Admin Dashboard — D4MOVIES" },
      { name: "description", content: "Manage users, movies, and reports on D4MOVIES." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: AdminPage,
});

type Tab = "overview" | "movies" | "sources" | "users" | "reports";

function AdminPage() {
  const { isAdmin, loading, user } = useAuth();
  const nav = useNavigate();
  const [tab, setTab] = useState<Tab>("overview");

  useEffect(() => {
    if (loading) return;
    if (!user) { toast.error("Sign in required"); nav({ to: "/login" }); return; }
    if (!isAdmin) { toast.error("Admin access only"); nav({ to: "/" }); }
  }, [isAdmin, loading, user, nav]);

  if (loading || !isAdmin) {
    return <AppShell><div className="pt-40 text-center text-muted-foreground">Checking access…</div></AppShell>;
  }

  const tabs: { id: Tab; label: string; icon: any }[] = [
    { id: "overview", label: "Overview", icon: TrendingUp },
    { id: "movies", label: "Movies", icon: Film },
    { id: "sources", label: "Sources", icon: Globe },
    { id: "users", label: "Users", icon: Users },
    { id: "reports", label: "Reports", icon: Flag },
  ];

  return (
    <AppShell>
      <PageHeader
        kicker="D4TECH Admin"
        title="Admin Dashboard"
        subtitle="Manage content, users, and reports."
      />

      <div className="mx-auto max-w-7xl px-4 md:px-6 pb-16">
        {/* Tabs */}
        <div className="glass rounded-2xl p-1.5 flex flex-wrap gap-1 mb-6">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex-1 min-w-[110px] flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-medium transition ${
                  active ? "bg-primary text-primary-foreground glow-emerald" : "hover:bg-white/5 text-foreground/80"
                }`}
              >
                <Icon className="size-4" /> {t.label}
              </button>
            );
          })}
        </div>

        {tab === "overview" && <Overview />}
        {tab === "movies" && <MoviesAdmin />}
        {tab === "sources" && <SourcesAdmin />}
        {tab === "users" && <UsersAdmin />}
        {tab === "reports" && <ReportsAdmin />}
      </div>
    </AppShell>
  );
}

// ---------- Overview ----------
function Overview() {
  const stats = useQuery({
    queryKey: ["admin-stats"],
    queryFn: async () => {
      const [users, movies, hidden, watchHistory, downloads, media, reports, comments] = await Promise.all([
        supabase.from("profiles").select("id", { count: "exact", head: true }),
        supabase.from("movies").select("id", { count: "exact", head: true }),
        supabase.from("movies").select("id", { count: "exact", head: true }).eq("is_hidden", true),
        supabase.from("watch_history").select("id", { count: "exact", head: true }),
        supabase.from("downloads").select("id", { count: "exact", head: true }),
        supabase.from("media_files").select("file_size"),
        supabase.from("reports").select("id", { count: "exact", head: true }).eq("status", "open"),
        supabase.from("comments").select("id", { count: "exact", head: true }),
      ]);
      const storageBytes = (media.data ?? []).reduce((sum: number, r: any) => sum + (Number(r.file_size) || 0), 0);
      return {
        users: users.count ?? 0,
        movies: movies.count ?? 0,
        hidden: hidden.count ?? 0,
        views: watchHistory.count ?? 0,
        downloads: downloads.count ?? 0,
        storageBytes,
        openReports: reports.count ?? 0,
        comments: comments.count ?? 0,
      };
    },
  });

  const s = stats.data;
  const gb = s ? (s.storageBytes / 1024 / 1024 / 1024).toFixed(2) : "0.00";

  const cards = [
    { label: "Total Users", value: s?.users ?? "—", icon: Users, color: "from-emerald-500/30 to-emerald-500/5" },
    { label: "Total Movies", value: s?.movies ?? "—", icon: Film, color: "from-yellow-500/30 to-yellow-500/5" },
    { label: "Watch Sessions", value: s?.views ?? "—", icon: Eye, color: "from-blue-500/30 to-blue-500/5" },
    { label: "Downloads", value: s?.downloads ?? "—", icon: Database, color: "from-purple-500/30 to-purple-500/5" },
    { label: "Storage Used", value: `${gb} GB`, icon: HardDrive, color: "from-pink-500/30 to-pink-500/5" },
    { label: "Open Reports", value: s?.openReports ?? "—", icon: Flag, color: "from-red-500/30 to-red-500/5" },
    { label: "Hidden Titles", value: s?.hidden ?? "—", icon: EyeOff, color: "from-slate-500/30 to-slate-500/5" },
    { label: "Comments", value: s?.comments ?? "—", icon: Shield, color: "from-teal-500/30 to-teal-500/5" },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
      {cards.map((c) => {
        const Icon = c.icon;
        return (
          <div key={c.label} className={`glass rounded-2xl p-4 md:p-5 relative overflow-hidden bg-gradient-to-br ${c.color}`}>
            <div className="flex items-center justify-between">
              <span className="text-[10px] md:text-xs uppercase tracking-widest text-muted-foreground">{c.label}</span>
              <Icon className="size-4 text-foreground/60" />
            </div>
            <div className="mt-2 text-2xl md:text-3xl font-bold text-gradient-emerald">
              {stats.isLoading ? "…" : c.value}
            </div>
          </div>
        );
      })}
    </div>
  );
}


function IconAction({ title, onClick, children }: { title: string; onClick?: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className="size-8 grid place-items-center rounded-full hover:bg-white/10 text-muted-foreground hover:text-foreground"
    >
      {children}
    </button>
  );
}

// ---------- Movies ----------
function MoviesAdmin() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<any | null>(null);
  const [saving, setSaving] = useState(false);
  const movies = useQuery({
    queryKey: ["admin-movies"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("movies")
        .select("id, title, slug, category, release_year, quality, is_hidden, is_pinned, featured, created_by, poster, rating, movie_url, description")
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      return data ?? [];
    },
  });

  const toggle = useMutation({
    mutationFn: async ({ id, field, value }: { id: string; field: string; value: boolean }) => {
      const { error } = await supabase.from("movies").update({ [field]: value } as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_, v) => {
      qc.invalidateQueries({ queryKey: ["admin-movies"] });
      toast.success(`${v.field.replace("is_", "").replace("_", " ")} updated`);
    },
    onError: (e: any) => toast.error(e?.message ?? "Update failed"),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { data: media } = await supabase.from("media_files").select("bucket, path").eq("movie_id", id);
      const groups = new Map<string, string[]>();
      for (const m of media ?? []) {
        if (!m.bucket || !m.path) continue;
        const arr = groups.get(m.bucket) ?? [];
        arr.push(m.path);
        groups.set(m.bucket, arr);
      }
      for (const [bucket, paths] of groups) {
        await supabase.storage.from(bucket).remove(paths);
      }
      await supabase.from("media_files").delete().eq("movie_id", id);
      const { error } = await supabase.from("movies").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-movies"] });
      toast.success("Movie deleted");
    },
    onError: (e: any) => toast.error(e?.message ?? "Delete failed"),
  });

  const saveEdit = async () => {
    if (!edit?.id) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from("movies")
        .update({
          title: edit.title,
          movie_url: edit.movie_url || null,
          poster: edit.poster || null,
          category: edit.category,
          quality: edit.quality,
          description: edit.description || null,
        } as any)
        .eq("id", edit.id);
      if (error) throw error;
      // Best-effort: update primary source row if table exists
      try {
        await supabase.from("movie_sources").upsert(
          {
            movie_id: edit.id,
            url: edit.movie_url,
            label: edit.quality || "Default",
            is_primary: true,
          } as any,
          { onConflict: "movie_id,label" },
        );
      } catch { /* optional table */ }
      qc.invalidateQueries({ queryKey: ["admin-movies"] });
      qc.invalidateQueries({ queryKey: ["movies"] });
      toast.success("Movie updated");
      setEdit(null);
    } catch (e: any) {
      toast.error(e?.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const list = useMemo(() => {
    const rows = movies.data ?? [];
    if (!q.trim()) return rows;
    const s = q.toLowerCase();
    return rows.filter(
      (r: any) =>
        r.title?.toLowerCase().includes(s) ||
        r.slug?.toLowerCase().includes(s) ||
        r.category?.toLowerCase().includes(s),
    );
  }, [movies.data, q]);

  return (
    <div className="glass rounded-2xl p-3 md:p-5">
      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search movies…" className="pl-9 rounded-full bg-white/5" />
      </div>

      {edit && (
        <div className="mb-5 rounded-2xl border border-primary/30 bg-black/40 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-sm">Edit · {edit.title}</h3>
            <div className="flex gap-2">
              {edit.slug && (
                <Button asChild size="sm" variant="outline" className="rounded-full">
                  <Link to="/movie/$id" params={{ id: edit.slug }}>
                    <Play className="size-3.5 mr-1" /> Preview
                  </Link>
                </Button>
              )}
              <Button size="sm" variant="ghost" className="rounded-full" onClick={() => setEdit(null)}>Cancel</Button>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] text-muted-foreground">Title</label>
              <Input value={edit.title || ""} onChange={(e) => setEdit({ ...edit, title: e.target.value })} className="mt-1 rounded-xl" />
            </div>
            <div>
              <label className="text-[11px] text-muted-foreground">Category</label>
              <Input value={edit.category || ""} onChange={(e) => setEdit({ ...edit, category: e.target.value })} className="mt-1 rounded-xl" />
            </div>
            <div className="sm:col-span-2">
              <label className="text-[11px] text-muted-foreground">Stream / file URL</label>
              <Input value={edit.movie_url || ""} onChange={(e) => setEdit({ ...edit, movie_url: e.target.value })} placeholder="https://…mp4" className="mt-1 rounded-xl font-mono text-xs" />
            </div>
            <div className="sm:col-span-2">
              <label className="text-[11px] text-muted-foreground">Poster URL</label>
              <Input value={edit.poster || ""} onChange={(e) => setEdit({ ...edit, poster: e.target.value })} className="mt-1 rounded-xl font-mono text-xs" />
            </div>
            <div>
              <label className="text-[11px] text-muted-foreground">Quality</label>
              <Input value={edit.quality || ""} onChange={(e) => setEdit({ ...edit, quality: e.target.value })} className="mt-1 rounded-xl" />
            </div>
            <div className="sm:col-span-2">
              <label className="text-[11px] text-muted-foreground">Description</label>
              <textarea
                value={edit.description || ""}
                onChange={(e) => setEdit({ ...edit, description: e.target.value })}
                rows={3}
                className="mt-1 w-full rounded-xl border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
          </div>
          <Button onClick={saveEdit} disabled={saving} className="rounded-full glow-emerald">
            {saving ? "Saving…" : "Save changes"}
          </Button>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wide text-muted-foreground border-b border-white/5">
              <th className="py-2 pr-2">Title</th>
              <th className="py-2 pr-2 hidden sm:table-cell">Category</th>
              <th className="py-2 pr-2">Flags</th>
              <th className="py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {movies.isLoading && (
              <tr><td colSpan={4} className="py-8 text-center text-muted-foreground">Loading…</td></tr>
            )}
            {list.map((m: any) => (
              <tr key={m.id} className="border-b border-white/5 hover:bg-white/[0.03]">
                <td className="py-2.5 pr-2">
                  <button type="button" className="flex items-center gap-2 text-left" onClick={() => setEdit({ ...m })}>
                    {m.poster ? (
                      <img src={m.poster} alt="" className="size-10 rounded-lg object-cover shrink-0" />
                    ) : (
                      <div className="size-10 rounded-lg bg-white/10 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="font-medium line-clamp-1">{m.title}</div>
                      <div className="text-[10px] text-muted-foreground">{m.release_year} · {m.slug}</div>
                    </div>
                  </button>
                </td>
                <td className="py-2 pr-2 hidden sm:table-cell text-muted-foreground text-xs">{m.category}</td>
                <td className="py-2 pr-2">
                  <div className="flex flex-wrap gap-1">
                    {m.is_pinned && <span className="text-[9px] px-1.5 py-0.5 rounded bg-primary/20 text-primary">pin</span>}
                    {m.featured && <span className="text-[9px] px-1.5 py-0.5 rounded bg-gold/20 text-gold">feat</span>}
                    {m.is_hidden && <span className="text-[9px] px-1.5 py-0.5 rounded bg-red-500/20 text-red-300">hidden</span>}
                  </div>
                </td>
                <td className="py-2">
                  <div className="flex justify-end gap-1">
                    {m.slug && (
                      <IconAction title="Preview / play">
                        <Link to="/movie/$id" params={{ id: m.slug }} className="grid place-items-center">
                          <Play className="size-4 text-primary" />
                        </Link>
                      </IconAction>
                    )}
                    <IconAction title="Edit" onClick={() => setEdit({ ...m })}>
                      <Pencil className="size-4" />
                    </IconAction>
                    <IconAction title="Pin" onClick={() => toggle.mutate({ id: m.id, field: "is_pinned", value: !m.is_pinned })}>
                      <Pin className={`size-4 ${m.is_pinned ? "text-primary" : ""}`} />
                    </IconAction>
                    <IconAction title="Hide" onClick={() => toggle.mutate({ id: m.id, field: "is_hidden", value: !m.is_hidden })}>
                      <EyeOff className={`size-4 ${m.is_hidden ? "text-red-400" : ""}`} />
                    </IconAction>
                    <IconAction
                      title="Delete"
                      onClick={() => {
                        if (confirm(`Delete "${m.title}"?`)) del.mutate(m.id);
                      }}
                    >
                      <Trash2 className="size-4 text-red-400" />
                    </IconAction>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="text-xs text-muted-foreground mt-3">Showing {list.length} of {movies.data?.length ?? 0} titles</div>
    </div>
  );
}

// ---------- Users ----------
function UsersAdmin() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const users = useQuery({
    queryKey: ["admin-users"],
    queryFn: async () => {
      const [{ data: profiles }, { data: roles }] = await Promise.all([
        supabase.from("profiles").select("id, full_name, username, email, avatar_url, subscription_status, created_at").order("created_at", { ascending: false }).limit(500),
        supabase.from("user_roles").select("user_id, role"),
      ]);
      const roleMap = new Map<string, string[]>();
      for (const r of roles ?? []) {
        const arr = roleMap.get(r.user_id) ?? [];
        arr.push(r.role);
        roleMap.set(r.user_id, arr);
      }
      return (profiles ?? []).map((p: any) => ({ ...p, roles: roleMap.get(p.id) ?? ["user"] }));
    },
  });

  const setRole = useMutation({
    mutationFn: async ({ userId, role, grant }: { userId: string; role: "admin" | "moderator"; grant: boolean }) => {
      if (grant) {
        const { error } = await supabase.from("user_roles").upsert({ user_id: userId, role }, { onConflict: "user_id,role" });
        if (error) throw error;
      } else {
        const { error } = await supabase.from("user_roles").delete().eq("user_id", userId).eq("role", role);
        if (error) throw error;
      }
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin-users"] }); toast.success("Role updated"); },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const setStatus = useMutation({
    mutationFn: async ({ userId, status }: { userId: string; status: string }) => {
      const { error } = await supabase.from("profiles").update({ subscription_status: status }).eq("id", userId);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin-users"] }); toast.success("Status updated"); },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  const list = useMemo(() => {
    const rows = users.data ?? [];
    if (!q.trim()) return rows;
    const s = q.toLowerCase();
    return rows.filter((u: any) =>
      u.email?.toLowerCase().includes(s) || u.full_name?.toLowerCase().includes(s) || u.username?.toLowerCase().includes(s));
  }, [users.data, q]);

  return (
    <div className="glass rounded-2xl p-3 md:p-5">
      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search users…" className="pl-9 rounded-full bg-white/5" />
      </div>
      <div className="overflow-x-auto -mx-3 md:mx-0">
        <table className="w-full text-sm min-w-[720px]">
          <thead className="text-left text-xs uppercase tracking-widest text-muted-foreground">
            <tr>
              <th className="px-3 py-2">User</th>
              <th className="px-3 py-2 hidden sm:table-cell">Status</th>
              <th className="px-3 py-2">Roles</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.isLoading && <tr><td colSpan={4} className="text-center py-8 text-muted-foreground">Loading…</td></tr>}
            {list.map((u: any) => {
              const isAdminU = u.roles.includes("admin");
              const isMod = u.roles.includes("moderator");
              const suspended = u.subscription_status === "suspended" || u.subscription_status === "banned";
              return (
                <tr key={u.id} className="border-t border-white/5 hover:bg-white/[0.03]">
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-3">
                      <img src={u.avatar_url || ""} alt="" className="size-9 rounded-full bg-white/10 object-cover" />
                      <div className="min-w-0">
                        <div className="font-semibold truncate max-w-[160px] md:max-w-none">{u.full_name || u.username || "User"}</div>
                        <div className="text-xs text-muted-foreground truncate max-w-[160px] md:max-w-none">{u.email}</div>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3 hidden sm:table-cell">
                    <span className={`text-[10px] rounded-full px-2 py-0.5 ${
                      suspended ? "bg-red-500/20 text-red-300" :
                      u.subscription_status === "premium" ? "bg-yellow-500/20 text-yellow-300" :
                      "bg-white/5 text-muted-foreground"
                    }`}>{u.subscription_status}</span>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap gap-1">
                      {isAdminU && <span className="text-[10px] rounded-full bg-primary/20 text-primary px-2 py-0.5">admin</span>}
                      {isMod && <span className="text-[10px] rounded-full bg-blue-500/20 text-blue-300 px-2 py-0.5">mod</span>}
                      {!isAdminU && !isMod && <span className="text-[10px] text-muted-foreground">user</span>}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex justify-end gap-1 flex-wrap">
                      <IconAction title={isMod ? "Remove Moderator" : "Make Moderator"} onClick={() => setRole.mutate({ userId: u.id, role: "moderator", grant: !isMod })}>
                        {isMod ? <ShieldOff className="size-4 text-blue-400" /> : <Shield className="size-4" />}
                      </IconAction>
                      <IconAction title={isAdminU ? "Revoke Admin" : "Grant Admin"} onClick={() => setRole.mutate({ userId: u.id, role: "admin", grant: !isAdminU })}>
                        <Shield className={`size-4 ${isAdminU ? "text-primary" : ""}`} />
                      </IconAction>
                      <IconAction title={suspended ? "Reinstate" : "Suspend"} onClick={() => setStatus.mutate({ userId: u.id, status: suspended ? "free" : "suspended" })}>
                        <EyeOff className={`size-4 ${suspended ? "text-red-400" : ""}`} />
                      </IconAction>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------- Reports ----------
function ReportsAdmin() {
  const qc = useQueryClient();
  const reports = useQuery({
    queryKey: ["admin-reports"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reports")
        .select("id, target_type, target_id, reason, status, created_at, user_id")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data ?? [];
    },
  });

  const setStatus = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const { error } = await supabase.from("reports").update({ status }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin-reports"] }); toast.success("Report updated"); },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  return (
    <div className="glass rounded-2xl p-3 md:p-5">
      {reports.isLoading && <div className="py-8 text-center text-muted-foreground">Loading…</div>}
      {!reports.isLoading && (reports.data?.length ?? 0) === 0 && (
        <div className="py-16 text-center text-muted-foreground">
          <Flag className="mx-auto size-8 mb-3 opacity-50" />
          No reports yet. Everything's clean.
        </div>
      )}
      <div className="space-y-2">
        {(reports.data ?? []).map((r: any) => (
          <div key={r.id} className="flex flex-wrap items-start gap-3 rounded-xl border border-white/5 bg-white/[0.02] p-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="rounded-full bg-white/10 px-2 py-0.5">{r.target_type}</span>
                <span>{new Date(r.created_at).toLocaleString()}</span>
                <span className={`rounded-full px-2 py-0.5 ${
                  r.status === "open" ? "bg-red-500/20 text-red-300" :
                  r.status === "resolved" ? "bg-emerald-500/20 text-emerald-300" :
                  "bg-white/5"
                }`}>{r.status}</span>
              </div>
              <div className="mt-1 text-sm font-medium">{r.reason}</div>
              <div className="text-[11px] text-muted-foreground mt-1 font-mono truncate">Target: {r.target_id}</div>
            </div>
            <div className="flex gap-1">
              <Button size="sm" variant="ghost" className="rounded-full text-xs" onClick={() => setStatus.mutate({ id: r.id, status: "resolved" })}>Resolve</Button>
              <Button size="sm" variant="ghost" className="rounded-full text-xs" onClick={() => setStatus.mutate({ id: r.id, status: "dismissed" })}>Dismiss</Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- Rewards ----------


// ---------- Sources (multi-site search, first wins) ----------
function SourcesAdmin() {
  const [sources, setSources] = useState<AdminSource[]>([]);
  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [searchPath, setSearchPath] = useState("");
  const [q, setQ] = useState("");
  const [searching, setSearching] = useState(false);
  const [hits, setHits] = useState<SourceHit[]>([]);
  const [winner, setWinner] = useState("");
  const [errs, setErrs] = useState<{ source: string; error: string }[]>([]);

  const refresh = () => setSources(listAdminSources());
  useEffect(() => {
    refresh();
  }, []);

  const onAdd = () => {
    if (!baseUrl.trim()) {
      toast.error("Enter a family site URL (e.g. https://myfamily.net)");
      return;
    }
    try {
      addAdminSource({ name: name || baseUrl, baseUrl, searchPath: searchPath || undefined });
      setName("");
      setBaseUrl("");
      setSearchPath("");
      refresh();
      toast.success("Family site added");
      void syncFamilySourcesToCloud().then((r) => {
        if (!r.ok) toast.message(r.message);
      });
    } catch (e: any) {
      toast.error(e?.message || "Could not add source");
    }
  };

  const onSearch = async () => {
    if (!q.trim()) {
      toast.error("Type a video title to search");
      return;
    }
    setSearching(true);
    setHits([]);
    setWinner("");
    setErrs([]);
    try {
      const res = await searchAdminSourcesFirst(q.trim());
      setHits(res.hits);
      setWinner(res.winner?.name || "");
      setErrs(res.errors);
      const withMedia = res.hits.filter((h) => h.mediaUrl).length;
      if (res.hits.length)
        toast.success(
          withMedia
            ? `Found ${res.hits.length} result(s), ${withMedia} with download link`
            : `Found ${res.hits.length} page(s) — open to check video`,
        );
      else toast.error("No videos found on your family sites");
    } catch (e: any) {
      toast.error(e?.message || "Search failed");
    } finally {
      setSearching(false);
    }
  };

  const resolveMediaUrl = async (h: SourceHit): Promise<string | null> => {
    const direct =
      h.mediaUrl ||
      (/\.(mp4|webm|m4v|mov|mkv|m3u8)(\?|$)/i.test(h.url) ? h.url : "");
    if (direct) return direct;
    try {
      const params = new URLSearchParams({ resolve: h.url });
      if (h.title) params.set("title", h.title);
      const res = await fetch(`/api/family-media?${params.toString()}`);
      const data = (await res.json()) as { mediaUrl?: string; error?: string };
      if (data.mediaUrl) return data.mediaUrl;
      toast.error(data.error || "No video file found on that page");
      return null;
    } catch {
      toast.error("Could not resolve video from family site");
      return null;
    }
  };

  const proxyPlayUrl = (mediaUrl: string) => {
    try {
      const u = new URL(mediaUrl, window.location.origin);
      // R2 → existing download/stream proxy; others → family proxy
      if (u.hostname.includes("r2.dev")) return mediaUrl;
      if (u.pathname.startsWith("/api/")) return mediaUrl;
    } catch {
      /* ignore */
    }
    return `/api/family-media?stream=${encodeURIComponent(mediaUrl)}`;
  };

  const playMedia = async (h: SourceHit) => {
    // Local catalog: open real movie page (has player + sources)
    if (h.movieSlug) {
      window.location.href = `/movie/${h.movieSlug}`;
      return;
    }
    toast.message(`Loading from ${h.sourceName || "family source"}…`);
    const media = await resolveMediaUrl(h);
    if (!media) return;
    const playUrl = proxyPlayUrl(media);
    const params = new URLSearchParams({ url: playUrl, title: h.title });
    window.location.href = `/watch/play?${params.toString()}`;
  };

  const downloadMedia = async (h: SourceHit) => {
    toast.message(`Loading from ${h.sourceName || "family source"}…`);
    let media = h.mediaUrl || null;
    if (!media && h.movieSlug) {
      window.location.href = `/movie/${h.movieSlug}`;
      return;
    }
    if (!media) {
      toast.message(`Loading from ${h.sourceName || "family source"}…`);
      media = await resolveMediaUrl(h);
    }
    if (!media) {
      toast.error(
        `Could not extract a video file from ${h.sourceName || "this family site"}. Deep search found no .mp4/.webm/m3u8 on the page.`,
      );
      return;
    }
    try {
      const { enqueueGuestDownload } = await import("@/lib/guest-downloads");
      enqueueGuestDownload({
        title: h.title,
        sourceUrl: media,
        quality: "HD",
        poster: h.poster,
        movieId: h.movieId,
      });
      toast.success("Added to Downloads — starting…");
      window.location.href = "/downloads?tab=downloading";
      return;
    } catch (e: any) {
      toast.error(e?.message || "Download failed");
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Globe className="size-4 text-primary" />
          <h3 className="font-semibold text-sm sm:text-base">Family video sources</h3>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          Add family websites that host your videos (Christmas, celebrations, home movies). Search across them to find videos and
          <b> direct download/play links</b> when the site exposes a media file (.mp4, .webm, etc.).
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <Input placeholder="Name e.g. Senior brother's site" value={name} onChange={(e) => setName(e.target.value)} />
          <Input
            placeholder="https://myfamily.net"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
          />
        </div>
        <Input
          placeholder="Optional search path e.g. /?s={q} or /videos?q={q}"
          value={searchPath}
          onChange={(e) => setSearchPath(e.target.value)}
        />
        <Button onClick={onAdd} className="rounded-full">
          <Plus className="size-4" /> Add family site
        </Button>
      </div>

      <ExternalIframeSourcesAdmin />

      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5 space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Saved sources</h3>
        {sources.length === 0 && (
          <p className="text-sm text-muted-foreground">No sites yet — add each family website above.</p>
        )}
        <ul className="space-y-2">
          {sources.map((s) => (
            <li
              key={s.id}
              className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/20 px-3 py-2.5"
            >
              <span className={`size-2 rounded-full shrink-0 ${s.enabled ? "bg-emerald-400" : "bg-white/20"}`} />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium truncate">{s.name}</div>
                <div className="text-[11px] text-muted-foreground truncate flex items-center gap-1">
                  <Link2 className="size-3 shrink-0" /> {s.baseUrl}
                </div>
              </div>
              <Button
                size="sm"
                variant="ghost"
                className="rounded-full text-xs"
                onClick={() => {
                  toggleAdminSource(s.id, !s.enabled);
                  refresh();
                }}
              >
                {s.enabled ? "On" : "Off"}
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="text-destructive"
                onClick={() => {
                  removeAdminSource(s.id);
                  refresh();
                }}
              >
                <Trash2 className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      </div>

      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Search className="size-4 text-primary" />
          <h3 className="font-semibold text-sm">Search family videos</h3>
        </div>
        <div className="flex gap-2">
          <Input
            placeholder="e.g. Christmas 2024, birthday, graduation…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && void onSearch()}
            className="flex-1"
          />
          <Button onClick={() => void onSearch()} disabled={searching} className="rounded-full shrink-0">
            {searching ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />}
            {searching ? " Searching…" : " Search"}
          </Button>
        </div>
        {searching && (
          <div className="rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-primary">
            Looking through your family sites for “{q.trim()}”…
          </div>
        )}
        {winner && !searching && hits.length > 0 && (
          <p className="text-xs text-primary">Results include <b>{winner}</b> and other enabled sites</p>
        )}
        {errs.length > 0 && (
          <div className="text-[11px] text-muted-foreground space-y-0.5 max-h-20 overflow-y-auto">
            {errs.slice(0, 4).map((e, i) => (
              <div key={i} className="truncate">
                {e.source}: {e.error.replace(/[{}\[\]"]/g, " ").slice(0, 120)}
              </div>
            ))}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          {hits.map((h, i) => {
            const hasMedia = !!(h.mediaUrl || /\.(mp4|webm|m4v|mov)(\?|$)/i.test(h.url));
            return (
              <div
                key={`${h.url}-${i}`}
                className="rounded-xl border border-white/10 overflow-hidden bg-black/30 flex gap-3 p-3"
              >
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-lg bg-muted relative shrink-0 overflow-hidden">
                  {h.poster ? (
                    <img src={h.poster} alt="" className="absolute inset-0 w-full h-full object-cover" loading="lazy" />
                  ) : (
                    <div className="absolute inset-0 grid place-items-center text-muted-foreground">
                      <Film className="size-6 opacity-50" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1 flex flex-col">
                  <div className="text-sm font-semibold line-clamp-2">{h.title}</div>
                  <div className="text-[10px] text-muted-foreground mt-0.5 truncate">
                    {h.sourceName}
                    {hasMedia ? " · Direct file" : " · Page"}
                  </div>
                  <div className="mt-auto pt-2 flex flex-wrap gap-1.5">
                    <Button size="sm" className="h-8 rounded-full text-xs" onClick={() => void playMedia(h)}>
                      <Play className="size-3.5" /> Play
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      className="h-8 rounded-full text-xs"
                      onClick={() => void downloadMedia(h)}
                    >
                      <Download className="size-3.5" /> Download
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 rounded-full text-xs"
                      onClick={() => window.open(h.url, "_blank", "noopener,noreferrer")}
                    >
                      Open page
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

