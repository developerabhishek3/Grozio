/**
 * Regression: 4 COD orders through full status timeline.
 *   - 2 with subadmin processing (shop has vendor login)
 *   - 2 without vendor (shop.vendorId null → admin advances PLACED→READY)
 *
 * Usage (local next running):
 *   BASE=http://127.0.0.1:3000 node scripts/order-lifecycle-regression.mjs
 */
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { localTestLogin } from "./local-test-login.mjs";
import { processAsSubadmin } from "./subadmin-test-helper.mjs";

const BASE = process.env.BASE ?? "http://127.0.0.1:3000";
const ORIGIN = new URL(BASE).origin;
const db = new PrismaClient();

function readEnv(key) {
  try {
    const m = readFileSync(".env", "utf8").match(new RegExp(`^${key}="?([^"\\n]*)"?`, "m"));
    return m?.[1];
  } catch {
    return undefined;
  }
}

const ADMIN_PHONE = (process.env.ADMIN_PHONES ?? readEnv("ADMIN_PHONES") ?? "9644584092").split(/[,\s]+/)[0].replace(/^91/, "");

const results = [];
function log(msg) {
  console.log(msg);
}
function record(caseName, step, ok, detail = "") {
  results.push({ caseName, step, ok, detail });
  console.log(`  ${ok ? "✔" : "✘"} ${step}${detail ? ` — ${detail}` : ""}`);
}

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

async function login(phone, name = "Test") {
  return localTestLogin(db, BASE, phone, name);
}

async function page(path, cookie) {
  const res = await fetch(BASE + path, { redirect: "manual", headers: cookie ? { cookie } : {} });
  return { status: res.status, html: res.status === 200 ? await res.text() : "", location: res.headers.get("location") };
}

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
  throw new Error(`server action ${name} not found (load the page that uses it first)`);
}

/** Same encoding as scripts/e2e-smoke.mjs (React useActionState FormData). */
async function action(name, fields, cookie, pagePath) {
  await page(pagePath, cookie);
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(`_1_${k}`, String(v));
  fd.append("0", JSON.stringify([{ ok: false }, "$K1"]));
  const res = await fetch(BASE + pagePath, {
    method: "POST",
    headers: { "next-action": actionId(name), origin: ORIGIN, cookie, accept: "text/x-component" },
    body: fd,
  });
  const text = await res.text();
  return { ok: /"ok":true/.test(text), error: text.match(/"error":"([^"]*)"/)?.[1], text, status: res.status };
}

async function expectStatus(orderId, want, caseName, stepLabel) {
  const o = await db.order.findUniqueOrThrow({ where: { id: orderId }, select: { status: true, orderNo: true } });
  const ok = o.status === want;
  record(caseName, stepLabel, ok, `want ${want} got ${o.status}`);
  return ok;
}

async function placeCod({ cookie, shop, addressId, caseName }) {
  const variant = await db.productVariant.findFirst({
    where: {
      active: true,
      stock: { gte: 2 },
      product: { shopId: shop.id, active: true, adminDisabled: false },
      pricePaise: { gte: Math.max(100, Math.floor(shop.minOrderPaise / 2)) },
    },
    orderBy: { pricePaise: "desc" },
    include: { product: true },
  });
  if (!variant) throw new Error(`No stocked variant for shop ${shop.slug}`);
  // Ensure min order: buy enough qty
  let qty = 1;
  while (variant.pricePaise * qty < shop.minOrderPaise) qty++;
  qty = Math.min(qty, variant.stock);
  if (variant.pricePaise * qty < shop.minOrderPaise) {
    // pick cheaper bulk - try multiple items same variant max stock
    throw new Error(`Cannot meet min order for ${shop.slug}`);
  }
  if (!shop.isAcceptingOrders) await db.shop.update({ where: { id: shop.id }, data: { isAcceptingOrders: true } });
  const key = randomUUID().replace(/-/g, "").slice(0, 32);
  const res = await api("/api/orders", {
    method: "POST",
    cookie,
    body: { shopId: shop.id, items: [{ variantId: variant.id, qty }], addressId, paymentMethod: "COD", idempotencyKey: key },
  });
  const ok = res.status === 200 && res.json?.status === "PLACED";
  record(caseName, "Order placed (PLACED)", ok, res.json?.orderNo ? `#${res.json.orderNo}` : res.text.slice(0, 180));
  return { orderId: res.json?.orderId, orderNo: res.json?.orderNo, shop, variant };
}

async function runVendorPath(caseName, { customer, vendor, rider, admin, shop, addressId }) {
  log(`\n▶ ${caseName} (WITH vendor: ${shop.name})`);
  const placed = await placeCod({ cookie: customer.cookie, shop, addressId, caseName });
  if (!placed.orderId) return;
  const { orderId } = placed;

  for (const [op, status, label] of [
    ["accept", "ACCEPTED", "Order accepted"],
    ["preparing", "PREPARING", "Being prepared"],
    ["ready", "READY_FOR_PICKUP", "Ready for pickup"],
  ]) {
    const r = await processAsSubadmin({ db, login, action, page }, orderId, op);
    record(caseName, `Subadmin ${op}`, r.ok, r.error ?? "");
    await expectStatus(orderId, status, caseName, label);
  }

  await finishDelivery(caseName, { orderId, shop, rider, admin });
}

