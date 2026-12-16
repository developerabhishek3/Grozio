import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { smsOtpConfigured } from "@/server/messaging";

export const dynamic = "force-dynamic";

/** For uptime monitoring. */
export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    return Response.json({
      ok: true,
      db: "up",
      sms: env.smsProvider,
      smsOtpReady: env.smsProvider === "console" || smsOtpConfigured(),
      at: new Date().toISOString(),
    });
  } catch {
    return Response.json({ ok: false, db: "down" }, { status: 503 });
  }
}
