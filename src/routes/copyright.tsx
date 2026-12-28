import { createFileRoute, Link } from "@tanstack/react-router";
import { LegalPage } from "@/components/legal/LegalPage";

export const Route = createFileRoute("/copyright")({
  head: () => ({ meta: [{ title: "Copyright — D4MOVIES" }] }),
  component: () => (
    <LegalPage kicker="Legal" title="Copyright" updated="December 2026">
      <p>
        D4MOVIES (by D4TECH) respects intellectual property. The platform is meant for content you own or
        have permission to share — for example family videos, originals, or files you host legally.
      </p>
      <h3>Your responsibilities</h3>
      <ul>
        <li>Only upload or link media you have the rights to use.</li>
        <li>Do not use D4MOVIES to distribute pirated commercial films or TV shows.</li>
        <li>Respect trademarks, logos and other creators’ work.</li>
      </ul>
      <h3>Our content</h3>
      <p>
        The D4MOVIES name, logo, design and software are protected. You may not copy the brand or app for
        commercial use without written permission from D4TECH.
      </p>
      <h3>Third-party material</h3>
      <p>
        Posters, descriptions and metadata may come from partners such as TMDB. Trailers or embeds may come
        from YouTube under their terms. Rights remain with their owners.
      </p>
      <h3>Report a problem</h3>
      <p>
        If you believe material on D4MOVIES infringes your rights, email{" "}
        <a href="mailto:d4techsupport@gmail.com">d4techsupport@gmail.com</a> with:
      </p>
      <ul>
        <li>A description of the work and where it appears on the site</li>
        <li>Your contact details</li>
        <li>A good-faith statement that you own or represent the rights</li>
      </ul>
      <p>
        We review reports and may remove or restrict content when appropriate. Phone / WhatsApp:{" "}
        <a href="tel:+2349121017469">+234 91 2101 7469</a>.
      </p>
      <p>
        See also{" "}
        <Link to="/terms" className="text-primary hover:underline">
          Terms of Service
        </Link>{" "}
        and{" "}
        <Link to="/privacy" className="text-primary hover:underline">
          Privacy Policy
        </Link>
        .
      </p>
    </LegalPage>
  ),
});
