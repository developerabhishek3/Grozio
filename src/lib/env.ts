import "server-only";
import fs from "node:fs";
import path from "node:path";
import { normalizeIndianMobile } from "@/lib/phone";

function required(name: string, fallbackForDev?: string): string {
  const v = process.env[name];
  if (v) return v;
  if (process.env.NODE_ENV !== "production" && fallbackForDev !== undefined) return fallbackForDev;
  throw new Error(`Missing required environment variable ${name}`);
}

/** Accepts 98765…, 9198765…, +91-98765… — always stored/compared as 91XXXXXXXXXX. */
function parseAdminPhones(raw: string): string[] {
  const out = new Set<string>();
  for (const part of raw.split(/[,\s]+/)) {
    const n = normalizeIndianMobile(part);
    if (n) out.add(n);
  }
  return [...out];
}

/**
 * Next.js does not override env vars already set in the parent shell. A stale
 * `ADMIN_PHONES=…` in the terminal would ignore `.env`. Merge shell + .env file
 * so local `.env` phones are never silently dropped in development.
 */
function loadAdminPhones(): string[] {
  const fromEnv = parseAdminPhones(process.env.ADMIN_PHONES ?? "");
  if (process.env.NODE_ENV === "production") return fromEnv;
  try {
    const file = path.join(process.cwd(), ".env");
    if (!fs.existsSync(file)) return fromEnv;
    const match = fs.readFileSync(file, "utf8").match(/^ADMIN_PHONES=(.*)$/m);
    if (!match) return fromEnv;
    const raw = match[1]!.trim().replace(/^["']|["']$/g, "");
    return [...new Set([...fromEnv, ...parseAdminPhones(raw)])];
  } catch {
    return fromEnv;
  }
}

/** Hosted staging only — never set on the real live store. Enables mock payments. */
const allowTestProviders = process.env.ALLOW_TEST_PROVIDERS === "true";
const isProd = process.env.NODE_ENV === "production";

export const env = {
  isProd,
  /** True for local dev or an intentional test deploy (`ALLOW_TEST_PROVIDERS=true`). */
  testMode: !isProd || allowTestProviders,
  allowTestProviders,
  appUrl: process.env.APP_URL ?? process.env.RENDER_EXTERNAL_URL ?? "http://localhost:3000",
  databaseUrl: required("DATABASE_URL"),
  sessionSecret: required("SESSION_SECRET", "dev-only-session-secret-change-me-0123456789"),
  cronSecret: process.env.CRON_SECRET ?? (isProd && !allowTestProviders ? "" : "dev-cron"),
  adminPhones: loadAdminPhones(),

  // Payments: "razorpay" when live; "mock" only in testMode.
  paymentProvider: (process.env.PAYMENT_PROVIDER ?? "mock") as "razorpay" | "mock",
  razorpayKeyId: process.env.RAZORPAY_KEY_ID ?? "",
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET ?? "",
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET ?? "",

  // Login OTP is always sent as a real SMS.
  smsProvider: (process.env.SMS_PROVIDER ?? "firebase") as "firebase" | "msg91" | "console",
  firebaseApiKey: process.env.FIREBASE_API_KEY ?? "",
  firebaseProjectId: process.env.FIREBASE_PROJECT_ID ?? "",
  firebaseAppId: process.env.FIREBASE_APP_ID ?? "",
  firebaseAuthDomain: process.env.FIREBASE_AUTH_DOMAIN ?? "",
  /** Firebase Admin SDK service account JSON (raw or base64) — required to send FCM to the native app. */
  firebaseServiceAccountJson: process.env.FIREBASE_SERVICE_ACCOUNT_JSON ?? "",
  msg91AuthKey: process.env.MSG91_AUTH_KEY ?? "",
  /** MSG91 OTP section template id (must contain ##OTP##). */
  msg91OtpTemplateId: process.env.MSG91_OTP_TEMPLATE_ID ?? "",
  /** Flow template for vendor/admin alerts (one body variable). */
  msg91AlertTemplateId: process.env.MSG91_ALERT_TEMPLATE_ID ?? "",
  /** Set true / "1" for Hindi (or other non-English) OTP DLT templates. */
  msg91OtpUnicode: process.env.MSG91_OTP_UNICODE === "1" || process.env.MSG91_OTP_UNICODE === "true",

  // WhatsApp Business Cloud API (Meta) — optional.
  waPhoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID ?? "",
  waAccessToken: process.env.WHATSAPP_ACCESS_TOKEN ?? "",
  waTemplateLang: process.env.WHATSAPP_TEMPLATE_LANG ?? "en",
};

export function onlinePaymentsConfigured() {
  if (env.paymentProvider === "razorpay") return Boolean(env.razorpayKeyId && env.razorpayKeySecret);
  return env.testMode; // mock gateway is for local + staging test deploys only
}
