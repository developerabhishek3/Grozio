import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { sendOtpSms } from "./messaging";

const OTP_TTL_MS = 5 * 60_000;
const MAX_VERIFY_ATTEMPTS = 5;
const MAX_SENDS_PER_PHONE_PER_HOUR = 5;
const MAX_SENDS_PER_IP_PER_HOUR = 20;
const RESEND_COOLDOWN_MS = 30_000;

function hashOtp(phone: string, code: string) {
  return createHmac("sha256", env.sessionSecret).update(`${phone}:${code}`).digest("hex");
}

export type SendOtpResult =
  | { ok: true; devCode?: string }
  | { ok: false; error: "rate_limited" | "cooldown" | "sms_failed"; retryAfterSec?: number };

export async function sendLoginOtp(phone: string, ip: string): Promise<SendOtpResult> {
  const hourAgo = new Date(Date.now() - 3600_000);
  const [byPhone, byIp, last] = await Promise.all([
    db.otpCode.count({ where: { phone, createdAt: { gt: hourAgo } } }),
    db.otpCode.count({ where: { ip, createdAt: { gt: hourAgo } } }),
    db.otpCode.findFirst({ where: { phone }, orderBy: { createdAt: "desc" } }),
  ]);
  if (byPhone >= MAX_SENDS_PER_PHONE_PER_HOUR || byIp >= MAX_SENDS_PER_IP_PER_HOUR) {
    return { ok: false, error: "rate_limited", retryAfterSec: 3600 };
  }
  if (last && Date.now() - last.createdAt.getTime() < RESEND_COOLDOWN_MS) {
    return {
      ok: false,
      error: "cooldown",
      retryAfterSec: Math.ceil((RESEND_COOLDOWN_MS - (Date.now() - last.createdAt.getTime())) / 1000),
    };
  }

  const code = String(randomInt(100000, 1000000));
  const row = await db.otpCode.create({
    data: { phone, ip, codeHash: hashOtp(phone, code), expiresAt: new Date(Date.now() + OTP_TTL_MS) },
  });
  const sent = await sendOtpSms(phone, code);
  if (!sent) {
    // Don't leave a usable code if SMS never went out.
    await db.otpCode.delete({ where: { id: row.id } }).catch(() => {});
    return { ok: false, error: "sms_failed" };
  }
  // Echo OTP to the browser only in local/staging test mode with console SMS.
  const exposeDevCode = env.testMode && env.smsProvider === "console";
  return { ok: true, devCode: exposeDevCode ? code : undefined };
}

export async function verifyLoginOtp(phone: string, code: string): Promise<"ok" | "invalid" | "expired" | "locked"> {
  const otp = await db.otpCode.findFirst({
    where: { phone, consumedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (!otp || otp.expiresAt < new Date()) return "expired";
  if (otp.attempts >= MAX_VERIFY_ATTEMPTS) return "locked";

  const expected = Buffer.from(otp.codeHash, "hex");
  const actual = Buffer.from(hashOtp(phone, code.trim()), "hex");
  const match = expected.length === actual.length && timingSafeEqual(expected, actual);

  if (!match) {
    await db.otpCode.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    return otp.attempts + 1 >= MAX_VERIFY_ATTEMPTS ? "locked" : "invalid";
  }
  // Conditional update so a code can only be consumed once even under concurrent requests.
  const consumed = await db.otpCode.updateMany({
    where: { id: otp.id, consumedAt: null },
    data: { consumedAt: new Date() },
  });
  return consumed.count === 1 ? "ok" : "expired";
}
