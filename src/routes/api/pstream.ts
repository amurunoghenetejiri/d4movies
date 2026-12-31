import { createFileRoute } from "@tanstack/react-router";

const COOKIE_NAME = "d4_pstream_torbox";
const FRONTEND_ORIGIN = "https://d4movies.vercel.app";

function cookieValue(header: string | null, name: string): string {
  if (!header) return "";
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return "";
}

function appendCookie(headers: Headers, upstream: Response) {
  const raw = upstream.headers.get("set-cookie");
  if (!raw) return;
  const match = raw.match(/(?:^|,\s*)__Host-torbox=([^;]*)/);
  if (!match) return;
  const value = match[1] || "";
  const maxAge = raw.match(/Max-Age=(\d+)/i)?.[1];
  const expired = !value || maxAge === "0";
  headers.append(
    "Set-Cookie",
    expired
      ? `${COOKIE_NAME}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`
      : `${COOKIE_NAME}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge || "7776000"}`,
  );
}

async function proxy(request: Request, method: "GET" | "POST") {
  const backend = process.env.PSTREAM_BACKEND_URL?.replace(/\/+$/, "");
  if (!backend) return Response.json({ error: "P-Stream backend is not configured." }, { status: 503 });

  let target: URL;
  try {
    target = new URL(backend);
    if (target.protocol !== "https:" || target.hostname !== "pstream-backend-production.up.railway.app") {
      return Response.json({ error: "P-Stream backend URL is not trusted." }, { status: 503 });
    }
  } catch {
    return Response.json({ error: "P-Stream backend URL is invalid." }, { status: 503 });
  }

  const incoming = new URL(request.url);
  const upstreamUrl = `${target.origin}/torbox${incoming.search}`;
  const headers = new Headers({
    Origin: FRONTEND_ORIGIN,
    Accept: request.headers.get("accept") || "application/json",
  });

  const token = cookieValue(request.headers.get("cookie"), COOKIE_NAME);
  if (token) headers.set("Cookie", `__Host-torbox=${token}`);

  for (const name of ["range", "if-range", "content-type"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  let body: string | undefined;
  if (method === "POST") body = await request.text();

  let upstream: Response;
  try {
    upstream = await fetch(upstreamUrl, {
      method,
      headers,
      ...(body !== undefined ? { body } : {}),
      redirect: "manual",
      cache: "no-store",
    });
  } catch {
    return Response.json({ error: "P-Stream backend could not be reached." }, { status: 502 });
  }

  const responseHeaders = new Headers();
  for (const name of [
    "content-type",
    "content-length",
    "content-range",
    "accept-ranges",
    "cache-control",
    "etag",
    "last-modified",
    "content-disposition",
  ]) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  responseHeaders.set("Cache-Control", "no-store");
  appendCookie(responseHeaders, upstream);

  return new Response(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
}

export const Route = createFileRoute("/api/pstream")({
  server: {
    handlers: {
      GET: async ({ request }) => proxy(request, "GET"),
      POST: async ({ request }) => proxy(request, "POST"),
    },
  },
});
