import { z } from "zod";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/auth/session";
import { LOC_COOKIE, parseLocation } from "@/lib/location";
import { buildQuote } from "@/server/services/quote";
import { handle, limitByIp } from "@/server/http";

const schema = z.object({
  shopId: z.string().min(1),
  items: z.array(z.object({ variantId: z.string(), qty: z.number().int().min(1).max(50) })).max(100),
  couponCode: z.string().max(30).optional().nullable(),
  addressId: z.string().optional().nullable(),
  lat: z.number().min(-90).max(90).optional().nullable(),
  lng: z.number().min(-180).max(180).optional().nullable(),
  usePromoCredit: z.boolean().optional(),
});

/** Server-side cart pricing: the browser cart is only a list of variant ids and quantities. */
export async function POST(req: Request) {
  return handle(async () => {
    await limitByIp("quote", 120, 60_000);
    const body = schema.parse(await req.json());
    const user = await getCurrentUser();
    let drop: { lat: number; lng: number } | null = null;
    if (body.addressId && user) {
      const a = await db.address.findFirst({ where: { id: body.addressId, userId: user.id, deletedAt: null } });
      if (a) drop = { lat: a.lat, lng: a.lng };
    }
    if (!drop && body.lat != null && body.lng != null) drop = { lat: body.lat, lng: body.lng };
    if (!drop) drop = parseLocation((await cookies()).get(LOC_COOKIE)?.value);
    const quote = await buildQuote({
      shopId: body.shopId,
      items: body.items,
      drop,
      couponCode: body.couponCode,
      customerId: user?.id,
      usePromoCredit: body.usePromoCredit,
    });
    if (!quote) return Response.json({ error: "Shop not found" }, { status: 404 });
    // Commission/vendor payable are internal figures; never sent to customers.
    const { commissionPaise: _c, vendorPayablePaise: _v, ...pub } = quote;
    void _c;
    void _v;
    return { ...pub, shop: { ...pub.shop, commissionBps: undefined } };
  });
}
