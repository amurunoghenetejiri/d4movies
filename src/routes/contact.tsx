import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Mail, Phone, MessageCircle } from "lucide-react";

export const Route = createFileRoute("/contact")({
  head: () => ({ meta: [{ title: "Contact — D4MOVIES" }] }),
  component: () => (
    <AppShell>
      <PageHeader
        kicker="Get in touch"
        title="Contact us"
        subtitle="Questions, feedback or help — we’re here."
      />
      <div className="mx-auto max-w-2xl px-4 md:px-6 pb-16 space-y-4">
        <a
          href="mailto:d4techsupport@gmail.com"
          className="glass rounded-2xl p-5 flex items-start gap-4 border border-white/5 hover:border-primary/30 transition-colors block"
        >
          <div className="grid size-11 place-items-center rounded-full bg-primary/15 text-primary shrink-0">
            <Mail className="size-5" />
          </div>
          <div>
            <h3 className="font-semibold">Email</h3>
            <p className="text-sm text-primary mt-0.5">d4techsupport@gmail.com</p>
            <p className="text-xs text-muted-foreground mt-1">Best for detailed issues and copyright reports.</p>
          </div>
        </a>
        <a
          href="tel:+2349121017469"
          className="glass rounded-2xl p-5 flex items-start gap-4 border border-white/5 hover:border-primary/30 transition-colors block"
        >
          <div className="grid size-11 place-items-center rounded-full bg-primary/15 text-primary shrink-0">
            <Phone className="size-5" />
          </div>
          <div>
            <h3 className="font-semibold">Phone</h3>
            <p className="text-sm text-primary mt-0.5">+234 91 2101 7469</p>
            <p className="text-xs text-muted-foreground mt-1">Calls during reasonable hours (WAT).</p>
          </div>
        </a>
        <a
          href="https://wa.me/2349121017469"
          target="_blank"
          rel="noopener noreferrer"
          className="glass rounded-2xl p-5 flex items-start gap-4 border border-white/5 hover:border-primary/30 transition-colors block"
        >
          <div className="grid size-11 place-items-center rounded-full bg-primary/15 text-primary shrink-0">
            <MessageCircle className="size-5" />
          </div>
          <div>
            <h3 className="font-semibold">WhatsApp</h3>
            <p className="text-sm text-primary mt-0.5">+234 91 2101 7469</p>
            <p className="text-xs text-muted-foreground mt-1">Quick messages and support.</p>
          </div>
        </a>
      </div>
    </AppShell>
  ),
});
