import { z } from "zod";
import { db } from "@/lib/db";
import { AuthError, assertRole } from "@/lib/auth/session";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { isPushEndpoint } from "@/lib/push-events";
import { rateLimit } from "@/lib/rate-limit";
import { handle } from "@/server/http";
import { pushPublicKey, pushToStaff } from "@/server/push";

const schema = z.object({
  subscription: z.object({
    endpoint: z.string().max(2000).refine(isPushEndpoint),
    keys: z.object({ p256dh: z.string().min(80).max(100), auth: z.string().min(16).max(40) }),
  }),
  /** Sends a confirmation notification when the user turns alerts on. */
  test: z.boolean().optional(),
});

export async function GET() {
  return handle(async () => {
    await assertRole(["ADMIN", "SUBADMIN"]);
    return { publicKey: pushPublicKey() };
  });
}

/** Saves this device for order alerts, or moves it to the current login. */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await assertRole(["ADMIN", "SUBADMIN"]);
    if (!rateLimit(`push:${user.id}`, 30, 60_000).ok) throw new AuthError("Too many requests", 429);
    const { subscription, test } = schema.parse(await req.json());
    const data = { userId: user.id, sessionId: user.sessionId, p256dh: subscription.keys.p256dh, auth: subscription.keys.auth };
    const known = await db.pushSubscription.count({ where: { endpoint: subscription.endpoint } });
    await db.pushSubscription.upsert({
      where: { endpoint: subscription.endpoint },
      create: { endpoint: subscription.endpoint, ...data },
      update: data,
    });
    const created = known === 0;
    if (!test) return { ok: true, created };

    const { lang } = await getT();
    const sent = await pushToStaff(
      [
        {
          userId: user.id,
          payload: {
            title: pick(lang, "Order alerts are on ✅", "ऑर्डर अलर्ट चालू हैं ✅"),
            body: pick(lang, "New orders will appear here even when DwaarTak is closed.", "द्वार तक बंद होने पर भी नए ऑर्डर यहाँ दिखेंगे।"),
            link: "/subadmin",
            tag: "alerts-on",
          },
        },
      ],
      subscription.endpoint,
    );
    return { ok: true, created, sent: sent > 0 };
  });
}
