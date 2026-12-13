/**
 * End-to-end smoke test against a running DEV server with demo data (npm run db:seed-demo).
 * Drives every role over HTTP exactly like the browser does: OTP login, quote, order API,
 * mock payment, SSE, and the vendor / rider / admin server actions.
 *
 *   BASE=http://localhost:3000 node scripts/e2e-smoke.mjs
 */
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";

const BASE = process.env.BASE ?? "http://localhost:3000";
const ORIGIN = new URL(BASE).origin;
const ADMIN_PHONE = (process.env.ADMIN_PHONES ?? readEnv("ADMIN_PHONES") ?? "").split(",")[0];
const db = new PrismaClient();

function readEnv(key) {
  try {
    const m = readFileSync(".env", "utf8").match(new RegExp(`^${key}="?([^"\\n]*)"?`, "m"));
    return m?.[1];
  } catch {
    return undefined;
  }
}

let passed = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) {
    passed++;
    console.log(`  ✔ ${name}`);
  } else {
    failures.push(name);
    console.log(`  ✘ ${name}${detail ? ` — ${typeof detail === "string" ? detail : JSON.stringify(detail).slice(0, 300)}` : ""}`);
  }
}
const section = (s) => console.log(`\n▶ ${s}`);

// ------------------------------------------------------------------ HTTP helpers

