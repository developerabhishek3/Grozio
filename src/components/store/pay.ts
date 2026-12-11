"use client";

export type CheckoutInfo = {
  provider: string;
  keyId?: string;
  gatewayOrderId: string;
  amountPaise: number;
  prefill?: { contact?: string; name?: string; email?: string };
};

type RazorpayResponse = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayCtor = new (opts: Record<string, unknown>) => { open: () => void; on: (ev: string, cb: (r: unknown) => void) => void };

function loadRazorpay(): Promise<RazorpayCtor> {
  const w = window as unknown as { Razorpay?: RazorpayCtor };
  if (w.Razorpay) return Promise.resolve(w.Razorpay);
  return new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = () => (w.Razorpay ? resolve(w.Razorpay) : reject(new Error("Razorpay failed to load")));
    s.onerror = () => reject(new Error("Razorpay failed to load"));
    document.body.appendChild(s);
  });
}

/**
 * Opens Razorpay Checkout (UPI intent/QR, cards, net banking, wallets) and sends the result to
 * the backend for signature verification. Resolves "paid" | "failed" | "dismissed" | "pending".
 */
export async function openRazorpay(c: CheckoutInfo, brand: string, orderNo: string): Promise<"paid" | "failed" | "dismissed" | "pending"> {
  const Razorpay = await loadRazorpay();
  return new Promise((resolve) => {
    let settled = false;
    const rzp = new Razorpay({
      key: c.keyId,
      order_id: c.gatewayOrderId,
      amount: c.amountPaise,
      currency: "INR",
      name: brand,
      description: `Order #${orderNo}`,
      prefill: c.prefill,
      theme: { color: "#0C831F" },
      handler: async (r: RazorpayResponse) => {
        settled = true;
        const res = await fetch("/api/payments/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(r) });
        const j = await res.json().catch(() => ({}));
        resolve(res.ok ? (j.outcome === "pending" ? "pending" : "paid") : "failed");
      },
      modal: {
        ondismiss: () => {
          if (!settled) resolve("dismissed");
        },
      },
    });
    rzp.on("payment.failed", () => {
      // Razorpay lets the customer retry inside the modal; the webhook records the failure.
    });
    rzp.open();
  });
}

export async function mockPay(gatewayOrderId: string, outcome: "success" | "failure") {
  const res = await fetch("/api/payments/mock", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ gatewayOrderId, outcome }) });
  return res.ok ? "paid" : "failed";
}
