import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession, type Role } from "@/lib/auth/jwt";

const AREAS: { prefix: string; roles: Role[]; publicPaths?: string[] }[] = [
  { prefix: "/admin", roles: ["ADMIN"] },
  // Registration pages are reachable by any logged-in user (a customer becomes a vendor/rider).
  { prefix: "/vendor", roles: ["VENDOR", "ADMIN"], publicPaths: ["/vendor/register"] },
  { prefix: "/delivery", roles: ["DELIVERY", "ADMIN"], publicPaths: ["/delivery/register"] },
  { prefix: "/account", roles: ["CUSTOMER", "VENDOR", "DELIVERY", "ADMIN"] },
  { prefix: "/orders", roles: ["CUSTOMER", "VENDOR", "DELIVERY", "ADMIN"] },
  { prefix: "/checkout", roles: ["CUSTOMER", "VENDOR", "DELIVERY", "ADMIN"] },
];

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

  const area = AREAS.find((a) => pathname === a.prefix || pathname.startsWith(a.prefix + "/"));
  if (!area) return NextResponse.next();

  const claims = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!claims) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", pathname + req.nextUrl.search);
    return NextResponse.redirect(url);
  }
  if (area.publicPaths?.some((p) => pathname.startsWith(p))) return NextResponse.next();
  if (!area.roles.includes(claims.role)) {
    // Not yet registered as a vendor/rider → send to the registration form.
    if (area.prefix === "/vendor") return NextResponse.redirect(new URL("/vendor/register", req.url));
    if (area.prefix === "/delivery") return NextResponse.redirect(new URL("/delivery/register", req.url));
    return NextResponse.redirect(new URL("/forbidden", req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons/|manifest.webmanifest|sw.js).*)"],
};
