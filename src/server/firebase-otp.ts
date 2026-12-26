import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { firebaseClientConfig, verifyFirebasePhoneToken } from "./firebase-auth";
import type { SendOtpResult } from "./otp";

const TTL_MS = 5 * 60_000;
const PURPOSE = "login-firebase";
const USED_PURPOSE = "login-firebase-used";
const MAX_ATTEMPTS = 5;

/** Reserve a rate-limited login challenge before the browser asks Firebase to send an SMS. */
export async function startFirebaseLogin(phone: string, ip: string): Promise<SendOtpResult & { challengeId?: string }> {
  if (!firebaseClientConfig()) return { ok: false, error: "not_configured" };
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"otp-ip:" + ip}))`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"otp-phone:" + phone}))`;
    const now = new Date();
    const hourAgo = new Date(now.getTime() - 3600_000);
    const byPhone = await tx.otpCode.count({ where: { phone, createdAt: { gt: hourAgo } } });
    const byIp = await tx.otpCode.count({ where: { ip, createdAt: { gt: hourAgo } } });
    const last = await tx.otpCode.findFirst({ where: { phone }, orderBy: { createdAt: "desc" } });
    if (byPhone >= 5 || byIp >= 20) {
      return { ok: false as const, error: "rate_limited" as const, retryAfterSec: 3600 };
    }
    if (last && now.getTime() - last.createdAt.getTime() < 30_000) {
      return {
        ok: false as const,
        error: "cooldown" as const,
        retryAfterSec: Math.ceil((30_000 - (now.getTime() - last.createdAt.getTime())) / 1000),
      };
    }
    await tx.otpCode.updateMany({ where: { phone, consumedAt: null }, data: { consumedAt: now } });
    const row = await tx.otpCode.create({
      data: { phone, ip, purpose: PURPOSE, codeHash: randomBytes(32).toString("hex"), expiresAt: new Date(now.getTime() + TTL_MS) },
    });
    return { ok: true as const, challengeId: row.id };
  });
}

export async function verifyFirebaseLogin(
  phone: string,
  challengeId: string,
  idToken: string,
): Promise<"ok" | "invalid" | "expired" | "locked"> {
  if (!firebaseClientConfig()) return "invalid";
  const verified = await verifyFirebasePhoneToken(idToken);

  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"otp-phone:" + phone}))`;
    const now = new Date();
    const challenge = await tx.otpCode.findFirst({
      where: { id: challengeId, phone, purpose: PURPOSE, consumedAt: null },
    });
    if (!challenge || challenge.expiresAt <= now) return "expired";
    if (challenge.attempts >= MAX_ATTEMPTS) return "locked";

    const fresh =
      verified &&
      verified.phone === phone &&
      // Allow a small clock difference between this server and Google.
      verified.authTime >= Math.floor(challenge.createdAt.getTime() / 1000) - 5 &&
      now.getTime() - verified.authTime * 1000 <= TTL_MS + 5000;

    const identity = verified
      ? createHash("sha256").update(`firebase:${verified.uid}:${verified.authTime}`).digest("hex")
      : "";
    const reused = fresh
      ? await tx.otpCode.findFirst({ where: { phone, purpose: USED_PURPOSE, codeHash: identity } })
      : null;

    if (!fresh || reused) {
      const updated = await tx.otpCode.update({ where: { id: challenge.id }, data: { attempts: { increment: 1 } } });
      return updated.attempts >= MAX_ATTEMPTS ? "locked" : "invalid";
    }

    const consumed = await tx.otpCode.updateMany({
      where: { id: challenge.id, consumedAt: null, expiresAt: { gt: now } },
      data: { consumedAt: now, purpose: USED_PURPOSE, codeHash: identity },
    });
    return consumed.count === 1 ? "ok" : "expired";
  });
}
