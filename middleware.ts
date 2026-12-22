import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { API_LIMIT, clientIp, hit } from "@/lib/ratelimit";

const PUBLIC_PATHS = ["/login", "/auth/callback"];

export async function middleware(request: NextRequest) {
  // Integration API: key-authenticated in the route handlers, no session or login redirect.
  if (request.nextUrl.pathname.startsWith("/api/v1")) {
    if (request.method === "OPTIONS") return NextResponse.next();
    const wait = hit(`api:${clientIp(request)}`, API_LIMIT);
    if (wait) return new NextResponse(JSON.stringify({ error: "Too many requests" }), { status: 429, headers: { "content-type": "application/json", "retry-after": String(wait), "cache-control": "no-store" } });
    return NextResponse.next();
  }
  // PWA files must load without a session (service worker updates, install prompt, offline page).
  if (["/sw.js", "/manifest.webmanifest", "/offline.html"].includes(request.nextUrl.pathname) || request.nextUrl.pathname.startsWith("/icons/")) return NextResponse.next();
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    const missing = [!url && "NEXT_PUBLIC_SUPABASE_URL", !key && "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"].filter(Boolean).join(", ");
    return new NextResponse(
      `CEMP setup error: missing environment variable(s) ${missing}.\nAdd them in Vercel → Project → Settings → Environment Variables (Production), then Redeploy.`,
      { status: 500, headers: { "content-type": "text/plain; charset=utf-8" } },
    );
  }

  const supabase = createServerClient(
    url,
    key,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );

  // getClaims() refreshes an expired session and verifies the JWT (locally with asymmetric keys).
  let user: { sub: string } | null = null;
  try {
    const { data } = await supabase.auth.getClaims();
    user = data?.claims?.sub ? { sub: data.claims.sub as string } : null;
  } catch {
    user = null; // auth service unreachable: treat as signed out
  }
  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path.startsWith(p));

  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    const next = path + request.nextUrl.search; // keep ?l=3, ?q=beam and the like through sign-in
    url.pathname = "/login"; url.search = "";
    url.searchParams.set("next", next);
    return NextResponse.redirect(url);
  }
  if (user && path === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
