import { createFileRoute } from "@tanstack/react-router";

function isBlockedHost(hostname: string) {
  const h = hostname.toLowerCase();
  if (h === "localhost" || h === "127.0.0.1" || h === "0.0.0.0" || h === "::1") return true;
  if (/^10\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)) return true;
  if (h.endsWith(".local") || h.endsWith(".internal")) return true;
  return false;
}

export const Route = createFileRoute("/api/resolve-media")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url).searchParams.get("url");
        if (!url) return Response.json({ error: "url required" }, { status: 400 });
        let current: string;
        try {
          current = new URL(url).toString();
        } catch {
          return Response.json({ error: "invalid url" }, { status: 400 });
        }

        try {
          for (let hop = 0; hop < 8; hop++) {
            const u = new URL(current);
            if (isBlockedHost(u.hostname)) {
              return Response.json({ error: "host blocked" }, { status: 403 });
            }
            const headers: Record<string, string> = {
              "User-Agent":
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
              Accept: "*/*",
            };
            if (u.hostname.includes("archive.org")) {
              headers.Referer = "https://archive.org/";
            }
            // Archive often flaky on HEAD — prefer Range GET
            const isArchive = u.hostname.includes("archive.org");
            const res = await fetch(current, {
              method: isArchive ? "GET" : "HEAD",
              headers: isArchive ? { ...headers, Range: "bytes=0-0" } : headers,
              redirect: "manual",
            });
            if (isArchive && res.body) {
              await res.body.cancel().catch(() => undefined);
            }
            if (res.status >= 300 && res.status < 400) {
              const loc = res.headers.get("location");
              if (!loc) break;
              current = new URL(loc, current).toString();
              continue;
            }
            // Some hosts reject HEAD — fall back to GET without reading body
            if (res.status === 405 || res.status === 501) {
              const getRes = await fetch(current, {
                method: "GET",
                headers: { ...headers, Range: "bytes=0-0" },
                redirect: "manual",
              });
              if (getRes.status >= 300 && getRes.status < 400) {
                const loc = getRes.headers.get("location");
                if (loc) {
                  current = new URL(loc, current).toString();
                  continue;
                }
              }
              await getRes.body?.cancel().catch(() => undefined);
            }
            break;
          }
        } catch (e) {
          return Response.json({ error: "resolve failed", url: current }, { status: 502 });
        }

        return Response.json(
          { url: current },
          {
            headers: {
              "Cache-Control": "public, max-age=300",
              "Access-Control-Allow-Origin": "*",
            },
          },
        );
      },
    },
  },
});
