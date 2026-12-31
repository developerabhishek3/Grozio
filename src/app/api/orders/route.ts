import { z } from "zod";
import { assertRole } from "@/lib/auth/session";
import { rateLimit } from "@/lib/rate-limit";
import { placeOrder, OrderError } from "@/server/services/orders";
import { handle } from "@/server/http";

const schema = z.object({
  shopId: z.string().min(1),
  items: z.array(z.object({ variantId: z.string(), qty: z.number().int().min(1).max(50) })).min(1).max(100),
  addressId: z.string().min(1),
  paymentMethod: z.enum(["ONLINE", "COD"]),
  couponCode: z.string().max(30).optional().nullable(),
  usePromoCredit: z.boolean().optional(),
  instructions: z.string().max(300).optional().nullable(),
  idempotencyKey: z.string().min(16).max(64),
});

export async function POST(req: Request) {
  return handle(async () => {
    const user = await assertRole(["CUSTOMER", "ADMIN", "SUBADMIN", "VENDOR", "DELIVERY"]);
    if (!rateLimit(`order:${user.id}`, 10, 60_000).ok) throw new OrderError("rate_limited");
    const body = schema.parse(await req.json());
    if (body.paymentMethod !== "COD") throw new OrderError("cod_only");

    const result = await placeOrder(user.id, body);
    return { ...result, checkout: null };
  });
}
