import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { verifyWebhookSignature, type GatewayPayment } from "@/server/payments/gateway";
import { confirmCapturedPayment, markPaymentFailed } from "@/server/services/payments";
import { markRefundFailed, markRefundProcessed } from "@/server/services/refunds";

type RzpEvent = {
  event: string;
  payload: {
    payment?: { entity: GatewayPayment };
    refund?: { entity: { id: string; payment_id: string; amount: number; status: string } };
    order?: { entity: { id: string } };
  };
};

/**
 * Razorpay webhook. Authenticity: HMAC of the raw body. Idempotency: unique (provider, eventId),
 * so retried/duplicate deliveries are acknowledged without being processed twice.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyWebhookSignature(raw, req.headers.get("x-razorpay-signature"))) {
    return new Response("invalid signature", { status: 400 });
  }
  const event = JSON.parse(raw) as RzpEvent;
  const eventId = req.headers.get("x-razorpay-event-id") ?? createHash("sha256").update(raw).digest("hex");

  let record;
  try {
    record = await db.webhookEvent.create({ data: { provider: "razorpay", eventId, type: event.event, payload: event as unknown as Prisma.InputJsonValue } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      const prior = await db.webhookEvent.findUnique({ where: { provider_eventId: { provider: "razorpay", eventId } } });
      if (prior?.status === "PROCESSED" || prior?.status === "IGNORED") return Response.json({ ok: true, duplicate: true });
      record = prior!; // previous attempt errored — retry processing
    } else throw e;
  }

  try {
    const p = event.payload.payment?.entity;
    switch (event.event) {
      case "payment.captured":
      case "order.paid":
        if (p && p.status === "captured") {
          await confirmCapturedPayment({ gatewayOrderId: p.order_id, gatewayPaymentId: p.id, amountPaise: p.amount, method: p.method, feePaise: p.fee, source: "webhook", raw: p });
        }
        break;
      case "payment.failed":
        if (p) await markPaymentFailed(p.order_id, { gatewayPaymentId: p.id, code: p.error_code ?? undefined, description: p.error_description ?? undefined, source: "webhook", raw: p });
        break;
      case "refund.processed":
        if (event.payload.refund) await markRefundProcessed(event.payload.refund.entity.id);
        break;
      case "refund.failed":
        if (event.payload.refund) await markRefundFailed(event.payload.refund.entity.id, "Gateway reported refund failure");
        break;
      default:
        await db.webhookEvent.update({ where: { id: record.id }, data: { status: "IGNORED", processedAt: new Date() } });
        return Response.json({ ok: true, ignored: true });
    }
    await db.webhookEvent.update({ where: { id: record.id }, data: { status: "PROCESSED", processedAt: new Date(), error: null } });
    return Response.json({ ok: true });
  } catch (e) {
    console.error("[webhook] processing failed", e);
    await db.webhookEvent.update({ where: { id: record.id }, data: { status: "ERROR", error: (e as Error).message.slice(0, 500) } });
    return new Response("processing error", { status: 500 }); // Razorpay retries
  }
}
