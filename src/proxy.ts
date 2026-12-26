import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/auth/jwt";

/** Paths that require a logged-in session. Role checks happen in layouts (DB), not here —
 *  the JWT role can lag after shop/rider register or ADMIN_PHONES promotion in another tab. */
const AUTH_PREFIXES = ["/admin", "/subadmin", "/vendor", "/delivery", "/account", "/orders", "/checkout"];

const PUBLIC_WHEN_LOGGED_OUT = ["/vendor/register", "/delivery/register"];

// Webhooks are authenticated by signature; cron by bearer secret.
const CSRF_EXEMPT = ["/api/webhooks/", "/api/cron/"];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // CSRF: state-changing API calls must come from our own origin.
  if (pathname.startsWith("/api/") && !["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    if (!CSRF_EXEMPT.some((p) => pathname.startsWith(p))) {
      const origin = req.headers.get("origin");
      const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
      if (!origin || new URL(origin).host !== host) {
        return NextResponse.json({ error: "Cross-site request blocked" }, { status: 403 });
      }
    }
    return NextResponse.next();
  }

  const needsAuth = AUTH_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"));
  if (!needsAuth) return NextResponse.next();

  const claims = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!claims) {
    // Registration entry points: send to login with return URL (same as before).
    if (PUBLIC_WHEN_LOGGED_OUT.some((p) => pathname.startsWith(p))) {
      const url = new URL("/login", req.url);
      url.searchParams.set("next", pathname + req.nextUrl.search);
      return NextResponse.redirect(url);
    }
    const url = new URL("/login", req.url);
    url.searchParams.set("next", pathname + req.nextUrl.search);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons/|manifest.webmanifest|sw.js|offline.html).*)"],
};
