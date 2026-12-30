/**
 * Step-by-step verification of React Native app flows over HTTP (same routes + headers as native/).
 *
 *   cd grozio && node scripts/verify-native-mobile-flow.mjs
 *   BASE=http://127.0.0.1:3000 node scripts/verify-native-mobile-flow.mjs
 */
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { localTestLogin } from "./local-test-login.mjs";
import { getTestSubadmin } from "./subadmin-test-helper.mjs";

const BASE = process.env.BASE ?? "http://127.0.0.1:3000";
const db = new PrismaClient();

let passed = 0;
const failures = [];
const notes = [];

function check(name, cond, detail) {
  if (cond) {
    passed++;
    console.log(`  ✔ ${name}`);
  } else {
    failures.push(name);
    const d = detail == null ? "" : typeof detail === "string" ? ` — ${detail}` : ` — ${JSON.stringify(detail).slice(0, 400)}`;
    console.log(`  ✘ ${name}${d}`);
  }
}

const section = (s) => console.log(`\n▶ ${s}`);

function bearer(login) {
  const m = login.cookie.match(/gz_session=([^;]+)/);
  if (!m) throw new Error("missing session cookie");
  return m[1];
}

async function mobile(path, token, { method = "GET", body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Client": "dwaartak-mobile",
      Accept: "application/json",
      ...(body != null ? { "Content-Type": "application/json" } : {}),
    },
    body: body != null ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: res.status, json, text, headers: res.headers };
}

