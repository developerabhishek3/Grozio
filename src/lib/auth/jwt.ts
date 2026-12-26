// Edge-safe JWT helpers, shared by proxy.ts and server code.
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "gz_session";
export const SESSION_TTL_DAYS = 30;

export type Role = "CUSTOMER" | "VENDOR" | "DELIVERY" | "SUBADMIN" | "ADMIN";
export type SessionClaims = { sid: string; uid: string; role: Role };

function key() {
  const secret =
    process.env.SESSION_SECRET ??
    (process.env.NODE_ENV === "production" ? "" : "dev-only-session-secret-change-me-0123456789");
  if (!secret) throw new Error("SESSION_SECRET is not set");
  return new TextEncoder().encode(secret);
}

export async function signSession(claims: SessionClaims): Promise<string> {
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_DAYS}d`)
    .sign(key());
}

export async function verifySession(token: string | undefined): Promise<SessionClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    if (typeof payload.sid !== "string" || typeof payload.uid !== "string" || typeof payload.role !== "string")
      return null;
    return { sid: payload.sid, uid: payload.uid, role: payload.role as Role };
  } catch {
    return null;
  }
}
