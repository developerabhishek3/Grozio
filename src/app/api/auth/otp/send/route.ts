import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp } from "@/lib/auth/session";
import { normalizeIndianMobile } from "@/lib/phone";
import { getLang } from "@/lib/i18n/server";
import { makeT } from "@/lib/i18n";
import { smsOtpConfigured } from "@/server/messaging";
import { sendLoginOtp } from "@/server/otp";
import { env } from "@/lib/env";
import { fixedOtpAllowed } from "@/lib/local-otp";
import { firebaseClientConfig } from "@/server/firebase-auth";
import { startFirebaseLogin } from "@/server/firebase-otp";
import { handle, limitByIp } from "@/server/http";

export async function POST(req: Request) {
  return handle(async () => {
    await limitByIp("otp-send", 10, 60_000);
    const t = makeT(await getLang());
    const { phone } = z.object({ phone: z.string().max(20) }).parse(await req.json());
    const normalized = normalizeIndianMobile(phone);
    if (!normalized) return NextResponse.json({ error: t("auth.invalidPhone") }, { status: 400 });

    if (fixedOtpAllowed(normalized)) {
      return NextResponse.json(
        { ok: true, phone: normalized, expiresInSec: 300, provider: "local" },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    // Fail closed when real SMS delivery is not configured.
    if (!smsOtpConfigured()) {
      return NextResponse.json({ error: t("auth.smsNotConfigured") }, { status: 503 });
    }

    const ip = await clientIp();
    const r: Awaited<ReturnType<typeof startFirebaseLogin>> =
      env.smsProvider === "firebase" ? await startFirebaseLogin(normalized, ip) : await sendLoginOtp(normalized, ip);
    if (!r.ok) {
      const status = r.error === "not_configured" ? 503 : r.error === "sms_failed" ? 502 : 429;
      const msg =
        r.error === "not_configured"
          ? t("auth.smsNotConfigured")
          : r.error === "sms_failed"
          ? t("auth.smsFailed")
          : r.error === "cooldown"
            ? t("auth.resendIn", { s: r.retryAfterSec ?? 30 })
            : t("auth.rateLimited");
      return NextResponse.json({ error: msg, retryAfterSec: r.retryAfterSec }, { status });
    }
    const firebase = firebaseClientConfig();
    return NextResponse.json(
      {
        ok: true,
        phone: normalized,
        expiresInSec: 300,
        provider: env.smsProvider,
        ...(firebase ? { firebase, challengeId: r.challengeId } : {}),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  });
}
