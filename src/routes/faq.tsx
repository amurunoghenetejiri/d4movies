import { createFileRoute, Link } from "@tanstack/react-router";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

const faqs = [
  {
    q: "Do I need an account to watch?",
    a: "No. You can browse, search, stream and download without signing up. Creating an account unlocks watchlist, favorites and a synced profile.",
  },
  {
    q: "What quality can I stream in?",
    a: "Titles stream in HD and higher where the file allows. Quality follows your connection; you can prefer HD in Settings.",
  },
  {
    q: "What kind of content is on D4MOVIES?",
    a: "Movies and series across Hollywood, Nollywood, Bollywood, K-Drama, C-Drama, anime and more — plus titles you or your family upload.",
  },
  {
    q: "Can I download movies for offline?",
    a: "Yes. Use Download on a title that has a file source. Open Downloads to track progress and play saved or partially downloaded videos offline.",
  },
  {
    q: "Is D4MOVIES free?",
    a: "Yes — the app is free to use. Some features may need an account. Always respect copyright and only upload or share content you have rights to.",
  },
  {
    q: "Subtitles and audio?",
    a: "When a title includes subtitle or alternate audio files, you can switch them in the player or under Settings preferences.",
  },
  {
    q: "Something won’t play — what should I try?",
    a: "Check your connection, try another quality/source if available, or open Support / Contact. For offline play, make sure the download has progressed enough or finished.",
  },
  {
    q: "How do I contact support?",
    a: "Email d4techsupport@gmail.com or call / WhatsApp +234 91 2101 7469. You can also use the Contact page.",
  },
];

export const Route = createFileRoute("/faq")({
  head: () => ({ meta: [{ title: "FAQ — D4MOVIES" }] }),
  component: () => (
    <AppShell>
      <PageHeader
        kicker="Help"
        title="Frequently asked questions"
        subtitle="Quick answers about streaming, downloads and your account."
      />
      <div className="mx-auto max-w-3xl px-4 md:px-6 pb-16">
        <div className="glass rounded-2xl p-2 border border-white/5">
          <Accordion type="single" collapsible>
            {faqs.map((f, i) => (
              <AccordionItem key={i} value={String(i)} className="border-none">
                <AccordionTrigger className="px-4 text-left text-sm sm:text-base">{f.q}</AccordionTrigger>
                <AccordionContent className="px-4 text-muted-foreground text-sm leading-relaxed">
                  {f.a}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
        <p className="mt-6 text-center text-sm text-muted-foreground">
          Still stuck?{" "}
          <Link to="/contact" className="text-primary font-medium hover:underline">
            Contact support
          </Link>
        </p>
      </div>
    </AppShell>
  ),
});
