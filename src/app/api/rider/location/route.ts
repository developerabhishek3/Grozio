import { z } from "zod";
import { assertRole } from "@/lib/auth/session";
import { rateLimit } from "@/lib/rate-limit";
import { recordLocation } from "@/server/services/delivery";
import { handle } from "@/server/http";

export async function POST(req: Request) {
  return handle(async () => {
    const user = await assertRole("DELIVERY");
    if (!rateLimit(`loc:${user.id}`, 12, 60_000).ok) return { ok: true, throttled: true };
    const b = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), accuracy: z.number().optional() }).parse(await req.json());
    await recordLocation(user.id, b.lat, b.lng, b.accuracy);
    return { ok: true };
  });
}
