import { NextResponse } from "next/server";
import { z } from "zod";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { createSession } from "@/lib/auth/session";
import { normalizeIndianMobile } from "@/lib/phone";
import { getLang } from "@/lib/i18n/server";
import { makeT } from "@/lib/i18n";
import { env } from "@/lib/env";
import { fixedOtpAllowed, isLocalDevOtp } from "@/lib/local-otp";
import { applyProdTestAccount } from "@/server/prod-test-accounts";
import { verifyLoginOtp } from "@/server/otp";
import { FirebaseUnavailableError, firebaseClientConfig } from "@/server/firebase-auth";
import { verifyFirebaseLogin } from "@/server/firebase-otp";
import { handle, limitByIp } from "@/server/http";
import { parseLoginName } from "@/lib/login-name";

const ROLE_HOME = { CUSTOMER: "/", VENDOR: "/vendor", DELIVERY: "/delivery", SUBADMIN: "/subadmin", ADMIN: "/admin" } as const;

function safeNext(next: string | undefined) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : null;
}

export async function POST(req: Request) {
  return handle(async () => {
    await limitByIp("otp-verify", 20, 60_000);
    const lang = await getLang();
    const t = makeT(lang);
    const body = z
      .object({ phone: z.string().max(20), code: z.string().regex(/^\d{6}$/).optional(), idToken: z.string().min(1).max(10000).optional(), challengeId: z.string().min(1).max(100).optional(), name: z.string().max(80).optional(), next: z.string().max(300).optional(), ref: z.string().max(20).optional() })
      .parse(await req.json());
    const phone = normalizeIndianMobile(body.phone);
    if (!phone) return NextResponse.json({ error: t("auth.invalidPhone") }, { status: 400 });

    const loginName = parseLoginName(body.name);
    const existing = await db.user.findUnique({ where: { phone }, select: { name: true } });
    // Check the name before the OTP is consumed, so a missing name does not burn the code.
    if ((!existing || !existing.name) && !loginName) {
      return NextResponse.json({ error: t("auth.nameRequired") }, { status: 400 });
    }

    let result: Awaited<ReturnType<typeof verifyLoginOtp>> = "invalid";
    if (fixedOtpAllowed(phone)) {
      result = isLocalDevOtp(body.code, phone) ? "ok" : "invalid";
    } else if (env.smsProvider === "firebase") {
      if (!firebaseClientConfig()) return NextResponse.json({ error: t("auth.smsNotConfigured") }, { status: 503 });
      if (body.idToken && body.challengeId) {
        try {
          result = await verifyFirebaseLogin(phone, body.challengeId, body.idToken);
        } catch (e) {
          if (e instanceof FirebaseUnavailableError) {
            return NextResponse.json({ error: t("common.error") }, { status: 503 });
          }
          throw e;
        }
      }
    } else if (env.smsProvider === "msg91" && body.code) {
      result = await verifyLoginOtp(phone, body.code);
    }
    if (result !== "ok") {
      const msg = result === "invalid" ? t("auth.invalidOtp") : result === "locked" ? t("auth.locked") : t("auth.expiredOtp");
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    const isAdminPhone = env.adminPhones.includes(phone);
    let user = await db.user.findUnique({ where: { phone } });
    if (!user) {
      if (!loginName) return NextResponse.json({ error: t("auth.nameRequired") }, { status: 400 });
      const referrer = body.ref ? await db.user.findUnique({ where: { referralCode: body.ref.toUpperCase() } }) : null;
      user = await db.user.create({
        data: {
          phone,
          name: loginName,
          lang,
          role: isAdminPhone ? "ADMIN" : "CUSTOMER",
          referralCode: randomBytes(4).toString("hex").toUpperCase(),
          referredById: referrer?.id,
          lastLoginAt: new Date(),
        },
      });
    } else {
      // Promote numbers listed in ADMIN_PHONES on every login (covers first signup as customer,
      // phone format mismatches in env, and re-deploys that add the owner later).
      user = await db.user.update({
        where: { id: user.id },
        data: {
          lastLoginAt: new Date(),
          ...(!user.name && loginName ? { name: loginName } : {}),
          ...(isAdminPhone && user.role !== "ADMIN" ? { role: "ADMIN" as const } : {}),
        },
      });
    }
    if (user.status !== "ACTIVE") return NextResponse.json({ error: t("auth.blocked") }, { status: 403 });
    user = await applyProdTestAccount(user);

    const token = await createSession(user.id, user.role);
    return {
      ok: true,
      token,
      user: { id: user.id, phone: user.phone, name: user.name, email: user.email, role: user.role },
      redirect: safeNext(body.next) ?? ROLE_HOME[user.role],
      needsName: !user.name,
    };
  });
}
