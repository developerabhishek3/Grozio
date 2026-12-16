import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp } from "@/lib/auth/session";
import { normalizeIndianMobile } from "@/lib/phone";
import { getLang } from "@/lib/i18n/server";
import { makeT } from "@/lib/i18n";
import { env } from "@/lib/env";
import { smsOtpConfigured } from "@/server/messaging";
import { sendLoginOtp } from "@/server/otp";
import { handle, limitByIp } from "@/server/http";

export async function POST(req: Request) {
  return handle(async () => {
    await limitByIp("otp-send", 10, 60_000);
    const t = makeT(await getLang());
    const { phone } = z.object({ phone: z.string().max(20) }).parse(await req.json());
    const normalized = normalizeIndianMobile(phone);
    if (!normalized) return NextResponse.json({ error: t("auth.invalidPhone") }, { status: 400 });

    // Live MSG91 mode without keys → clear error (don't pretend console worked).
    if (env.smsProvider === "msg91" && !smsOtpConfigured()) {
      return NextResponse.json({ error: t("auth.smsNotConfigured") }, { status: 503 });
    }

    const r = await sendLoginOtp(normalized, await clientIp());
    if (!r.ok) {
      const status = r.error === "sms_failed" ? 502 : 429;
      const msg =
        r.error === "sms_failed"
          ? t("auth.smsFailed")
          : r.error === "cooldown"
            ? t("auth.resendIn", { s: r.retryAfterSec ?? 30 })
            : t("auth.rateLimited");
      return NextResponse.json({ error: msg, retryAfterSec: r.retryAfterSec }, { status });
    }
    return { ok: true, phone: normalized, devCode: r.devCode };
  });
}