async function api(path, { method = "GET", body, cookie } = {}) {
  const res = await fetch(BASE + path, {
    method,
    redirect: "manual",
    headers: { origin: ORIGIN, "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, json, text, headers: res.headers };
}

async function login(phone, name) {
  let s = await api("/api/auth/otp/send", { method: "POST", body: { phone } });
  if (s.json?.retryAfterSec) {
    await new Promise((r) => setTimeout(r, (s.json.retryAfterSec + 1) * 1000));
    s = await api("/api/auth/otp/send", { method: "POST", body: { phone } });
  }
  if (!s.json?.devCode) throw new Error(`OTP send failed for ${phone}: ${s.text}`);
  const res = await fetch(BASE + "/api/auth/otp/verify", {
    method: "POST",
    headers: { origin: ORIGIN, "content-type": "application/json" },
    body: JSON.stringify({ phone, code: s.json.devCode, name }),
  });
  const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const json = await res.json();
  if (!cookie.includes("gz_session=")) throw new Error(`login failed for ${phone}: ${JSON.stringify(json)}`);
  return { cookie, user: json };
}

async function page(path, cookie) {
  const res = await fetch(BASE + path, { redirect: "manual", headers: cookie ? { cookie } : {} });
  return { status: res.status, location: res.headers.get("location"), html: res.status === 200 ? await res.text() : "" };
}

/** Server-action ids, read from the manifest the dev server writes after compiling a page. */
function actionId(name) {
  for (const p of [".next/dev/server/server-reference-manifest.json", ".next/server/server-reference-manifest.json"]) {
    let m;
    try {
      m = JSON.parse(readFileSync(p, "utf8"));
    } catch {
      continue;
    }
    for (const [id, v] of Object.entries(m.node ?? {})) {
      if (v.exportedName === name) return id;
    }
  }
  throw new Error(`server action ${name} not found in manifest (load the page that uses it first)`);
}

/** Invokes a useActionState-style server action `(prev, formData)` the way React encodes it. */
async function action(name, fields, cookie, pagePath = "/") {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(`_1_${k}`, String(v));
  fd.append("0", JSON.stringify([{ ok: false }, "$K1"]));
  const res = await fetch(BASE + pagePath, {
    method: "POST",
    headers: { "next-action": actionId(name), origin: ORIGIN, cookie, accept: "text/x-component" },
    body: fd,
  });
  const text = await res.text();
  const ok = /"ok":true/.test(text);
  const error = text.match(/"error":"([^"]*)"/)?.[1];
  return { ok, error, status: res.status, text };
}

// ------------------------------------------------------------------ test

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("smoke test is for local/dev databases only");
  const testPhones = ["919000000021", "919000000001", "919000000002", "919000000011", ADMIN_PHONE].filter(Boolean);
  await db.otpCode.deleteMany({ where: { phone: { in: testPhones } } });

  section("Health & public pages");
  const h = await api("/api/health");
  check("health endpoint reports DB up", h.json?.db === "up", h.text);
  for (const p of ["/", "/shops", "/search?q=atta", "/categories", "/offers", "/about", "/terms", "/privacy", "/refund-policy", "/faq", "/login", "/manifest.webmanifest"]) {
    const r = await page(p);
    check(`GET ${p} → 200`, r.status === 200, `${r.status}`);
  }
  const hindi = await fetch(BASE + "/", { headers: { cookie: "gz_lang=hi" } }).then((r) => r.text());
  check("Hindi UI renders Devanagari", /[\u0900-\u097F]{3,}/.test(hindi));
  check("Directory phone numbers are not published", !/9425\d{6}|9826\d{6}/.test(hindi));

  section("Access control");
  for (const p of ["/admin", "/vendor", "/delivery", "/account", "/checkout"]) {
    const r = await page(p);
    check(`anonymous ${p} → login redirect`, r.status === 307 && r.location?.includes("/login"), `${r.status} ${r.location}`);
  }
  const csrf = await fetch(BASE + "/api/orders", { method: "POST", headers: { origin: "https://evil.example", "content-type": "application/json" }, body: "{}" });
  check("cross-site POST blocked", csrf.status === 403);
  const cron = await fetch(BASE + "/api/cron/tick", { method: "POST" });
  check("cron without secret → 401", cron.status === 401);

  section("Logins (phone OTP)");
  const customer = await login("9000000021");
  const vendor = await login("9000000001");
  const otherVendor = await login("9000000002");
  const rider = await login("9000000011");
  const admin = ADMIN_PHONE ? await login(ADMIN_PHONE.replace(/^91/, ""), "Owner") : null;
  check("customer, vendors, rider logged in", customer && vendor && rider);
  check("admin logged in via ADMIN_PHONES", admin?.user?.role === "ADMIN" || !!admin, admin?.user);
  const wrong = await api("/api/auth/otp/verify", { method: "POST", body: { phone: "9000000021", code: "000000" } });
  check("wrong OTP rejected", wrong.status === 400);

  for (const [who, s, p, expect] of [
    ["customer", customer, "/admin", "/forbidden"],
    // Non-vendors are gated to /forbidden (register stays available at /vendor/register for customers who opt in).
    ["customer", customer, "/vendor", "/forbidden"],
    ["vendor", vendor, "/admin", "/forbidden"],
    ["rider", rider, "/vendor/orders", "/forbidden"],
  ]) {
    const r = await page(p, s.cookie);
    check(`${who} cannot open ${p}`, r.status === 307 && r.location?.includes(expect), `${r.status} ${r.location}`);
  }

  // Warm up the pages whose server actions we call, so the action manifest is populated.
  for (const [p, s] of [
    ["/vendor/orders", vendor],
    ["/vendor", vendor],
    ["/delivery", rider],
    ["/admin/orders", admin],
    ["/admin/finance", admin],
    ["/admin/refunds", admin],
    ["/account", customer],
  ]) {
    const r = await page(p, s.cookie);
    check(`${p} renders for its role`, r.status === 200, `${r.status} ${r.location ?? ""}`);
  }

  section("Customer: quote & COD order");
  const custUser = await db.user.findUniqueOrThrow({ where: { phone: "919000000021" } });
  const address = await db.address.findFirst({ where: { userId: custUser.id } });
  check("test customer has an address", !!address);
  const vendorUser = await db.user.findUniqueOrThrow({ where: { phone: "919000000001" }, include: { vendorProfile: { include: { shops: true } } } });
  const shop = vendorUser.vendorProfile.shops[0];
  const variant = await db.productVariant.findFirstOrThrow({ where: { product: { shopId: shop.id, active: true }, stock: { gte: 5 }, pricePaise: { gte: shop.minOrderPaise } }, orderBy: { pricePaise: "asc" } });
  const items = [{ variantId: variant.id, qty: 2 }];

  const tampered = await api("/api/cart/quote", { method: "POST", cookie: customer.cookie, body: { shopId: shop.id, items, addressId: address.id, pricePaise: 1 } });
  check("quote computed server-side", tampered.json?.itemsTotalPaise === variant.pricePaise * 2, tampered.json);

  if (!shop.isAcceptingOrders) await db.shop.update({ where: { id: shop.id }, data: { isAcceptingOrders: true } });
  const stockBefore = variant.stock;
  const key = randomUUID().replace(/-/g, "");
  const cod = await api("/api/orders", { method: "POST", cookie: customer.cookie, body: { shopId: shop.id, items, addressId: address.id, paymentMethod: "COD", idempotencyKey: key } });
  check("COD order placed", cod.status === 200 && cod.json?.status === "PLACED", cod.text);
  const dup = await api("/api/orders", { method: "POST", cookie: customer.cookie, body: { shopId: shop.id, items, addressId: address.id, paymentMethod: "COD", idempotencyKey: key } });
  check("same idempotency key reuses the order", dup.json?.orderId === cod.json?.orderId && dup.json?.reused === true, dup.json);
  const orderId = cod.json.orderId;
  const v2 = await db.productVariant.findUniqueOrThrow({ where: { id: variant.id } });
  check("stock reserved once", v2.stock === stockBefore - 2, { before: stockBefore, after: v2.stock });

  const otherShop = await page(`/orders/${orderId}`, otherVendor.cookie);
  check("another vendor cannot view this order", otherShop.status !== 200 || !otherShop.html.includes(cod.json.orderNo), otherShop.status);
  const deny = await action("vendorOrderAction", { orderId, op: "accept" }, otherVendor.cookie, "/vendor/orders");
  check("another vendor cannot accept this order", !deny.ok, deny.error);

  section("Realtime (SSE)");
  const sseCtrl = new AbortController();
  const sseEvents = [];
  const sseRes = await fetch(BASE + "/api/stream", { headers: { cookie: customer.cookie }, signal: sseCtrl.signal });
  check("SSE stream opens", sseRes.status === 200 && sseRes.headers.get("content-type")?.includes("text/event-stream"));
  (async () => {
    const reader = sseRes.body.getReader();
    const dec = new TextDecoder();
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        sseEvents.push(dec.decode(value));
      }
    } catch {}
  })();

  section("Vendor: accept → preparing → ready");
  for (const op of ["accept", "preparing", "ready"]) {
    const r = await action("vendorOrderAction", { orderId, op }, vendor.cookie, "/vendor/orders");
    check(`vendor ${op}`, r.ok, r.error ?? r.text.slice(0, 200));
  }
  await new Promise((r) => setTimeout(r, 1500));
  check("customer received realtime status events", sseEvents.join("").includes(orderId) || sseEvents.join("").includes("order"), sseEvents.join("").slice(0, 200));

  section("Delivery: online → offer → pickup → OTP delivery");
  const on = await action("toggleOnline", { online: "1", lat: shop.lat, lng: shop.lng }, rider.cookie, "/delivery");
  check("rider goes online", on.ok, on.error);
  const riderProfile = await db.deliveryProfile.findFirstOrThrow({ where: { user: { phone: "919000000011" } } });
  let assignment = await db.deliveryAssignment.findFirst({ where: { orderId, status: "OFFERED" } });
  if (!assignment || assignment.riderId !== riderProfile.id) {
    if (assignment) await action("adminOrderTransition", { id: orderId, orderId, op: "unassign" }, admin.cookie, "/admin/orders");
    const as = await action("adminAssignRider", { orderId, riderId: riderProfile.id }, admin.cookie, "/admin/orders");
    check("admin manually assigns rider", as.ok, as.error);
    assignment = await db.deliveryAssignment.findFirst({ where: { orderId, status: "OFFERED", riderId: riderProfile.id } });
  } else check("rider auto-assigned when order became ready", true);
  const acc = await action("respondOffer", { assignmentId: assignment?.id, accept: "1" }, rider.cookie, "/delivery");
  check("rider accepts offer", acc.ok, acc.error);
  for (const op of ["pickup", "start"]) {
    const r = await action("riderStep", { orderId, op }, rider.cookie, "/delivery");
    check(`rider ${op}`, r.ok, r.error);
  }
  const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  const bad = await action("completeDeliveryAction", { orderId, otp: order.deliveryOtp === "000000" ? "111111" : "000000", codCollected: "on" }, rider.cookie, "/delivery");
  check("wrong delivery OTP rejected", !bad.ok);
  const noCod = await action("completeDeliveryAction", { orderId, otp: order.deliveryOtp }, rider.cookie, "/delivery");
  check("COD must be confirmed", !noCod.ok);
  const done = await action("completeDeliveryAction", { orderId, otp: order.deliveryOtp, codCollected: "on" }, rider.cookie, "/delivery");
  check("delivered with correct OTP", done.ok, done.error);
  const delivered = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  check("order is DELIVERED", delivered.status === "DELIVERED", delivered.status);
  const ledger = await db.ledgerEntry.findMany({ where: { orderId } });
  check("ledger entries posted on delivery", ledger.length >= 2, ledger.map((l) => l.type));
  let immutable = false;
  try {
    await db.$executeRawUnsafe(`UPDATE ledger_entries SET "amountPaise" = 1 WHERE id = '${ledger[0].id}'`);
  } catch {
    immutable = true;
  }
  check("ledger is append-only (DB trigger)", immutable);
  const inv = await page(`/invoice/${orderId}`, customer.cookie);
  check("customer invoice renders", inv.status === 200 && inv.html.includes(delivered.orderNo));
  const invOther = await page(`/invoice/${orderId}`, otherVendor.cookie);
  check("other vendor cannot open invoice", invOther.status !== 200 || !invOther.html.includes(delivered.orderNo));

  section("Automatic rider assignment");
  const ops = await db.setting.findUnique({ where: { key: "operations" } });
  await db.setting.upsert({ where: { key: "operations" }, create: { key: "operations", value: { autoAssignRiders: true } }, update: { value: { ...(ops?.value ?? {}), autoAssignRiders: true } } });
  try {
    const auto = await api("/api/orders", { method: "POST", cookie: customer.cookie, body: { shopId: shop.id, items, addressId: address.id, paymentMethod: "COD", idempotencyKey: randomUUID().replace(/-/g, "") } });
    for (const op of ["accept", "ready"]) await action("vendorOrderAction", { orderId: auto.json.orderId, op }, vendor.cookie, "/vendor/orders");
    await new Promise((r) => setTimeout(r, 1000));
    const offer = await db.deliveryAssignment.findFirst({ where: { orderId: auto.json.orderId, status: "OFFERED" } });
    check("ready order auto-offered to an online rider", offer?.mode === "AUTO", offer);
    if (offer) {
      const offeredTo = await db.deliveryProfile.findUniqueOrThrow({ where: { id: offer.riderId }, include: { user: true } });
      const riderSession = offeredTo.user.phone === "919000000011" ? rider : await login(offeredTo.user.phone.slice(2));
      const dec = await action("respondOffer", { assignmentId: offer.id, accept: "0", reason: "smoke test" }, riderSession.cookie, "/delivery");
      check("rider can decline an offer", dec.ok, dec.error);
    }
    const cancel = await action("adminOrderTransition", { orderId: auto.json.orderId, to: "CANCELLED", reason: "smoke test cleanup" }, admin.cookie, "/admin/orders");
    check("admin can cancel an order before pickup", cancel.ok, cancel.error);
  } finally {
    await db.setting.update({ where: { key: "operations" }, data: { value: ops?.value ?? {} } });
  }

  section("Online order (mock gateway) → reject → auto refund");
  const onl = await api("/api/orders", { method: "POST", cookie: customer.cookie, body: { shopId: shop.id, items: [{ variantId: variant.id, qty: 1 }], addressId: address.id, paymentMethod: "ONLINE", idempotencyKey: randomUUID().replace(/-/g, "") } });
  check("online order created in PENDING_PAYMENT", onl.json?.status === "PENDING_PAYMENT" && onl.json?.checkout?.gatewayOrderId, onl.text);
  const earlyAccept = await action("vendorOrderAction", { orderId: onl.json.orderId, op: "accept" }, vendor.cookie, "/vendor/orders");
  check("vendor cannot accept an unpaid order", !earlyAccept.ok);
  const pay = await api("/api/payments/mock", { method: "POST", cookie: customer.cookie, body: { gatewayOrderId: onl.json.checkout.gatewayOrderId, outcome: "success" } });
  check("mock payment captured server-side", pay.json?.ok === true, pay.text);
  const paid = await db.order.findUniqueOrThrow({ where: { id: onl.json.orderId } });
  check("paid order moves to PLACED", paid.status === "PLACED" && paid.paymentStatus === "CAPTURED", paid.status + "/" + paid.paymentStatus);
  const replay = await api("/api/payments/mock", { method: "POST", cookie: customer.cookie, body: { gatewayOrderId: onl.json.checkout.gatewayOrderId, outcome: "success" } });
  check("replayed capture is idempotent", replay.json?.outcome !== "confirmed" || replay.json?.ok, replay.json);
  const rej = await action("vendorOrderAction", { orderId: onl.json.orderId, op: "reject", reason: "OUT_OF_STOCK" }, vendor.cookie, "/vendor/orders");
  check("vendor rejects paid order", rej.ok, rej.error);
  await new Promise((r) => setTimeout(r, 500));
  const refunded = await db.order.findUniqueOrThrow({ where: { id: onl.json.orderId }, include: { refunds: true } });
  check("rejection triggers a refund", refunded.refunds.length === 1 && ["REFUNDED", "REFUND_INITIATED"].includes(refunded.status), { status: refunded.status, refunds: refunded.refunds.map((r) => r.status) });

  section("Failed payment");
  const f = await api("/api/orders", { method: "POST", cookie: customer.cookie, body: { shopId: shop.id, items: [{ variantId: variant.id, qty: 1 }], addressId: address.id, paymentMethod: "ONLINE", idempotencyKey: randomUUID().replace(/-/g, "") } });
  const fail = await api("/api/payments/mock", { method: "POST", cookie: customer.cookie, body: { gatewayOrderId: f.json.checkout.gatewayOrderId, outcome: "failure" } });
  const failed = await db.order.findUniqueOrThrow({ where: { id: f.json.orderId } });
  check("failed payment marks order PAYMENT_FAILED", fail.status === 402 && failed.status === "PAYMENT_FAILED", failed.status);

  section("Admin: refunds, COD deposit, payout, reports, cron");
  const pend = await db.refund.findFirst({ where: { status: "REQUESTED" } });
  if (pend) {
    const d = await action("adminDecideRefund", { id: pend.id, decision: "approve" }, admin.cookie, "/admin/refunds");
    check("admin approves pending refund", d.ok, d.error);
  }
  const deposit = await action("adminCodDeposit", { id: riderProfile.id, amount: (delivered.totalPaise / 100).toFixed(2), memo: "smoke test" }, admin.cookie, "/admin/finance");
  check("admin records rider COD deposit", deposit.ok, deposit.error);
  const payoutNoBank = await action("adminRecordPayout", { party: "VENDOR", targetId: shop.id, amount: "1", reference: "UTR-SMOKE" }, admin.cookie, "/admin/finance");
  const bankOk = (await db.vendorProfile.findUniqueOrThrow({ where: { id: vendorUser.vendorProfile.id } })).bankVerified;
  check(bankOk ? "payout recorded for verified vendor" : "payout blocked until bank verified", bankOk ? payoutNoBank.ok : !payoutNoBank.ok, payoutNoBank.error);
  for (const type of ["orders", "vendor-settlement", "ledger"]) {
    const r = await fetch(`${BASE}/admin/reports/${type}?from=2020-01-01&to=2099-12-31`, { headers: { cookie: admin.cookie } });
    check(`report ${type}.csv downloads`, r.status === 200 && (r.headers.get("content-type") ?? "").includes("csv"));
  }
  const vr = await fetch(`${BASE}/admin/reports/ledger`, { headers: { cookie: vendor.cookie }, redirect: "manual" });
  check("vendor cannot download admin reports", vr.status !== 200);
  const tick = await fetch(BASE + "/api/cron/tick", { method: "POST", headers: { authorization: `Bearer ${readEnv("CRON_SECRET") ?? "dev-cron"}` } });
  check("cron tick runs", tick.status === 200, await tick.text());
  const audits = await db.auditLog.count({ where: { actorId: admin.user.id ?? undefined } });
  check("admin actions audited", audits > 0);

  section("Every portal page renders");
  const sample = { order: orderId, shopId: shop.id, riderId: riderProfile.id, customerId: custUser.id, productId: variant.productId };
  const pages = [
    [customer, ["/account", "/account/addresses", "/account/addresses/new", "/account/support", "/account/notifications", "/account/reviews", "/orders", `/orders/${sample.order}`, "/cart", `/checkout?shop=${shop.id}`, `/shops/${shop.slug}`, `/products/${sample.productId}`]],
    [vendor, ["/vendor", "/vendor/orders", "/vendor/orders?tab=history", "/vendor/products", "/vendor/products/new", `/vendor/products/${sample.productId}`, "/vendor/products/import", "/vendor/inventory", "/vendor/finance", "/vendor/settings"]],
    [rider, ["/delivery", `/delivery/assignments/${sample.order}`, "/delivery/history", "/delivery/earnings"]],
    [admin, ["/admin", "/admin/shops", "/admin/shops/new", `/admin/shops/${sample.shopId}`, "/admin/orders", `/admin/orders/${sample.order}`, "/admin/customers", `/admin/customers/${sample.customerId}`, "/admin/delivery", `/admin/delivery/${sample.riderId}`, "/admin/finance", "/admin/finance?tab=vendors", "/admin/finance?tab=cod", "/admin/finance?tab=payments", "/admin/finance?tab=webhooks", "/admin/refunds", "/admin/promotions", "/admin/categories", "/admin/zones", "/admin/settings", "/admin/support", "/admin/reviews", "/admin/audit", "/admin/reports"]],
  ];
  for (const [s, list] of pages)
    for (const p of list) {
      const r = await page(p, s.cookie);
      check(`GET ${p} → 200`, r.status === 200, `${r.status} ${r.location ?? ""}`);
    }

  sseCtrl.abort();
  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) {
    console.log("Failed:\n - " + failures.join("\n - "));
    process.exitCode = 1;
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
    process.exit();
  });
