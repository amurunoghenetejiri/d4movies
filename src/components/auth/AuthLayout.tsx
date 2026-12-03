import { Link } from "@tanstack/react-router";
import { Logo } from "@/components/brand/Logo";
import type { ReactNode } from "react";

export function AuthLayout({ title, subtitle, children, foot }: { title: string; subtitle?: string; children: ReactNode; foot?: ReactNode }) {
  return (
    <div className="grid min-h-screen md:grid-cols-2">
      <aside className="relative hidden overflow-hidden border-r border-border bg-card md:flex md:flex-col md:justify-between md:p-10 lg:p-14">
        <div className="absolute inset-y-0 right-0 w-px bg-gradient-to-b from-primary/50 via-gold/30 to-transparent" />
        <div className="relative flex flex-col justify-between gap-16 md:min-h-[calc(100vh-5rem)] lg:min-h-[calc(100vh-7rem)]">
          <Link to="/"><Logo size={56} withText glow /></Link>
          <div className="max-w-md">
            <h2 className="text-3xl font-bold leading-tight lg:text-4xl">
              <span className="text-gradient-emerald">A cinema in your pocket.</span>
            </h2>
            <p className="mt-3 text-muted-foreground">Stories worth staying up for.</p>
          </div>
        </div>
      </aside>
      <main className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-8 md:px-10">
        <div className="w-full max-w-[420px] animate-fade-up">
          <div className="mb-8 flex justify-center md:hidden"><Link to="/"><Logo size={72} withText glow /></Link></div>
          <h1 className="text-3xl font-bold"><span className="text-gradient-emerald">{title}</span></h1>
          {subtitle && <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>}
          <div className="mt-6">{children}</div>
          {foot && <div className="mt-6 text-sm text-muted-foreground">{foot}</div>}
        </div>
      </main>
    </div>
  );
}


