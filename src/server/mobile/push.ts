import { AuthError, getCurrentUser } from "@/lib/auth/session";
import { pick } from "@/lib/i18n";
import { getT } from "@/lib/i18n/server";
import { rateLimit } from "@/lib/rate-limit";
import { db } from "@/lib/db";
import { fcmConfigured, sendFcmToUsers } from "@/server/fcm";

const TOKEN_RE = /^[a-zA-Z0-9_:-]{20,4096}$/;

export async function mobileRegisterPush(body: { token?: string; platform?: string }) {
  const user = await getCurrentUser();
  if (!user) return { error: "Please log in", status: 401 };
  if (!rateLimit(`mobile-push:${user.id}`, 20, 60_000).ok) throw new AuthError("Too many requests", 429);
  const token = String(body.token ?? "").trim();
  if (!TOKEN_RE.test(token)) return { error: "Invalid device token", status: 400 };
  const platform = body.platform === "ios" ? "ios" : "android";
  await db.mobilePushToken.upsert({
    where: { token },
    create: { userId: user.id, sessionId: user.sessionId, token, platform },
    update: { userId: user.id, sessionId: user.sessionId, platform },
  });
  return { ok: true as const, fcm: fcmConfigured() };
}

export async function mobileUnregisterPush(body: { token?: string }) {
  const user = await getCurrentUser();
  if (!user) return { error: "Please log in", status: 401 };
  const token = String(body.token ?? "").trim();
  if (token) {
    await db.mobilePushToken.deleteMany({ where: { token, userId: user.id } });
  } else {
    await db.mobilePushToken.deleteMany({ where: { userId: user.id, sessionId: user.sessionId } });
  }
  return { ok: true as const };
}

export async function mobileTestPush() {
  const user = await getCurrentUser();
  if (!user) return { error: "Please log in", status: 401 };
  if (!fcmConfigured()) return { error: "Server FCM not configured (FIREBASE_SERVICE_ACCOUNT_JSON)", status: 503 };
  const { lang } = await getT();
  const sent = await sendFcmToUsers([
    {
      userId: user.id,
      payload: {
        title: pick(lang, "DwaarTak alerts are on ✅", "द्वार तक अलर्ट चालू हैं ✅"),
        body: pick(
          lang,
          "If you see this, push notifications work on this device.",
          "अगर यह दिखा, तो इस फ़ोन पर पुश सूचनाएँ काम कर रही हैं।",
        ),
        link: "/",
        tag: "push-test",
      },
    },
  ]);
  return { ok: true as const, sent, registered: await db.mobilePushToken.count({ where: { userId: user.id } }) };
}