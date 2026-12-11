import "server-only";

function required(name: string, fallbackForDev?: string): string {
  const v = process.env[name];
  if (v) return v;
  if (process.env.NODE_ENV !== "production" && fallbackForDev !== undefined) return fallbackForDev;
  throw new Error(`Missing required environment variable ${name}`);
}

/** Hosted staging only — never set on the real live store. Enables mock pay + on-screen OTP. */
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
  adminPhones: (process.env.ADMIN_PHONES ?? "").split(",").map((p) => p.trim()).filter(Boolean),

  // Payments: "razorpay" when live; "mock" only in testMode.
  paymentProvider: (process.env.PAYMENT_PROVIDER ?? "mock") as "razorpay" | "mock",
  razorpayKeyId: process.env.RAZORPAY_KEY_ID ?? "",
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET ?? "",
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET ?? "",

  // SMS OTP: "msg91" when live; "console" logs / exposes OTPs in testMode.
  smsProvider: (process.env.SMS_PROVIDER ?? "console") as "msg91" | "console",
  msg91AuthKey: process.env.MSG91_AUTH_KEY ?? "",
  msg91OtpTemplateId: process.env.MSG91_OTP_TEMPLATE_ID ?? "",
  msg91AlertTemplateId: process.env.MSG91_ALERT_TEMPLATE_ID ?? "",

  // WhatsApp Business Cloud API (Meta) — optional.
  waPhoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID ?? "",
  waAccessToken: process.env.WHATSAPP_ACCESS_TOKEN ?? "",
  waTemplateLang: process.env.WHATSAPP_TEMPLATE_LANG ?? "en",
};

export function onlinePaymentsConfigured() {
  if (env.paymentProvider === "razorpay") return Boolean(env.razorpayKeyId && env.razorpayKeySecret);
  return env.testMode; // mock gateway is for local + staging test deploys only
}
