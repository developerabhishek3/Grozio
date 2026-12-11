import { NextResponse } from "next/server";
import { z } from "zod";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { createSession } from "@/lib/auth/session";
import { normalizeIndianMobile } from "@/lib/phone";
import { getLang } from "@/lib/i18n/server";
import { makeT } from "@/lib/i18n";
import { env } from "@/lib/env";
import { verifyLoginOtp } from "@/server/otp";
import { handle, limitByIp } from "@/server/http";

const ROLE_HOME = { CUSTOMER: "/", VENDOR: "/vendor", DELIVERY: "/delivery", ADMIN: "/admin" } as const;

function safeNext(next: string | undefined) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : null;
}

export async function POST(req: Request) {
  return handle(async () => {
    await limitByIp("otp-verify", 20, 60_000);
    const lang = await getLang();
    const t = makeT(lang);
    const body = z
      .object({ phone: z.string().max(20), code: z.string().regex(/^\d{6}$/), name: z.string().max(80).optional(), next: z.string().max(300).optional(), ref: z.string().max(20).optional() })
      .parse(await req.json());
    const phone = normalizeIndianMobile(body.phone);
    if (!phone) return NextResponse.json({ error: t("auth.invalidPhone") }, { status: 400 });

    const result = await verifyLoginOtp(phone, body.code);
    if (result !== "ok") {
      const msg = result === "invalid" ? t("auth.invalidOtp") : result === "locked" ? t("auth.locked") : t("auth.expiredOtp");
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    let user = await db.user.findUnique({ where: { phone } });
    if (!user) {
      const referrer = body.ref ? await db.user.findUnique({ where: { referralCode: body.ref.toUpperCase() } }) : null;
      user = await db.user.create({
        data: {
          phone,
          name: body.name?.trim() || null,
          lang,
          role: env.adminPhones.includes(phone) ? "ADMIN" : "CUSTOMER",
          referralCode: randomBytes(4).toString("hex").toUpperCase(),
          referredById: referrer?.id,
        },
      });
    } else if (body.name && !user.name) {
      user = await db.user.update({ where: { id: user.id }, data: { name: body.name.trim() } });
    }
    if (user.status !== "ACTIVE") return NextResponse.json({ error: t("auth.blocked") }, { status: 403 });

    await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await createSession(user.id, user.role);
    return { ok: true, redirect: safeNext(body.next) ?? ROLE_HOME[user.role], needsName: !user.name };
  });
}
