import { createFileRoute } from "@tanstack/react-router";
import { isCatalogSlug } from "@/lib/catalog-categories";

/**
 * Optional server endpoint. Homepage uses client-side catalog-fetch.ts
 * so deploy is not blocked if server env is missing.
 */
export const Route = createFileRoute("/api/catalog/$slug")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const slug = params.slug;
        if (!isCatalogSlug(slug)) {
          return Response.json({ error: "Unknown category" }, { status: 404 });
        }
        try {
          // Dynamic import keeps client bundle free of server-only paths
          const { fetchCatalogSlug } = await import("@/lib/catalog-fetch");
          const items = await fetchCatalogSlug(slug);
          return Response.json(
            { slug, items },
            { headers: { "Cache-Control": "public, s-maxage=21600, stale-while-revalidate=86400" } },
          );
        } catch (e) {
          return Response.json({ slug, items: [], error: String(e) }, { status: 200 });
        }
      },
    },
  },
});
