import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { Search, User, Menu, X, Home, Film, UserCircle, LogOut, Settings as SettingsIcon, Shield, Heart, Bookmark, Clock, Download, UploadCloud, Zap } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";

const links = [
  { to: "/", label: "Home" },
  { to: "/movies", label: "Movies" },
  { to: "/tv-series", label: "TV Series" },
  { to: "/anime", label: "Anime" },
  { to: "/shorts", label: "Shorts" },
  { to: "/trending", label: "Trending" },
  { to: "/latest", label: "Latest" },
  { to: "/genres", label: "Genres" },
  { to: "/downloads", label: "Downloads" },
];

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const router = useRouter();
  const nav = useNavigate();
  const { user, profile, isAdmin, isModerator, signOut } = useAuth();
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const unsub = router.subscribe("onResolved", () => { setOpen(false); setMenuOpen(false); });
    return unsub;
  }, [router]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const doSignOut = async () => {
    await signOut();
    toast.success("Signed out");
    nav({ to: "/" });
  };

  const initials = (profile?.full_name ?? profile?.username ?? user?.email ?? "D4")[0]?.toUpperCase();

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 border-b ${scrolled ? "bg-black/45 backdrop-blur-md border-white/10" : "bg-gradient-to-b from-black/35 via-black/5 to-transparent border-transparent"}`}
      >
        <div className="mx-auto flex h-10 md:h-11 max-w-7xl items-center justify-between gap-2 px-2.5 md:px-5">
          <Link to="/" className="flex items-center gap-2 shrink-0">
            <Logo size={72} className="md:hidden max-h-8" />
            <Logo size={110} className="hidden md:flex max-h-9" />
          </Link>

          <nav className="hidden lg:flex items-center gap-1">
            {links.map((l) => (
              <Link
                key={l.to}
                to={l.to}
                className="rounded-full px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground [&.active]:text-foreground [&.active]:bg-white/5"
                activeOptions={{ exact: l.to === "/" }}
              >
                {l.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-1 md:gap-2">
            <Button asChild variant="ghost" size="icon" className="rounded-full">
              <Link to="/search" aria-label="Search"><Search className="size-5" /></Link>
            </Button>
            <Button asChild variant="ghost" size="icon" className="hidden md:inline-flex rounded-full" title="Upload movie">
              <Link to="/upload" aria-label="Upload movie"><UploadCloud className="size-5" /></Link>
            </Button>

            {user ? (
              <div className="relative" ref={menuRef}>
                <button
                  onClick={() => setMenuOpen((v) => !v)}
                  className="size-8 overflow-hidden rounded-full bg-gradient-to-br from-primary to-gold grid place-items-center text-sm font-bold text-primary-foreground"
                  aria-label="Account"
                >
                  {profile?.avatar_url
                    ? <img src={profile.avatar_url} alt="" className="h-full w-full rounded-full object-cover object-center" />
                    : initials}
                </button>
                {menuOpen && (
                  <div className="absolute right-0 top-12 w-64 glass-strong rounded-2xl p-2 z-[70]">
                    <div className="px-3 py-2">
                      <div className="font-semibold text-sm truncate">{profile?.full_name ?? profile?.username ?? "D4TECH User"}</div>
                      <div className="text-xs text-muted-foreground truncate">{user.email}</div>
                    </div>
                    <div className="h-px bg-border my-1" />
                    <MenuLink to="/profile" icon={User}>Profile</MenuLink>
                    <MenuLink to="/watchlist" icon={Bookmark}>Watchlist</MenuLink>
                    <MenuLink to="/favorites" icon={Heart}>Favorites</MenuLink>
                    <MenuLink to="/history" icon={Clock}>History</MenuLink>
                    <MenuLink to="/downloads" icon={Download}>Downloads</MenuLink>
                    <MenuLink to="/upload" icon={UploadCloud}>Upload</MenuLink>
                    <MenuLink to="/settings" icon={SettingsIcon}>Settings</MenuLink>
                    {isModerator && !isAdmin && <MenuLink to="/moderator" icon={Shield}>Moderator</MenuLink>}
                    {isAdmin && <MenuLink to="/admin" icon={Shield}>Admin</MenuLink>}
                    {isAdmin && <MenuLink to="/moderator" icon={Shield}>Moderator</MenuLink>}
                    <div className="h-px bg-border my-1" />
                    <button
                      onClick={doSignOut}
                      className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-white/5 text-destructive"
                    >
                      <LogOut className="size-4" /> Sign out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Button asChild variant="ghost" size="icon" className="rounded-full" aria-label="Sign in">
                <Link to="/login"><UserCircle className="size-5" /></Link>
              </Button>
            )}

            <Button variant="ghost" size="icon" className="rounded-full" onClick={() => setOpen(true)} aria-label="Menu">
              <Menu className="size-5" />
            </Button>
          </div>
        </div>
      </header>

      {open && (
        <div className="fixed inset-0 z-[60]">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-md" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-0 h-full w-[82%] max-w-sm glass-strong p-5 flex flex-col gap-1 animate-zoom-soft overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <Logo size={40} />
              <Button variant="ghost" size="icon" onClick={() => setOpen(false)} aria-label="Close">
                <X className="size-5" />
              </Button>
            </div>
            {links.map((l) => (
              <Link key={l.to} to={l.to} className="rounded-lg px-3 py-3 text-base hover:bg-white/5">
                {l.label}
              </Link>
            ))}
            <div className="h-px bg-border my-3" />
            {user ? (
              <>
                <Link to="/profile" className="rounded-lg px-3 py-3 text-base hover:bg-white/5">Profile</Link>
                <Link to="/watchlist" className="rounded-lg px-3 py-3 text-base hover:bg-white/5">Watchlist</Link>
                <Link to="/favorites" className="rounded-lg px-3 py-3 text-base hover:bg-white/5">Favorites</Link>
                <Link to="/history" className="rounded-lg px-3 py-3 text-base hover:bg-white/5">History</Link>
                <Link to="/downloads" className="rounded-lg px-3 py-3 text-base hover:bg-white/5">Downloads</Link>
                <Link to="/upload" className="rounded-lg px-3 py-3 text-base hover:bg-white/5">Upload</Link>
                <Link to="/settings" className="rounded-lg px-3 py-3 text-base hover:bg-white/5">Settings</Link>
                {isModerator && <Link to="/moderator" className="rounded-lg px-3 py-3 text-base hover:bg-white/5">Moderator</Link>}
                {isAdmin && <Link to="/admin" className="rounded-lg px-3 py-3 text-base hover:bg-white/5">Admin</Link>}
                <Button className="mt-3 rounded-full" variant="destructive" onClick={doSignOut}>Sign out</Button>
              </>
            ) : (
              <>
                <Link to="/upload" className="rounded-lg px-3 py-3 text-base hover:bg-white/5">Upload</Link>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <Button asChild variant="outline"><Link to="/login">Login</Link></Button>
                  <Button asChild><Link to="/register">Sign up</Link></Button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <BottomNav user={user} profile={profile} initials={initials} />
    </>
  );
}

function BottomNav({ user, profile, initials }: { user: any; profile: any; initials: string }) {
  const meTo = user ? "/profile" : "/login";
  const items = [
    { to: "/", label: "Home", icon: Home, exact: true },
    { to: "/movies", label: "Movies", icon: Film },
    { to: "/shorts", label: "Shorts", icon: Zap },
    { to: "/downloads", label: "Downloads", icon: Download },
  ] as const;
  const [left, middleLeft, middleRight, right] = [items[0], items[1], items[2], items[3]];
  const [hidden, setHidden] = useState(false);
  const lastY = useRef(0);
  const idleT = useRef<number | null>(null);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY || 0;
      const delta = y - lastY.current;
      lastY.current = y;
      // Only hide after a clear downward swipe; small movements stay visible
      if (y < 40) {
        setHidden(false);
      } else if (delta > 14) {
        setHidden(true);
      } else if (delta < -10) {
        setHidden(false);
      }
      if (idleT.current) window.clearTimeout(idleT.current);
      // Reappear smoothly after scrolling stops
      idleT.current = window.setTimeout(() => setHidden(false), 1200);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (idleT.current) window.clearTimeout(idleT.current);
    };
  }, []);

  return (
    <nav
      className={`fixed bottom-3 inset-x-3 z-40 md:bottom-4 md:inset-x-0 flex justify-center pointer-events-none transition-[opacity,transform] duration-500 ease-in-out will-change-transform ${
        hidden ? "opacity-0 translate-y-8 pointer-events-none" : "opacity-100 translate-y-0"
      }`}
    >
      <div className={`relative glass-strong rounded-full px-2 py-1.5 shadow-2xl w-full max-w-md md:max-w-lg ${hidden ? "pointer-events-none" : "pointer-events-auto"}`}>
        <div className="grid grid-cols-5 items-end">
          <BottomItem {...left} />
          <BottomItem {...middleLeft} />
          <div className="flex justify-center">
            <Link
              to={meTo}
              className="-mt-6 flex size-14 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-primary to-gold text-primary-foreground shadow-[0_10px_30px_-8px_hsl(var(--primary)/0.6)] ring-4 ring-background transition-transform active:scale-95 [&.active]:scale-105"
              aria-label="Me"
            >
              {profile?.avatar_url ? (
                <img src={profile.avatar_url} alt="" className="h-full w-full rounded-full object-cover object-center" />
              ) : user ? (
                <span className="text-sm font-bold">{initials}</span>
              ) : (
                <UserCircle className="size-6" />
              )}
            </Link>
          </div>
          <BottomItem {...middleRight} />
          <BottomItem {...right} />
        </div>
      </div>
    </nav>
  );
}

function BottomItem({ to, label, icon: Icon, exact }: { to: any; label: string; icon: any; exact?: boolean }) {
  return (
    <Link
      to={to}
      className="flex flex-col items-center gap-0 rounded-full px-1 pt-1 pb-0.5 text-[10px] leading-tight text-muted-foreground hover:text-foreground [&.active]:text-primary"
      activeOptions={{ exact: !!exact }}
    >
      <Icon className="size-[18px]" />
      <span className="mt-0.5">{label}</span>
    </Link>
  );
}

function MenuLink({ to, icon: Icon, children }: { to: any; icon: any; children: React.ReactNode }) {
  return (
    <Link to={to} className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-white/5">
      <Icon className="size-4" /> {children}
    </Link>
  );
}
