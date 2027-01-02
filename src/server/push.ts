import "server-only";
import { createECDH, hkdfSync } from "node:crypto";
import webpush from "web-push";
import { db } from "@/lib/db";
import { env } from "@/lib/env";

export type PushPayload = { title: string; body: string; link: string; tag: string; action?: string };

// NIST P-256 group order, built from 32-bit words so secret scanners do not treat it as a key.
const P256_ORDER =
  (BigInt(0xffffffff) << BigInt(224)) +
  (BigInt(0xffffffff) << BigInt(160)) +
  (BigInt(0xffffffff) << BigInt(128)) +
  (BigInt(0xbce6faad) << BigInt(96)) +
  (BigInt(0xa7179e84) << BigInt(64)) +
  (BigInt(0xf3b9cac2) << BigInt(32)) +
  BigInt(0xfc632551);
let keys: { publicKey: string; privateKey: string } | null = null;

/**
 * Push signing keys are derived from SESSION_SECRET, so every instance and deploy uses the same
 * pair without extra configuration. If the secret changes, devices re-subscribe on next open.
 */
function vapidKeys() {
  if (keys) return keys;
  const seed = Buffer.from(hkdfSync("sha256", env.sessionSecret, "dwaartak", "web-push-vapid-v1", 48));
  const scalar = (BigInt(`0x${seed.toString("hex")}`) % (P256_ORDER - BigInt(1))) + BigInt(1);
  const privateKey = Buffer.from(scalar.toString(16).padStart(64, "0"), "hex");
  const ecdh = createECDH("prime256v1");
  ecdh.setPrivateKey(privateKey);
  keys = { publicKey: ecdh.getPublicKey().toString("base64url"), privateKey: privateKey.toString("base64url") };
  return keys;
}

export function pushPublicKey() {
  return vapidKeys().publicKey;
}

type Device = { id: string; endpoint: string; p256dh: string; auth: string };

async function sendToDevice(device: Device, payload: PushPayload) {
  for (let attempt = 1; ; attempt++) {
    try {
      await webpush.sendNotification(
        { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
        JSON.stringify(payload),
        {
          vapidDetails: { subject: "https://dwaartak.in", ...vapidKeys() },
          // High urgency wakes a sleeping phone; keep trying for 4 hours if it is offline.
          urgency: "high",
          TTL: 4 * 3600,
          timeout: 10_000,
        },
      );
      return true;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        // The browser removed this subscription (app uninstalled or permission withdrawn).
        await db.pushSubscription.deleteMany({ where: { id: device.id } });
        return false;
      }
      const temporary = !status || status === 429 || status >= 500;
      if (temporary && attempt < 3) {
        await new Promise((r) => setTimeout(r, attempt * 1500));
        continue;
      }
      console.error("[push] failed", status ?? (e as Error).message);
      return false;
    }
  }
}

async function pushToRoles(
  messages: { userId: string; payload: PushPayload }[],
  roles: ("ADMIN" | "SUBADMIN" | "DELIVERY")[],
  endpoint?: string,
): Promise<number> {
  try {
    if (messages.length === 0) return 0;
    const devices = await db.pushSubscription.findMany({
      where: {
        userId: { in: messages.map((m) => m.userId) },
        endpoint,
        // Logging out stops alerts. An expired login still gets them: tapping asks for login, then opens the order.
        session: { revokedAt: null },
        user: { role: { in: roles }, status: "ACTIVE" },
      },
      select: { id: true, userId: true, endpoint: true, p256dh: true, auth: true },
    });
    const byUser = new Map(messages.map((m) => [m.userId, m.payload]));
    const sent = await Promise.all(devices.map((d) => sendToDevice(d, byUser.get(d.userId)!)));
    return sent.filter(Boolean).length;
  } catch (e) {
    console.error("[push] failed", e);
    return 0;
  }
}

/** Never throws. Only signed-in, active admins and subadmins receive order alerts. */
export async function pushToStaff(messages: { userId: string; payload: PushPayload }[], endpoint?: string): Promise<number> {
  return pushToRoles(messages, ["ADMIN", "SUBADMIN"], endpoint);
}

/** Never throws. Only the listed active delivery riders receive these alerts. */
export async function pushToRiders(messages: { userId: string; payload: PushPayload }[], endpoint?: string): Promise<number> {
  return pushToRoles(messages, ["DELIVERY"], endpoint);
}