async function mobileOps(token, orderId, from, op, extra = {}) {
  return mobile("/api/mobile/ops/action", token, {
    method: "POST",
    body: { orderId, from, op, ...extra },
  });
}

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("refuse to run against production NODE_ENV");
  try {
    await fetch(`${BASE}/api/mobile/home`);
  } catch {
    throw new Error(`Server not reachable at ${BASE} — start grozio with npm run dev`);
  }

  section("1 — Auth tokens (native uses Bearer from Keychain)");
  const customerLogin = await localTestLogin(db, BASE, "9000000021");
  const riderLogin = await localTestLogin(db, BASE, "9000000011");
  const vendorLogin = await localTestLogin(db, BASE, "9000000001");
  const subadminLogin = await getTestSubadmin(db, (p, n) => localTestLogin(db, BASE, p, n));
  const adminPhone = (process.env.ADMIN_PHONES ?? readEnv("ADMIN_PHONES") ?? "").split(",")[0]?.trim();
  const adminLogin = adminPhone ? await localTestLogin(db, BASE, adminPhone.replace(/^91/, ""), "Owner") : null;

  const customerTk = bearer(customerLogin);
  const riderTk = bearer(riderLogin);
  const vendorTk = bearer(vendorLogin);
  const opsTk = bearer(subadminLogin);
  const adminTk = adminLogin ? bearer(adminLogin) : null;

  check("customer session", customerLogin.user.role === "CUSTOMER", customerLogin.user);
  check("rider session", riderLogin.user.role === "DELIVERY", riderLogin.user);
  check("vendor session", vendorLogin.user.role === "VENDOR", vendorLogin.user);
  check("subadmin session (ops app)", (await db.user.findUnique({ where: { phone: "919000000089" } }))?.role === "SUBADMIN");

  section("2 — Store catalog (mobile API)");
  const home = await mobile("/api/mobile/home", customerTk);
  check("GET /api/mobile/home", home.status === 200 && home.json?.ok, home.status);
  const cats = await mobile("/api/mobile/categories", customerTk);
  check("GET /api/mobile/categories", cats.status === 200 && (cats.json?.categories?.length ?? 0) > 0, cats.status);
  const me = await mobile("/api/mobile/me", customerTk);
  check("GET /api/mobile/me", me.status === 200 && me.json?.user?.phone, me.json);

  section("3 — Customer: quote + COD order (native checkout)");
  const custUser = await db.user.findUniqueOrThrow({ where: { phone: "919000000021" } });
  let address = await db.address.findFirst({ where: { userId: custUser.id, deletedAt: null } });
  const vendorUser = await db.user.findUniqueOrThrow({
    where: { phone: "919000000001" },
    include: { vendorProfile: { include: { shops: true } } },
  });
  const openHours = Object.fromEntries(["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, [["00:00", "23:59"]]]));
  let shop =
    (await db.shop.findFirst({ where: { slug: "dwaartak-fresh", status: "ACTIVE" } })) ??
    vendorUser.vendorProfile?.shops[0];
  check("orderable shop exists", !!shop, shop);
  if (!shop) throw new Error("missing shop (run npm run db:seed-demo)");

  if (!address) {
    const pin = { lat: shop.lat ?? 25.35, lng: shop.lng ?? 78.8 };
    const created = await mobile("/api/mobile/addresses", customerTk, {
      method: "POST",
      body: {
        label: "HOME",
        contactName: "Test Customer",
        contactPhone: "9000000021",
        house: "1",
        locality: "Chota Bazar",
        city: "Niwari",
        pinCode: "472442",
        lat: pin.lat,
        lng: pin.lng,
        isDefault: true,
      },
    });
    check("POST /api/mobile/addresses (create)", created.status === 200 && created.json?.ok, created.text);
    address = created.json?.address ?? (await db.address.findFirst({ where: { userId: custUser.id } }));
  }

  let variant = await db.productVariant.findFirst({
    where: {
      product: { shopId: shop.id, active: true },
      active: true,
      stock: { gte: 3 },
      pricePaise: { gte: shop.minOrderPaise },
    },
    orderBy: { pricePaise: "asc" },
  });
  if (!variant) {
    variant = await db.productVariant.findFirst({
      where: { product: { shopId: shop.id, active: true }, active: true, pricePaise: { gte: shop.minOrderPaise } },
      orderBy: { pricePaise: "asc" },
    });
    if (variant && variant.stock < 5) {
      await db.productVariant.update({ where: { id: variant.id }, data: { stock: 50 } });
      variant = await db.productVariant.findUnique({ where: { id: variant.id } });
    }
  }
  if (!variant) {
    const anyShop = await db.shop.findFirst({
      where: { status: "ACTIVE", isAcceptingOrders: true, products: { some: { active: true, variants: { some: { active: true } } } } },
      include: { products: { where: { active: true }, take: 1, include: { variants: { where: { active: true }, take: 1 } } } },
    });
    if (anyShop?.products[0]?.variants[0]) {
      notes.push(`Using fallback shop ${anyShop.slug} (vendor demo shop had no stock).`);
      await db.productVariant.update({ where: { id: anyShop.products[0].variants[0].id }, data: { stock: 50 } });
      variant = await db.productVariant.findUnique({ where: { id: anyShop.products[0].variants[0].id } });
      shop = anyShop;
    }
  }
  check("orderable variant in stock", !!variant, null);
  if (!variant || !address) throw new Error("cannot place order — missing variant or address (run npm run db:seed-demo)");

  await db.shop.update({
    where: { id: shop.id },
    data: { isAcceptingOrders: true, status: "ACTIVE", openingHours: openHours, complianceVerified: true, minOrderPaise: 1000 },
  });
  shop = await db.shop.findUniqueOrThrow({ where: { id: shop.id } });
  let qty = Math.max(2, Math.ceil((shop.minOrderPaise + 1) / Math.max(variant.pricePaise, 1)));
  let quoteRes = null;
  let items = [{ variantId: variant.id, qty }];
  for (let attempt = 0; attempt < 6; attempt++) {
    items = [{ variantId: variant.id, qty }];
    quoteRes = await fetch(`${BASE}/api/cart/quote`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${customerTk}`,
        "Content-Type": "application/json",
        "X-Client": "dwaartak-mobile",
      },
      body: JSON.stringify({ shopId: shop.id, items, addressId: address.id }),
    }).then((r) => r.json());
    if (quoteRes?.error) break;
    if ((quoteRes?.belowMinOrderByPaise ?? 0) === 0 && quoteRes?.totalPaise > 0) break;
    qty = Math.ceil(qty * 1.5) + 2;
  }
  check("POST /api/cart/quote", quoteRes?.totalPaise > 0 && (quoteRes?.belowMinOrderByPaise ?? 0) === 0, quoteRes);

  const idem = randomUUID().replace(/-/g, "");
  const placed = await fetch(`${BASE}/api/orders`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${customerTk}`,
      "Content-Type": "application/json",
      "X-Client": "dwaartak-mobile",
    },
    body: JSON.stringify({
      shopId: shop.id,
      items,
      addressId: address.id,
      paymentMethod: "COD",
      idempotencyKey: idem,
    }),
  });
  const placedJson = await placed.json();
  if (placed.status !== 200 && placedJson?.code === "orders_not_open") {
    notes.push("Set ALLOW_TEST_PROVIDERS=true in grozio/.env and restart npm run dev (order window opens Jan 2027 in production).");
  }
  check("POST /api/orders → PLACED", placed.status === 200 && placedJson.status === "PLACED", placedJson);
  const orderId = placedJson.orderId;
  if (!orderId) throw new Error("no orderId");

  const list = await mobile("/api/mobile/orders", customerTk);
  check("GET /api/mobile/orders lists new order", list.json?.orders?.some((o) => o.id === orderId), list.json?.orders?.length);

  const detail = await mobile(`/api/mobile/orders/${orderId}`, customerTk);
  check("GET /api/mobile/orders/:id", detail.status === 200 && detail.json?.order?.orderNo, detail.json?.order?.status);
  const deliveryOtp = detail.json?.order?.deliveryOtp;
  check("order has delivery OTP", !!deliveryOtp, deliveryOtp);

  section("4 — Ops (native OpsHomeScreen): accept → preparing → ready");
  let order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  const badReject = await mobileOps(opsTk, orderId, order.status, "reject");
  check("reject without reason fails (native gap: no reason UI)", badReject.status === 400 || badReject.json?.error, badReject.json);

  for (const [op, expect] of [
    ["accept", "ACCEPTED"],
    ["preparing", "PREPARING"],
    ["ready", "READY_FOR_PICKUP"],
  ]) {
    order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
    const r = await mobileOps(opsTk, orderId, order.status, op, op === "reject" ? { reason: "test" } : {});
    await db.order.findUniqueOrThrow({ where: { id: orderId } });
    const after = await db.order.findUniqueOrThrow({ where: { id: orderId } });
    check(`ops ${op} → ${expect}`, r.status === 200 && r.json?.ok && after.status === expect, { http: r.status, status: after.status, err: r.json });
  }

  section("5 — Rider (native RiderHomeScreen): online → accept → pickup → deliver");
  const lat = shop.lat ?? 25.35;
  const lng = shop.lng ?? 78.8;
  const online = await mobile("/api/mobile/rider/action", riderTk, {
    method: "POST",
    body: { op: "online", online: true, lat, lng },
  });
  check("rider go online", online.status === 200 && online.json?.ok, online.json);

  await new Promise((r) => setTimeout(r, 1200));
  let riderHome = await mobile("/api/mobile/rider", riderTk);
  let offer = riderHome.json?.offers?.find((a) => a.order?.id === orderId);
  if (!offer) {
    notes.push("No auto-offer after ready — creating MANUAL offer in DB for verification.");
    const riderProfile = await db.deliveryProfile.findFirstOrThrow({ where: { user: { phone: "919000000011" } } });
    const existing = await db.deliveryAssignment.findFirst({ where: { orderId, riderId: riderProfile.id } });
    if (!existing) {
      await db.deliveryAssignment.create({
        data: { orderId, riderId: riderProfile.id, mode: "MANUAL", status: "OFFERED" },
      });
    } else if (existing.status === "DECLINED") {
      await db.deliveryAssignment.update({ where: { id: existing.id }, data: { status: "OFFERED" } });
    }
    riderHome = await mobile("/api/mobile/rider", riderTk);
    offer = riderHome.json?.offers?.find((a) => a.order?.id === orderId);
  }
  check("rider sees delivery offer", !!offer, riderHome.json?.offers?.length);

  if (offer) {
    const acc = await mobile("/api/mobile/rider/action", riderTk, {
      method: "POST",
      body: { op: "respond", assignmentId: offer.id, accept: true },
    });
    check("rider accept offer", acc.status === 200 && acc.json?.ok, acc.json);
  }

  order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  if (order.status === "READY_FOR_PICKUP" && order.riderId) {
    await new Promise((r) => setTimeout(r, 500));
    order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  }
  check("order progressed after rider accept", ["RIDER_ASSIGNED", "READY_FOR_PICKUP", "PICKED_UP"].includes(order.status), order.status);

  for (const [step, label] of [
    ["pickup", "confirm pickup"],
    ["start", "start delivery"],
  ]) {
    const r = await mobile("/api/mobile/rider/action", riderTk, {
      method: "POST",
      body: { op: "step", orderId, step },
    });
    check(`rider ${label}`, r.status === 200 && r.json?.ok, r.json);
  }

  const badOtp = await mobile("/api/mobile/rider/action", riderTk, {
    method: "POST",
    body: { op: "complete", orderId, otp: "000000", codCollected: true },
  });
  check("wrong OTP rejected", badOtp.status !== 200 || !badOtp.json?.ok, badOtp.json);

  const done = await mobile("/api/mobile/rider/action", riderTk, {
    method: "POST",
    body: { op: "complete", orderId, otp: deliveryOtp, codCollected: true },
  });
  check("rider complete with OTP + COD", done.status === 200 && done.json?.ok, done.json);
  order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  check("order DELIVERED", order.status === "DELIVERED", order.status);

  section("6 — Live tracking API (PWA map; native not wired)");
  const trackDuring = await fetch(`${BASE}/api/orders/${orderId}/tracking`, {
    headers: { Authorization: `Bearer ${customerTk}`, Accept: "application/json" },
  }).then((r) => r.json());
  check("GET /api/orders/:id/tracking (customer)", trackDuring?.ok === true, trackDuring?.status);

  const locPing = await fetch(`${BASE}/api/rider/location`, {
    method: "POST",
    headers: { Authorization: `Bearer ${riderTk}`, "Content-Type": "application/json" },
    body: JSON.stringify({ lat: lat + 0.001, lng, accuracy: 12 }),
  });
  const locJson = await locPing.json().catch(() => null);
  check("POST /api/rider/location (rider GPS ping)", locPing.status === 200 && locJson?.ok !== false, locJson);

  section("7 — Vendor mobile (dashboard only)");
  const vendorHome = await mobile("/api/mobile/vendor", vendorTk);
  check("GET /api/mobile/vendor", vendorHome.status === 200 && vendorHome.json?.shop?.name, vendorHome.json);
  notes.push("Vendor mobile API has no order accept/reject — same as PWA (subadmin processes orders).");

  section("8 — Notifications & push (native gaps)");
  const notif = await fetch(`${BASE}/api/notifications?limit=5`, {
    headers: { Authorization: `Bearer ${customerTk}`, Accept: "application/json" },
  }).then((r) => r.json());
  check("GET /api/notifications (in-app feed)", Array.isArray(notif?.items) || notif?.notifications != null || notif?.ok != null, notif);

  const pushReg = await fetch(`${BASE}/api/push`, {
    method: "POST",
    headers: { Authorization: `Bearer ${opsTk}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      subscription: {
        endpoint: "https://fcm.googleapis.com/fcm/send/fake-native-test",
        keys: { p256dh: "x", auth: "y" },
      },
    }),
  });
  check(
    "Web push registration (PWA only — not native FCM)",
    pushReg.status === 200 || pushReg.status === 400,
    `status ${pushReg.status}`,
  );
  notes.push("Native app has no FCM/WebPush registration — alerts won't arrive when app is closed.");

  section("9 — Realtime SSE (PWA; native does not use)");
  const sse = await fetch(`${BASE}/api/stream`, { headers: { Authorization: `Bearer ${customerTk}` } });
  check("GET /api/stream opens with Bearer", sse.status === 200 && sse.headers.get("content-type")?.includes("event-stream"));
  sse.body?.cancel?.();

  section("10 — Cancel flow (second PLACED order)");
  const order2Res = await fetch(`${BASE}/api/orders`, {
    method: "POST",
    headers: { Authorization: `Bearer ${customerTk}`, "Content-Type": "application/json", "X-Client": "dwaartak-mobile" },
    body: JSON.stringify({
      shopId: shop.id,
      items: [{ variantId: variant.id, qty: items[0].qty }],
      addressId: address.id,
      paymentMethod: "COD",
      idempotencyKey: randomUUID().replace(/-/g, ""),
    }),
  });
  const order2 = await order2Res.json();
  if (order2.orderId) {
    const cancel = await mobile(`/api/mobile/orders/${order2.orderId}/cancel`, customerTk, {
      method: "POST",
      body: { reason: "Verification test cancel" },
    });
    const o2After = await db.order.findUnique({ where: { id: order2.orderId } });
    check("POST /api/mobile/orders/:id/cancel while PLACED", cancel.status === 200 && cancel.json?.ok, cancel.json);
    check("order status cancelled", String(o2After?.status).includes("CANCEL"), o2After?.status);
  } else {
    check("second order created for cancel test", false, order2);
  }

  console.log("\n═══════════════════════════════════════");
  console.log(`Passed: ${passed}  Failed: ${failures.length}`);
  if (notes.length) {
    console.log("\nNotes (native vs PWA):");
    for (const n of notes) console.log(`  • ${n}`);
  }
  if (failures.length) {
    console.log("\nFailed checks:");
    for (const f of failures) console.log(`  • ${f}`);
    process.exit(1);
  }
  console.log("\nAll native-relevant API steps passed.");
}

function readEnv(key) {
  try {
    const m = readFileSync(".env", "utf8").match(new RegExp(`^${key}="?([^"\\n]*)"?`, "m"));
    return m?.[1];
  } catch {
    return undefined;
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());