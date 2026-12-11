import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";

export type GatewayOrder = { id: string; amount: number; currency: string };
export type GatewayPayment = {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: "created" | "authorized" | "captured" | "refunded" | "failed";
  method?: string;
  fee?: number;
  error_code?: string | null;
  error_description?: string | null;
};
export type GatewayRefund = { id: string; payment_id: string; amount: number; status: "pending" | "processed" | "failed" };

function safeEqualHex(a: string, b: string) {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export function isMock() {
  return env.paymentProvider === "mock" && env.testMode;
}

export function providerName() {
  return isMock() ? "mock" : "razorpay";
}

async function rzp<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  if (!env.razorpayKeyId || !env.razorpayKeySecret) throw new Error("Razorpay keys are not configured");
  const auth = Buffer.from(`${env.razorpayKeyId}:${env.razorpayKeySecret}`).toString("base64");
  const res = await fetch(`https://api.razorpay.com/v1${path}`, {
    method: init?.method ?? "GET",
    headers: { authorization: `Basic ${auth}`, "content-type": "application/json" },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (json as { error?: { description?: string } }).error?.description ?? res.statusText;
    throw new Error(`Razorpay ${path} failed: ${msg}`);
  }
  return json as T;
}

export async function createGatewayOrder(amountPaise: number, receipt: string, notes: Record<string, string>) {
  if (isMock()) return { id: `mock_order_${randomBytes(8).toString("hex")}`, amount: amountPaise, currency: "INR" };
  return rzp<GatewayOrder>("/orders", {
    method: "POST",
    body: { amount: amountPaise, currency: "INR", receipt, notes, payment_capture: 1 },
  });
}

export async function fetchGatewayPayment(paymentId: string) {
  return rzp<GatewayPayment>(`/payments/${paymentId}`);
}

export async function fetchGatewayOrderPayments(gatewayOrderId: string) {
  return rzp<{ items: GatewayPayment[] }>(`/orders/${gatewayOrderId}/payments`);
}

export async function captureGatewayPayment(paymentId: string, amountPaise: number) {
  return rzp<GatewayPayment>(`/payments/${paymentId}/capture`, {
    method: "POST",
    body: { amount: amountPaise, currency: "INR" },
  });
}

export async function createGatewayRefund(paymentId: string, amountPaise: number, notes: Record<string, string>) {
  if (isMock() || paymentId.startsWith("mock_")) {
    return { id: `mock_rfnd_${randomBytes(8).toString("hex")}`, payment_id: paymentId, amount: amountPaise, status: "processed" } as GatewayRefund;
  }
  return rzp<GatewayRefund>(`/payments/${paymentId}/refund`, {
    method: "POST",
    body: { amount: amountPaise, speed: "normal", notes },
  });
}

/** Checkout handler signature: HMAC_SHA256(order_id + "|" + payment_id, key_secret). */
export function verifyCheckoutSignature(orderId: string, paymentId: string, signature: string): boolean {
  if (!env.razorpayKeySecret) return false;
  const expected = createHmac("sha256", env.razorpayKeySecret).update(`${orderId}|${paymentId}`).digest("hex");
  return safeEqualHex(expected, signature);
}

/** Webhook signature: HMAC_SHA256(raw body, webhook secret). */
export function verifyWebhookSignature(rawBody: string, signature: string | null): boolean {
  if (!env.razorpayWebhookSecret || !signature) return false;
  const expected = createHmac("sha256", env.razorpayWebhookSecret).update(rawBody).digest("hex");
  return safeEqualHex(expected, signature);
}
