import "server-only";
import { db } from "@/lib/db";
import { env } from "@/lib/env";

export type FcmPayload = {
  title: string;
  body: string;
  link?: string;
  tag?: string;
};

let adminApp: import("firebase-admin/app").App | null = null;
let initFailed = false;

function parseServiceAccount(): Record<string, unknown> | null {
  const raw = env.firebaseServiceAccountJson?.trim();
  if (!raw) return null;
  try {
    const json = raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    console.error("[fcm] FIREBASE_SERVICE_ACCOUNT_JSON is invalid JSON");
    return null;
  }
}

async function messaging() {
  if (initFailed) return null;
  const sa = parseServiceAccount();
  if (!sa) return null;
  try {
    const { cert, getApps, initializeApp } = await import("firebase-admin/app");
    const { getMessaging } = await import("firebase-admin/messaging");
    if (!getApps().length) {
      adminApp = initializeApp({ credential: cert(sa as import("firebase-admin").ServiceAccount) });
    }
    return getMessaging(adminApp ?? getApps()[0]);
  } catch (e) {
    initFailed = true;
    console.error("[fcm] firebase-admin init failed", e);
    return null;
  }
}

export function fcmConfigured() {
  return Boolean(env.firebaseServiceAccountJson?.trim());
}

/** Sends high-priority FCM to active sessions for these users. Never throws. */
export async function sendFcmToUsers(
  messages: { userId: string; payload: FcmPayload }[],
): Promise<number> {
  try {
    if (!messages.length) return 0;
    const msg = await messaging();
    if (!msg) return 0;

    const userIds = [...new Set(messages.map((m) => m.userId))];
    const devices = await db.mobilePushToken.findMany({
      where: {
        userId: { in: userIds },
        session: { revokedAt: null },
        user: { status: "ACTIVE" },
      },
      select: { id: true, token: true, userId: true },
    });
    if (!devices.length) return 0;

    const byUser = new Map(messages.map((m) => [m.userId, m.payload]));
    let sent = 0;
    const stale: string[] = [];

    await Promise.all(
      devices.map(async (d) => {
        const payload = byUser.get(d.userId);
        if (!payload) return;
        try {
          await msg.send({
            token: d.token,
            notification: { title: payload.title, body: payload.body },
            data: {
              link: payload.link ?? "/",
              tag: payload.tag ?? "",
            },
            android: { priority: "high", notification: { channelId: "orders" } },
          });
          sent++;
        } catch (e) {
          const code = (e as { code?: string }).code;
          if (code === "messaging/registration-token-not-registered" || code === "messaging/invalid-registration-token") {
            stale.push(d.id);
          } else {
            console.error("[fcm] send failed", code ?? (e as Error).message);
          }
        }
      }),
    );

    if (stale.length) await db.mobilePushToken.deleteMany({ where: { id: { in: stale } } });
    return sent;
  } catch (e) {
    console.error("[fcm] batch failed", e);
    return 0;
  }
}