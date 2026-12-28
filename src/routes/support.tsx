import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { BookOpen, LifeBuoy, Mail, MessageSquare, Phone } from "lucide-react";

export const Route = createFileRoute("/support")({
  head: () => ({ meta: [{ title: "Support — D4MOVIES" }] }),
  component: () => (
    <AppShell>
      <PageHeader
        kicker="Help centre"
        title="Support"
        subtitle="Guides and ways to reach the D4TECH team."
      />
      <div className="mx-auto max-w-4xl px-4 md:px-6 pb-16 grid gap-4 sm:grid-cols-2">
        {[
          {
            icon: BookOpen,
            title: "FAQ",
            body: "Answers about streaming, downloads and accounts.",
            to: "/faq" as const,
            external: false,
          },
          {
            icon: MessageSquare,
            title: "Contact form hub",
            body: "Email, phone and WhatsApp in one place.",
            to: "/contact" as const,
            external: false,
          },
          {
            icon: Mail,
            title: "Email support",
            body: "d4techsupport@gmail.com — we aim to reply within 24–48 hours.",
            href: "mailto:d4techsupport@gmail.com",
          },
          {
            icon: Phone,
            title: "Phone / WhatsApp",
            body: "+234 91 2101 7469",
            href: "https://wa.me/2349121017469",
          },
          {
            icon: LifeBuoy,
            title: "Playback tips",
            body: "Try another network, clear cache, or re-download if a file is corrupt.",
            to: "/faq" as const,
            external: false,
          },
        ].map((c) =>
          "href" in c && c.href ? (
            <a
              key={c.title}
              href={c.href}
              target={c.href.startsWith("http") ? "_blank" : undefined}
              rel="noopener noreferrer"
              className="glass rounded-2xl p-6 hover-lift border border-white/5 block"
            >
              <c.icon className="size-6 text-primary" />
              <h3 className="mt-3 font-semibold">{c.title}</h3>
              <p className="text-sm text-muted-foreground mt-1">{c.body}</p>
            </a>
          ) : (
            <Link
              key={c.title}
              to={(c as any).to}
              className="glass rounded-2xl p-6 hover-lift border border-white/5 block"
            >
              <c.icon className="size-6 text-primary" />
              <h3 className="mt-3 font-semibold">{c.title}</h3>
              <p className="text-sm text-muted-foreground mt-1">{c.body}</p>
            </Link>
          ),
        )}
      </div>
    </AppShell>
  ),
});
