import { createFileRoute } from "@tanstack/react-router";

const APPROVED_R2_HOST = "pub-fefee38fa20a4246bdb8706ddf95c26b.r2.dev";

function safeFileName(value: string | null, fallback: string) {
  const cleaned = (value || fallback)
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, "_")
    .replace(/[;]+/g, "_")
    .trim()
    .slice(0, 160);
  return cleaned || "movie.mp4";
}

function encodeFileName(value: string) {
  return encodeURIComponent(value).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

export const Route = createFileRoute("/api/movie-download")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const incoming = new URL(request.url);
        const rawSource = incoming.searchParams.get("url");
        if (!rawSource) return new Response("A movie file URL is required.", { status: 400 });

        let source: URL;
        try {
          source = new URL(rawSource);
        } catch {
          return new Response("The movie file URL is invalid.", { status: 400 });
        }

        const isR2 =
          source.hostname === APPROVED_R2_HOST &&
          /^\/movies\/[A-Za-z0-9._/-]+\.(mp4|mkv|webm|m4v)$/i.test(source.pathname);
        const isArchive =
          (source.hostname === "archive.org" || source.hostname.endsWith(".archive.org")) &&
          (/\.(mp4|mkv|webm|m4v)(\?|$)/i.test(source.pathname) || source.pathname.includes("/download/"));
        const invalidSegment = source.pathname.split("/").some((part) => part === "." || part === "..");
        if (
          source.protocol !== "https:" ||
          source.port !== "" ||
          source.username ||
          source.password ||
          invalidSegment ||
          (!isR2 && !isArchive)
        ) {
          return new Response("This movie source is not available for download.", { status: 403 });
        }

        const range = request.headers.get("range");
        const upstreamHeaders = new Headers();
        if (range) upstreamHeaders.set("range", range);
        upstreamHeaders.set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36");
        upstreamHeaders.set("Accept", "*/*");
        if (isArchive) upstreamHeaders.set("Referer", "https://archive.org/");
        const ifRange = request.headers.get("if-range");
        if (ifRange) upstreamHeaders.set("if-range", ifRange);

        let upstream: Response;
        try {
          upstream = await fetch(source.toString(), { headers: upstreamHeaders, redirect: "manual" });
        } catch {
          return new Response("The movie host could not be reached.", { status: 502 });
        }

        if (!upstream.ok && upstream.status !== 206) {
          return new Response("The movie file is unavailable.", { status: upstream.status >= 400 ? upstream.status : 502 });
        }

        const fallbackName = source.pathname.split("/").pop() || "movie.mp4";
        const fileName = safeFileName(incoming.searchParams.get("filename"), fallbackName);
        const asciiName = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
        const headers = new Headers({
          "Content-Type": upstream.headers.get("content-type") || "video/mp4",
          "Content-Disposition": `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeFileName(fileName)}`,
          "Accept-Ranges": upstream.headers.get("accept-ranges") || "bytes",
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        });
        for (const header of ["content-length", "content-range", "etag", "last-modified"]) {
          const value = upstream.headers.get(header);
          if (value) headers.set(header, value);
        }

        return new Response(upstream.body, { status: upstream.status, headers });
      },
    },
  },
});