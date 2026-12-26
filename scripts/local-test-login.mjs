import { readFileSync } from "node:fs";
import { SignJWT } from "jose";

/** Creates a session for local end-to-end tests without sending SMS or exposing OTPs. */
export async function localTestLogin(db, base, phone, name) {
  const local = (host) => ["localhost", "127.0.0.1", "[::1]"].includes(host);
  const envText = readFileSync(".env", "utf8");
  const read = (key) => process.env[key] ?? envText.match(new RegExp(`^${key}="?([^"\\n]*)"?`, "m"))?.[1];
  const databaseUrl = read("DATABASE_URL");
  if (process.env.NODE_ENV === "production" || !local(new URL(base).hostname) || !databaseUrl || !local(new URL(databaseUrl).hostname)) {
    throw new Error("Test login is only available with a local server and local database");
  }
  const digits = phone.replace(/\D/g, "");
  const normalized = digits.length === 10 ? `91${digits}` : digits;
  const admins = (read("ADMIN_PHONES") ?? "").split(/[,\s]+/).map((p) => p.replace(/\D/g, "")).map((p) => p.length === 10 ? `91${p}` : p);
  let user = await db.user.findUnique({ where: { phone: normalized } });
  if (!user) {
    user = await db.user.create({
      data: { phone: normalized, name: name || null, role: admins.includes(normalized) ? "ADMIN" : "CUSTOMER" },
    });
  }
  if (user.status !== "ACTIVE") throw new Error(`Test account ${normalized} is blocked`);
  const session = await db.session.create({ data: { userId: user.id, expiresAt: new Date(Date.now() + 3600_000) } });
  const secret = read("SESSION_SECRET") || "dev-only-session-secret-change-me-0123456789";
  const token = await new SignJWT({ sid: session.id, uid: user.id, role: user.role })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(secret));
  const home = { CUSTOMER: "/", VENDOR: "/vendor", DELIVERY: "/delivery", SUBADMIN: "/subadmin", ADMIN: "/admin" };
  return { cookie: `gz_session=${token}`, user: { ok: true, id: user.id, role: user.role, redirect: home[user.role] } };
}