async function runNoVendorPath(caseName, { customer, rider, admin, shop, addressId }) {
  log(`\n▶ ${caseName} (NO vendor login: ${shop.name})`);
  const placed = await placeCod({ cookie: customer.cookie, shop, addressId, caseName });
  if (!placed.orderId) return;
  const { orderId } = placed;

  // Vendor portal must not be able to accept (no vendor) — admin advances.
  for (const [to, label] of [
    ["ACCEPTED", "Shop accepted (via Admin)"],
    ["PREPARING", "Being prepared (via Admin)"],
    ["READY_FOR_PICKUP", "Ready for pickup (via Admin)"],
  ]) {
    const r = await action("adminOrderTransition", { orderId, to }, admin.cookie, `/admin/orders/${orderId}`);
    // Warm admin order page first for action id
    if (!r.ok) {
      await page(`/admin/orders/${orderId}`, admin.cookie);
      const r2 = await action("adminOrderTransition", { orderId, to }, admin.cookie, `/admin/orders/${orderId}`);
      record(caseName, `Admin → ${to}`, r2.ok, r2.error ?? "");
    } else {
      record(caseName, `Admin → ${to}`, r.ok, r.error ?? "");
    }
    await expectStatus(orderId, to, caseName, label);
  }

  await finishDelivery(caseName, { orderId, shop, rider, admin });
}

