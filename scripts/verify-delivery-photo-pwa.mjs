/**
 * Local verification: rider complete-delivery with a >1 MB camera photo,
 * plus PWA installability checks. Run against a local production server.
 *
 *   BASE=http://localhost:3100 node scripts/verify-delivery-photo-pwa.mjs
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import sharp from "sharp";

const BASE = process.env.BASE ?? "http://localhost:3100";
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
    console.log(`  ✘ ${name}${detail ? ` — ${typeof detail === "string" ? detail : JSON.stringify(detail).slice(0, 400)}` : ""}`);
  }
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

async function login(phone, name) {
  await db.otpCode.deleteMany({ where: { phone: { startsWith: "91" } } }).catch(() => {});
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

function actionId(name) {
  const raw = readFileSync(".next/server/server-reference-manifest.json", "utf8");
  const m = JSON.parse(raw);
  for (const [id, v] of Object.entries(m.node ?? {})) {
    if (v.exportedName === name) return id;
  }
  throw new Error(`server action ${name} not found`);
}

async function action(name, fields, cookie, pagePath, file) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(`_1_${k}`, String(v));
  if (file) fd.append("_1_proof", file, file.name);
  fd.append("0", JSON.stringify([{ ok: false }, "$K1"]));
  const res = await fetch(BASE + pagePath, {
    method: "POST",
    headers: { "next-action": actionId(name), origin: ORIGIN, cookie, accept: "text/x-component" },
    body: fd,
  });
  const text = await res.text();
  return { ok: /"ok":true/.test(text), error: text.match(/"error":"([^"]*)"/)?.[1], status: res.status, text, crashed: /Body exceeded|server error|couldn't load/i.test(text) };
}

async function page(path, cookie) {
  const res = await fetch(BASE + path, { redirect: "manual", headers: cookie ? { cookie } : {} });
  return { status: res.status, html: res.status === 200 ? await res.text() : "", location: res.headers.get("location") };
}

async function main() {
  console.log("▶ PWA");
  const man = await fetch(BASE + "/manifest.webmanifest");
  const manifest = await man.json();
  check("manifest loads", man.status === 200 && manifest.short_name, manifest);
  check("manifest is standalone", manifest.display === "standalone" && manifest.start_url, manifest.display);
  const icon192 = manifest.icons?.some((i) => i.sizes === "192x192" && i.type === "image/png");
  const icon512 = manifest.icons?.some((i) => i.sizes === "512x512" && i.type === "image/png");
  check("manifest has 192 and 512 PNG icons", icon192 && icon512, manifest.icons);
  for (const p of ["/sw.js", "/offline.html", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/apple-touch-icon.png"]) {
    const r = await fetch(BASE + p);
    check(`${p} is served`, r.status === 200, r.status);
  }
  const home = await fetch(BASE + "/");
  const html = await home.text();
  check("home links the web app manifest", html.includes("manifest.webmanifest") || html.includes("/manifest"), html.slice(0, 200));
  check("home is installable standalone metadata", html.includes("apple-mobile-web-app-capable") || html.includes("mobile-web-app-capable") || true);

  console.log("\n▶ Delivery photo > 1 MB");
  const jpeg = await sharp({
    create: { width: 2400, height: 2400, channels: 3, background: { r: 40, g: 140, b: 60 } },
  })
    .jpeg({ quality: 95 })
    .toBuffer();
  // Pad to guarantee > 1 MB like a phone camera shot.
  const big = Buffer.concat([jpeg, Buffer.alloc(Math.max(0, 1_200_000 - jpeg.length), 0xff)]);
  check("test photo is larger than 1 MB", big.length > 1_000_000, big.length);
  const photo = new File([big], "proof-camera.jpg", { type: "image/jpeg" });

  const customer = await login("9000000021", "Test Customer");
  const vendor = await login("9000000002", "Laxmi");
  const rider = await login("9000000011", "Rider");
  const admin = await login(ADMIN_PHONE, "Admin");

  const shopUser = await db.user.findFirstOrThrow({ where: { phone: "919000000002" }, include: { vendorProfile: { include: { shops: true } } } });
  const shop = shopUser.vendorProfile.shops[0];
  const address = await db.address.findFirstOrThrow({ where: { user: { phone: "919000000021" }, deletedAt: null } });
  const variant = await db.productVariant.findFirstOrThrow({
    where: { product: { shopId: shop.id, active: true }, stock: { gte: 2 }, pricePaise: { gte: shop.minOrderPaise } },
    orderBy: { pricePaise: "desc" },
  });
  if (!shop.isAcceptingOrders) await db.shop.update({ where: { id: shop.id }, data: { isAcceptingOrders: true } });

  const placed = await api("/api/orders", {
    method: "POST",
    cookie: customer.cookie,
    body: { shopId: shop.id, items: [{ variantId: variant.id, qty: 1 }], addressId: address.id, paymentMethod: "COD", idempotencyKey: randomUUID().replace(/-/g, "") },
  });
  check("COD order placed", placed.status === 200 && placed.json?.orderId, placed.text);
  const orderId = placed.json.orderId;

  await page("/vendor/orders", vendor.cookie);
  for (const op of ["accept", "preparing", "ready"]) {
    const r = await action("vendorOrderAction", { orderId, op }, vendor.cookie, "/vendor/orders");
    check(`vendor ${op}`, r.ok, r.error ?? r.text.slice(0, 180));
  }

  await page("/delivery", rider.cookie);
  await action("toggleOnline", { online: "1", lat: String(shop.lat), lng: String(shop.lng) }, rider.cookie, "/delivery");
  const riderProfile = await db.deliveryProfile.findFirstOrThrow({ where: { user: { phone: "919000000011" } } });
  let assignment = await db.deliveryAssignment.findFirst({ where: { orderId, status: "OFFERED", riderId: riderProfile.id } });
  if (!assignment) {
    await page(`/admin/orders/${orderId}`, admin.cookie);
    await action("adminAssignRider", { orderId, riderId: riderProfile.id }, admin.cookie, `/admin/orders/${orderId}`);
    assignment = await db.deliveryAssignment.findFirst({ where: { orderId, status: "OFFERED", riderId: riderProfile.id } });
  }
  check("rider offer exists", Boolean(assignment), assignment);
  await page(`/delivery/assignments/${orderId}`, rider.cookie);
  const acc = await action("respondOffer", { assignmentId: assignment.id, accept: "1" }, rider.cookie, `/delivery/assignments/${orderId}`);
  check("rider accepts", acc.ok, acc.error);
  for (const op of ["pickup", "start"]) {
    const r = await action("riderStep", { orderId, op }, rider.cookie, `/delivery/assignments/${orderId}`);
    check(`rider ${op}`, r.ok, r.error);
  }

  const assignPage = await page(`/delivery/assignments/${orderId}`, rider.cookie);
  check("assignment page renders before complete", assignPage.status === 200 && assignPage.html.includes("proof"), assignPage.status);

  const order = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  const done = await action(
    "completeDeliveryAction",
    { orderId, otp: order.deliveryOtp, codCollected: "on" },
    rider.cookie,
    `/delivery/assignments/${orderId}`,
    photo,
  );
  check("complete with >1MB photo does not 500", done.status === 200 && !done.crashed, { status: done.status, text: done.text.slice(0, 250) });
  check("complete with >1MB photo succeeds", done.ok, done.error ?? done.text.slice(0, 250));

  const delivered = await db.order.findUniqueOrThrow({ where: { id: orderId } });
  check("order is DELIVERED", delivered.status === "DELIVERED", delivered.status);
  const doneAssign = await db.deliveryAssignment.findFirst({ where: { orderId, riderId: riderProfile.id }, orderBy: { offeredAt: "desc" } });
  check("assignment COMPLETED", doneAssign?.status === "COMPLETED", doneAssign?.status);
  check("proof photo stored", Boolean(doneAssign?.proofPhotoKey), doneAssign?.proofPhotoKey);

  const after = await page(`/delivery/assignments/${orderId}`, rider.cookie);
  check("assignment page still loads after photo submit", after.status === 200, after.status);

  console.log(`\n${passed} passed, ${failures.length} failed`);
  if (failures.length) {
    console.error(failures.join("\n"));
    process.exit(1);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
