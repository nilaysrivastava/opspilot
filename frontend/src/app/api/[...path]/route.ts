import type { NextRequest } from "next/server";

const API = process.env.OPSPILOT_API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
const ROUTES = /^(?:(?:health|stats|tools|tasks|replies|approvals|tickets|runs)|tickets\/T-\d+|runs\/\d+|actions\/\d+\/(?:approve|reject)|demo\/(?:session|reset))$/;
const COOKIE = "opspilot_demo";

async function proxy(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const path = (await context.params).path.join("/");
  if (!ROUTES.test(path)) return new Response(null, { status: 404 });

  const site = request.headers.get("sec-fetch-site");
  if (request.method === "POST" && site && site !== "same-origin") {
    return Response.json({ detail: "Open OpsPilot to make changes to your demo." }, { status: 403 });
  }

  const headers = new Headers({ "Content-Type": "application/json" });
  const session = request.cookies.get(COOKIE)?.value;
  if (session && /^[\w-]{43}$/.test(session)) headers.set("Cookie", `${COOKIE}=${session}`);

  try {
    const upstream = await fetch(new URL(`/api/${path}${request.nextUrl.search}`, API), {
      method: request.method,
      body: request.method === "POST" ? request.body : undefined,
      ...(request.method === "POST" && request.body ? { duplex: "half" } : {}),
      headers,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(75_000),
    });
    const responseHeaders = new Headers({
      "Cache-Control": "private, no-store",
      "Content-Type": upstream.headers.get("content-type") ?? "application/json",
    });
    const cookie = upstream.headers.get("set-cookie");
    if (cookie && path === "demo/session") {
      const https = request.nextUrl.protocol === "https:" || request.headers.get("x-forwarded-proto") === "https";
      responseHeaders.set("Set-Cookie", https && !/;\s*secure\b/i.test(cookie) ? `${cookie}; Secure` : cookie);
    }
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch {
    return Response.json({ detail: "The demo API is unavailable. Try again in a moment." }, {
      status: 503, headers: { "Cache-Control": "no-store" },
    });
  }
}

export { proxy as GET, proxy as POST };
