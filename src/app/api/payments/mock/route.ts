import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertRole } from "@/lib/auth/session";
import { isMock } from "@/server/payments/gateway";
import { confirmCapturedPayment, markPaymentFailed } from "@/server/services/payments";
import { handle } from "@/server/http";

/** Test-mode stand-in for the gateway. Disabled when live (no ALLOW_TEST_PROVIDERS). */
export async function POST(req: Request) {
  return handle(async () => {
    if (!isMock()) return Response.json({ error: "Not available" }, { status: 404 });
    const user = await assertRole(["CUSTOMER", "ADMIN", "SUBADMIN", "VENDOR", "DELIVERY"]);
    const body = z.object({ gatewayOrderId: z.string().startsWith("mock_order_"), outcome: z.enum(["success", "failure"]) }).parse(await req.json());
    const payment = await db.payment.findUnique({ where: { gatewayOrderId: body.gatewayOrderId }, include: { order: true } });
    if (!payment || payment.order.customerId !== user.id) return Response.json({ error: "Not found" }, { status: 404 });
    const paymentId = `mock_pay_${randomBytes(8).toString("hex")}`;
    if (body.outcome === "failure") {
      await markPaymentFailed(body.gatewayOrderId, { gatewayPaymentId: paymentId, code: "BAD_REQUEST_ERROR", description: "Simulated failure", source: "mock" });
      return Response.json({ error: "Payment failed", orderId: payment.orderId }, { status: 402 });
    }
    const r = await confirmCapturedPayment({ gatewayOrderId: body.gatewayOrderId, gatewayPaymentId: paymentId, amountPaise: payment.amountPaise, method: "upi", source: "mock", raw: { simulated: true } });
    return { ok: true, orderId: payment.orderId, outcome: r.outcome };
  });
}
