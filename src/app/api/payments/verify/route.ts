import { z } from "zod";
import { db } from "@/lib/db";
import { assertRole } from "@/lib/auth/session";
import { fetchGatewayPayment, captureGatewayPayment, verifyCheckoutSignature } from "@/server/payments/gateway";
import { confirmCapturedPayment, markPaymentFailed } from "@/server/services/payments";
import { handle } from "@/server/http";

const schema = z.object({
  razorpay_order_id: z.string(),
  razorpay_payment_id: z.string(),
  razorpay_signature: z.string(),
});

/**
 * Called by the checkout page after Razorpay's handler fires. The browser result is never
 * trusted on its own: we verify the HMAC signature AND fetch the payment from Razorpay.
 * The webhook path confirms the same payment independently; both are idempotent.
 */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await assertRole(["CUSTOMER", "ADMIN", "SUBADMIN", "VENDOR", "DELIVERY"]);
    const body = schema.parse(await req.json());
    const payment = await db.payment.findUnique({ where: { gatewayOrderId: body.razorpay_order_id }, include: { order: true } });
    if (!payment || payment.order.customerId !== user.id) return Response.json({ error: "Not found" }, { status: 404 });

    if (!verifyCheckoutSignature(body.razorpay_order_id, body.razorpay_payment_id, body.razorpay_signature)) {
      await db.paymentEvent.create({ data: { paymentId: payment.id, type: "signature_invalid", source: "verify", payload: body } });
      return Response.json({ error: "Payment verification failed" }, { status: 400 });
    }

    let gp = await fetchGatewayPayment(body.razorpay_payment_id);
    if (gp.order_id !== body.razorpay_order_id) return Response.json({ error: "Payment/order mismatch" }, { status: 400 });
    if (gp.status === "authorized") gp = await captureGatewayPayment(gp.id, gp.amount);

    if (gp.status === "captured") {
      const r = await confirmCapturedPayment({
        gatewayOrderId: gp.order_id,
        gatewayPaymentId: gp.id,
        amountPaise: gp.amount,
        method: gp.method,
        feePaise: gp.fee,
        source: "verify",
        raw: gp,
      });
      return { ok: true, orderId: payment.orderId, outcome: r.outcome };
    }
    if (gp.status === "failed") {
      await markPaymentFailed(gp.order_id, { gatewayPaymentId: gp.id, code: gp.error_code ?? undefined, description: gp.error_description ?? undefined, source: "verify", raw: gp });
      return Response.json({ error: "Payment failed", orderId: payment.orderId }, { status: 402 });
    }
    // Still pending at the bank — webhook/reconciliation will finish it.
    return { ok: true, orderId: payment.orderId, outcome: "pending" };
  });
}
