import { z } from "zod";
import { db } from "@/lib/db";
import { assertRole } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { handle } from "@/server/http";

/** Re-opens checkout for an unpaid order (Razorpay allows several attempts per gateway order). */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await assertRole(["CUSTOMER", "ADMIN", "SUBADMIN", "VENDOR", "DELIVERY"]);
    const { orderId } = z.object({ orderId: z.string() }).parse(await req.json());
    const order = await db.order.findFirst({
      where: { id: orderId, customerId: user.id, status: { in: ["PENDING_PAYMENT", "PAYMENT_FAILED"] } },
      include: { payments: { where: { gatewayOrderId: { not: null } }, orderBy: { createdAt: "desc" }, take: 1 } },
    });
    const p = order?.payments[0];
    if (!order || !p?.gatewayOrderId) return Response.json({ error: "Not payable" }, { status: 409 });
    return {
      orderNo: order.orderNo,
      checkout: {
        provider: p.provider,
        keyId: env.razorpayKeyId || undefined,
        gatewayOrderId: p.gatewayOrderId,
        amountPaise: p.amountPaise,
        prefill: { contact: `+${user.phone}`, name: user.name ?? undefined },
      },
    };
  });
}
