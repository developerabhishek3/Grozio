import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { applyProdTestAccount } from "@/server/prod-test-accounts";
import { SESSION_COOKIE, SESSION_TTL_DAYS, signSession, verifySession, type Role } from "./jwt";

export type CurrentUser = {
  id: string;
  phone: string;
  name: string | null;
  email: string | null;
  role: Role;
  sessionId: string;
};

export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

function bearerFrom(header: string | null): string | undefined {
  const m = header?.match(/^Bearer\s+(\S+)/i);
  return m?.[1];
}

export async function createSession(userId: string, role: Role): Promise<string> {
  const h = await headers();
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 86400_000);
  const session = await db.session.create({
    data: { userId, expiresAt, userAgent: h.get("user-agent")?.slice(0, 250), ip: await clientIp() },
  });
  const token = await signSession({ sid: session.id, uid: userId, role });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  return token;
}

/**
 * Re-issue the cookie after a role change (e.g. customer -> vendor registration).
 * Next.js only allows cookie writes in actions and route handlers, so this is skipped while a page
 * renders. That is safe: access is always decided from the database role, never the cookie's.
 */
export async function refreshSessionRole(sessionId: string, userId: string, role: Role) {
  const s = await db.session.findUnique({ where: { id: sessionId } });
  if (!s) return;
  const token = await signSession({ sid: sessionId, uid: userId, role });
  const jar = await cookies();
  try {
    jar.set(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      expires: s.expiresAt,
    });
  } catch {
    // Page render: keep the existing cookie, which is still a valid login.
  }
}

export async function destroySession() {
  const jar = await cookies();
  const h = await headers();
  const claims = await verifySession(bearerFrom(h.get("authorization")) || jar.get(SESSION_COOKIE)?.value);
  if (claims) await db.session.updateMany({ where: { id: claims.sid }, data: { revokedAt: new Date() } });
  jar.delete(SESSION_COOKIE);
}

/** Validates the JWT *and* the server-side session row, so logout/blocking take effect immediately. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const jar = await cookies();
  const h = await headers();
  const claims = await verifySession(bearerFrom(h.get("authorization")) || jar.get(SESSION_COOKIE)?.value);
  if (!claims) return null;
  const session = await db.session.findUnique({
    where: { id: claims.sid },
    include: { user: true },
  });
  if (!session || session.revokedAt || session.expiresAt < new Date()) return null;
  const raw = session.user;
  if (raw.status !== "ACTIVE") return null;
  const u = await applyProdTestAccount(raw);
  // The cookie's role can lag the DB (e.g. promoted by an admin), so always use the DB role.
  // Do not rewrite the cookie here: this runs during page render, where that crashes every page.
  return { id: u.id, phone: u.phone, name: u.name, email: u.email, role: u.role, sessionId: session.id };
});

export async function requireUser(next = "/"): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u) redirect(`/login?next=${encodeURIComponent(next)}`);
  return u;
}

export async function requireRole(role: Role | Role[], next = "/"): Promise<CurrentUser> {
  const u = await requireUser(next);
  const roles = Array.isArray(role) ? role : [role];
  if (!roles.includes(u.role)) redirect("/forbidden");
  return u;
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

/** For route handlers / server actions: throws instead of redirecting. */
export async function assertRole(role: Role | Role[]): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u) throw new AuthError("Please log in", 401);
  const roles = Array.isArray(role) ? role : [role];
  if (!roles.includes(u.role)) throw new AuthError("Not allowed", 403);
  return u;
}