async function finishDelivery(caseName, { orderId, shop, rider, admin }) {
  const on = await action("toggleOnline", { online: "1", lat: shop.lat, lng: shop.lng }, rider.cookie, "/delivery");
  record(caseName, "Rider online", on.ok, on.error ?? "");

  const riderRow = await db.deliveryProfile.findFirstOrThrow({
    where: { user: { phone: "919000000011" } },
  });
  const assign = await action("adminAssignRider", { orderId, riderId: riderRow.id }, admin.cookie, `/admin/orders/${orderId}`);
  record(caseName, "Admin assign rider", assign.ok, assign.error ?? "");

  // Accept offer
  const offer = await db.deliveryAssignment.findFirst({
    where: { orderId, riderId: riderRow.id, status: "OFFERED" },
    orderBy: { offeredAt: "desc" },
  });
  if (!offer) {
    record(caseName, "Delivery partner assigned", false, "no OFFERED assignment");
    return;
  }
  const accept = await action("respondOffer", { assignmentId: offer.id, accept: "1" }, rider.cookie, `/delivery/assignments/${orderId}`);
  record(caseName, "Rider accepts offer", accept.ok, accept.error ?? "");
  // May still be READY_FOR_PICKUP until promote — then RIDER_ASSIGNED
  await new Promise((r) => setTimeout(r, 300));
  const afterAccept = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  record(
    caseName,
    "Delivery partner assigned",
    afterAccept.status === "RIDER_ASSIGNED" || afterAccept.riderId === riderRow.id,
    `status=${afterAccept.status}`,
  );

  // If still READY, promote by ensuring ready+rider
  if (afterAccept.status === "READY_FOR_PICKUP" && afterAccept.riderId) {
    // promoteIfRiderAccepted runs on accept when ready — if not, admin can force
    await action("adminOrderTransition", { orderId, to: "RIDER_ASSIGNED" }, admin.cookie, `/admin/orders/${orderId}`).catch(() => {});
  }
  await expectStatus(orderId, "RIDER_ASSIGNED", caseName, "Rider assigned status").catch(() => {});
  const st = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  if (st.status !== "RIDER_ASSIGNED") {
    // Accept path may leave READY until pickup UI — try pickup anyway if riderId set
    record(caseName, "Note", true, `continuing from ${st.status} with riderId=${st.riderId}`);
  }

  const pickup = await action("riderStep", { orderId, op: "pickup" }, rider.cookie, `/delivery/assignments/${orderId}`);
  record(caseName, "Picked up", pickup.ok, pickup.error ?? "");
  await expectStatus(orderId, "PICKED_UP", caseName, "Picked up status");

  const start = await action("riderStep", { orderId, op: "start" }, rider.cookie, `/delivery/assignments/${orderId}`);
  record(caseName, "Out for delivery", start.ok, start.error ?? "");
  await expectStatus(orderId, "OUT_FOR_DELIVERY", caseName, "Out for delivery status");

  const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  const done = await action(
    "completeDeliveryAction",
    { orderId, otp: order.deliveryOtp, codCollected: "on" },
    rider.cookie,
    `/delivery/assignments/${orderId}`,
  );
  record(caseName, "Delivered (OTP)", done.ok, done.error ?? "");
  await expectStatus(orderId, "DELIVERED", caseName, "Delivered status");
}

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("run against local/dev only");
  const health = await api("/api/health");
  if (health.json?.db !== "up") throw new Error("server not healthy: " + health.text);

  await db.otpCode.deleteMany({
    where: {
      phone: {
        in: ["919000000021", "919000000002", "919000000011", "91" + ADMIN_PHONE.replace(/\D/g, "").slice(-10)],
      },
    },
  });

  const customer = await login("9000000021", "Customer");
  // Laxmi Supermart vendor is demo phone …0002 (not …0001 / Rimjhim)
  const vendor = await login("9000000002", "Vendor");
  const rider = await login("9000000011", "Rider");
  const admin = await login(ADMIN_PHONE, "Admin");
  log(`Logins OK (admin redirect=${admin.user?.redirect})`);

  // Warm action pages
  for (const [p, s] of [
    ["/vendor/orders", vendor],
    ["/delivery", rider],
    ["/admin/orders", admin],
  ]) {
    await page(p, s.cookie);
  }

  const custUser = await db.user.findUniqueOrThrow({ where: { phone: "919000000021" } });
  let address = await db.address.findFirst({ where: { userId: custUser.id } });
  if (!address) throw new Error("Customer has no address — run db:seed-demo");

  const vendorShop = await db.shop.findFirstOrThrow({
    where: { slug: "laxmi-supermart", status: "ACTIVE", vendorId: { not: null } },
  });
  const vendorOwns = await db.shop.findFirst({
    where: { vendorId: { not: null }, slug: "laxmi-supermart" },
    include: { vendor: { include: { user: { select: { phone: true } } } } },
  });
  log(`Vendor shop ${vendorShop.name} owned by ${vendorOwns?.vendor?.user?.phone ?? "?"}`);

  // Pick a grocery with fruits for "no vendor" — temporarily detach vendor
  let noVendorShop = await db.shop.findFirst({
    where: { status: "ACTIVE", vendorId: null, products: { some: { active: true } } },
  });
  let restoredVendorId = null;
  let detachedShopId = null;
  if (!noVendorShop) {
    const candidate = await db.shop.findFirst({
      where: {
        status: "ACTIVE",
        slug: { not: "laxmi-supermart" },
        vendorId: { not: null },
        products: { some: { active: true, category: { slug: { in: ["vegetables", "fruits"] } } } },
      },
    });
    if (!candidate) {
      // fallback any non-laxmi shop
      const any = await db.shop.findFirstOrThrow({
        where: { status: "ACTIVE", slug: { not: "laxmi-supermart" }, vendorId: { not: null }, products: { some: { active: true } } },
      });
      restoredVendorId = any.vendorId;
      detachedShopId = any.id;
      await db.shop.update({ where: { id: any.id }, data: { vendorId: null } });
      noVendorShop = await db.shop.findUniqueOrThrow({ where: { id: any.id } });
      log(`Detached vendor from ${any.name} for no-vendor scenario (will restore)`);
    } else {
      restoredVendorId = candidate.vendorId;
      detachedShopId = candidate.id;
      await db.shop.update({ where: { id: candidate.id }, data: { vendorId: null } });
      noVendorShop = await db.shop.findUniqueOrThrow({ where: { id: candidate.id } });
      log(`Detached vendor from ${candidate.name} (fruits shop) for no-vendor scenario (will restore)`);
    }
  }

  try {
    await runVendorPath("ORDER-V1", { customer, vendor, rider, admin, shop: vendorShop, addressId: address.id });
    await runVendorPath("ORDER-V2", { customer, vendor, rider, admin, shop: vendorShop, addressId: address.id });
    await runNoVendorPath("ORDER-NV1", { customer, rider, admin, shop: noVendorShop, addressId: address.id });
    await runNoVendorPath("ORDER-NV2", { customer, rider, admin, shop: noVendorShop, addressId: address.id });
  } finally {
    if (detachedShopId && restoredVendorId) {
      await db.shop.update({ where: { id: detachedShopId }, data: { vendorId: restoredVendorId } });
      log(`Restored vendor on shop ${detachedShopId}`);
    }
  }

  const passed = results.filter((r) => r.ok).length;
  const failed = results.filter((r) => !r.ok);
  console.log(`\n======== SUMMARY ========`);
  console.log(`${passed} passed, ${failed.length} failed`);
  for (const f of failed) console.log(`FAIL [${f.caseName}] ${f.step}: ${f.detail}`);

  // Per-order final status
  console.log("\nFinal order statuses:");
  const recent = await db.order.findMany({
    orderBy: { createdAt: "desc" },
    take: 8,
    select: { orderNo: true, status: true, shop: { select: { name: true, vendorId: true } } },
  });
  for (const o of recent) {
    console.log(`  #${o.orderNo} ${o.status} @ ${o.shop.name} (vendorLinked=${!!o.shop.vendorId})`);
  }

  await db.$disconnect();
  process.exit(failed.length ? 1 : 0);
}

main().catch(async (e) => {
  console.error(e);
  await db.$disconnect();
  process.exit(1);
});
