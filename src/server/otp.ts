import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { sendOtpSms, smsOtpConfigured } from "./messaging";

const OTP_TTL_MS = 5 * 60_000;
const MAX_VERIFY_ATTEMPTS = 5;
const MAX_SENDS_PER_PHONE_PER_HOUR = 5;
const MAX_SENDS_PER_IP_PER_HOUR = 20;
const RESEND_COOLDOWN_MS = 30_000;
// Separate from legacy on-screen test codes, which can no longer be used to log in.
const SMS_PURPOSE = "login-sms";
const PENDING_PURPOSE = "login-sms-pending";

function hashOtp(phone: string, code: string) {
  return createHmac("sha256", env.sessionSecret).update(`${SMS_PURPOSE}:${phone}:${code}`).digest("hex");
}

export type SendOtpResult =
  | { ok: true }
  | { ok: false; error: "rate_limited" | "cooldown" | "sms_failed" | "not_configured"; retryAfterSec?: number };

export async function sendLoginOtp(phone: string, ip: string): Promise<SendOtpResult> {
  if (!smsOtpConfigured()) return { ok: false, error: "not_configured" };
  const code = String(randomInt(100000, 1000000));

  const created = await db.$transaction(async (tx) => {
    // Serialize requests for the same phone and IP to enforce sending limits.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"otp-ip:" + ip}))`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"otp-phone:" + phone}))`;
    const now = new Date();
    const hourAgo = new Date(now.getTime() - 3600_000);
    const byPhone = await tx.otpCode.count({ where: { phone, createdAt: { gt: hourAgo } } });
    const byIp = await tx.otpCode.count({ where: { ip, createdAt: { gt: hourAgo } } });
    const last = await tx.otpCode.findFirst({ where: { phone }, orderBy: { createdAt: "desc" } });
    if (byPhone >= MAX_SENDS_PER_PHONE_PER_HOUR || byIp >= MAX_SENDS_PER_IP_PER_HOUR) {
      return { error: "rate_limited" as const, retryAfterSec: 3600 };
    }
    if (last && now.getTime() - last.createdAt.getTime() < RESEND_COOLDOWN_MS) {
      return {
        error: "cooldown" as const,
        retryAfterSec: Math.ceil((RESEND_COOLDOWN_MS - (now.getTime() - last.createdAt.getTime())) / 1000),
      };
    }
    const row = await tx.otpCode.create({
      data: { phone, ip, purpose: PENDING_PURPOSE, codeHash: hashOtp(phone, code), expiresAt: new Date(now.getTime() + OTP_TTL_MS) },
    });
    return { id: row.id };
  });
  if (!created.id) return { ok: false, error: created.error!, retryAfterSec: created.retryAfterSec };

  let sent = false;
  try {
    sent = await sendOtpSms(phone, code);
  } catch {
    sent = false;
  }
  if (!sent) {
    // Retain the failed attempt for rate limiting, but make its code unusable.
    await db.otpCode.update({ where: { id: created.id }, data: { consumedAt: new Date() } });
    return { ok: false, error: "sms_failed" };
  }

  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"otp-phone:" + phone}))`;
    const now = new Date();
    await tx.otpCode.updateMany({
      where: { phone, consumedAt: null, id: { not: created.id } },
      data: { consumedAt: now },
    });
    await tx.otpCode.update({
      where: { id: created.id },
      data: { purpose: SMS_PURPOSE, expiresAt: new Date(now.getTime() + OTP_TTL_MS) },
    });
  });
  return { ok: true };
}

export async function verifyLoginOtp(phone: string, code: string): Promise<"ok" | "invalid" | "expired" | "locked"> {
  const otp = await db.otpCode.findFirst({
    where: { phone, purpose: SMS_PURPOSE, consumedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (!otp || otp.expiresAt <= new Date()) return "expired";
  if (otp.attempts >= MAX_VERIFY_ATTEMPTS) return "locked";

  // Reserve an attempt atomically so parallel requests cannot exceed the limit.
  const attempt = await db.otpCode.updateMany({
    where: { id: otp.id, consumedAt: null, attempts: { lt: MAX_VERIFY_ATTEMPTS }, expiresAt: { gt: new Date() } },
    data: { attempts: { increment: 1 } },
  });
  if (attempt.count !== 1) {
    const current = await db.otpCode.findUnique({ where: { id: otp.id } });
    return current && !current.consumedAt && current.attempts >= MAX_VERIFY_ATTEMPTS ? "locked" : "expired";
  }

  const expected = Buffer.from(otp.codeHash, "hex");
  const actual = Buffer.from(hashOtp(phone, code.trim()), "hex");
  const match = expected.length === actual.length && timingSafeEqual(expected, actual);

  if (!match) {
    const current = await db.otpCode.findUnique({ where: { id: otp.id } });
    return current && current.attempts >= MAX_VERIFY_ATTEMPTS ? "locked" : "invalid";
  }
  // Conditional update so a code can only be consumed once even under concurrent requests.
  const consumed = await db.otpCode.updateMany({
    where: { id: otp.id, consumedAt: null, expiresAt: { gt: new Date() } },
    data: { consumedAt: new Date() },
  });
  return consumed.count === 1 ? "ok" : "expired";
}
