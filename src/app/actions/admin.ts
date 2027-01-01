"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { OrderStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { syncStandardQuantities } from "@/server/standard-quantities";
import { isRemovedShop } from "@/lib/removed-shops";
import { rupeesToPaise } from "@/lib/money";
import { normalizeIndianMobile } from "@/lib/phone";
import type { ActionResult } from "@/components/action-form";
import { fdFile, fdString, runAction } from "@/server/action-utils";
import { assertAdmin } from "@/server/admin";
import { notifyUser } from "@/server/notify";
import { publish } from "@/server/realtime";
import { getSettings, saveSettings, type PlatformSettings } from "@/server/settings";
import { parseSection, SETTINGS_FORM } from "@/server/settings-form";
import { publicUrl, saveUpload } from "@/server/storage";
import { slugify } from "@/server/vendor";
import { offerToRider } from "@/server/services/delivery";
import { postCodDeposit, postPayout, postRiderIncentive, riderBalance, vendorBalance } from "@/server/services/ledger";
import { adminEditOrder, OrderError, resolveCancelRequest, transitionOrder } from "@/server/services/orders";
import { adminInitiateRefund, completeManualRefund, decideRefund, processRefund } from "@/server/services/refunds";

const SHOP_TYPES = ["GROCERY", "GENERAL", "SWEETS", "RESTAURANT", "PHARMACY", "BAKERY", "FRUITS_VEGETABLES", "STATIONERY", "OTHER"] as const;
const id = (fd: FormData, k = "id") => z.string().min(1).parse(fdString(fd, k));
const amount = (fd: FormData, k = "amount") => rupeesToPaise(z.coerce.number().positive().max(10_000_000).parse(fdString(fd, k)));

/** `datetime-local` values carry no zone; admins enter Asia/Kolkata wall time. */
function istLocal(v: string | undefined) {
  return v && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? `${v}:00+05:30` : v;
}

async function revokeSessions(userId: string) {
  await db.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
}

// ------------------------------------------------------------------ shops

export async function adminSaveShop(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { log } = await assertAdmin();
    const shopId = fdString(fd, "id");
    const d = z
      .object({
        name: z.string().min(2).max(80),
        nameHi: z.string().max(80).optional(),
        type: z.enum(SHOP_TYPES),
        addressLine: z.string().min(3).max(200),
        landmark: z.string().max(120).optional(),
        pinCode: z.string().regex(/^\d{6}$/),
        lat: z.coerce.number().min(-90).max(90),
        lng: z.coerce.number().min(-180).max(180),
        zoneId: z.string().optional(),
        commissionPct: z.coerce.number().min(0).max(50),
        minOrder: z.coerce.number().min(0).max(10000),
        deliveryRadiusKm: z.coerce.number().min(0.5).max(20),
        prepTimeMinutes: z.coerce.number().int().min(1).max(180),
        acceptanceTimeoutSec: z.coerce.number().int().min(30).max(3600),
        gstin: z.string().max(15).optional(),
        fssaiNo: z.string().max(20).optional(),
        drugLicenceNo: z.string().max(60).optional(),
        contactPhone: z.string().optional(),
        publicListingNote: z.string().max(300).optional(),
        featured: z.boolean(),
      })
      .parse({
        name: fdString(fd, "name"),
        nameHi: fdString(fd, "nameHi"),
        type: fdString(fd, "type"),
        addressLine: fdString(fd, "addressLine"),
        landmark: fdString(fd, "landmark"),
        pinCode: fdString(fd, "pinCode") ?? "472442",
        lat: fdString(fd, "pinLat"),
        lng: fdString(fd, "pinLng"),
        zoneId: fdString(fd, "zoneId"),
        commissionPct: fdString(fd, "commissionPct") ?? "8",
        minOrder: fdString(fd, "minOrder") ?? "99",
        deliveryRadiusKm: fdString(fd, "deliveryRadiusKm") ?? "3",
        prepTimeMinutes: fdString(fd, "prepTimeMinutes") ?? "15",
        acceptanceTimeoutSec: fdString(fd, "acceptanceTimeoutSec") ?? "180",
        gstin: fdString(fd, "gstin")?.toUpperCase(),
        fssaiNo: fdString(fd, "fssaiNo"),
        drugLicenceNo: fdString(fd, "drugLicenceNo"),
        contactPhone: fdString(fd, "contactPhone"),
        publicListingNote: fdString(fd, "publicListingNote"),
        featured: fd.get("featured") === "on",
      });
    const phone = d.contactPhone ? normalizeIndianMobile(d.contactPhone) : null;
    if (d.contactPhone && !phone) return { ok: false, error: "Invalid contact phone" };
    const data = {
      name: d.name,
      nameHi: d.nameHi ?? null,
      type: d.type,
      addressLine: d.addressLine,
      landmark: d.landmark ?? null,
      pinCode: d.pinCode,
      lat: d.lat,
      lng: d.lng,
      zoneId: d.zoneId ?? null,
      commissionBps: Math.round(d.commissionPct * 100),
      minOrderPaise: rupeesToPaise(d.minOrder),
      deliveryRadiusKm: d.deliveryRadiusKm,
      prepTimeMinutes: d.prepTimeMinutes,
      acceptanceTimeoutSec: d.acceptanceTimeoutSec,
      gstin: d.gstin ?? null,
      fssaiNo: d.fssaiNo ?? null,
      drugLicenceNo: d.drugLicenceNo ?? null,
      contactPhone: phone,
      publicListingNote: d.publicListingNote ?? null,
      featured: d.featured,
    };
    const image = fdFile(fd, "image");
    const imageUrl = image ? publicUrl((await saveUpload(image, "pub")).key) : undefined;
    if (shopId) {
      const before = await db.shop.findUniqueOrThrow({ where: { id: shopId } });
      const after = await db.shop.update({ where: { id: shopId }, data: { ...data, ...(imageUrl ? { imageUrl } : {}) } });
      await log("shop.update", "shop", shopId, before, after);
      revalidatePath(`/admin/shops/${shopId}`);
      return { ok: true, message: "✓" };
    }
    const town = await db.town.findFirstOrThrow({ where: { active: true }, orderBy: { createdAt: "asc" } });
    const shop = await db.shop.create({ data: { ...data, imageUrl: imageUrl ?? null, townId: town.id, slug: slugify(d.name), status: "LEAD", openingHours: {} } });
    await log("shop.create_lead", "shop", shop.id, undefined, shop);
    return { ok: true, redirect: `/admin/shops/${shop.id}` };
  });
}

/** Status/verification changes. Activation requires an attached, owner-verified vendor (PRD §5.2). */
export async function adminShopStatus(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { log } = await assertAdmin();
    const shopId = id(fd);
    const op = fdString(fd, "op");
    const shop = await db.shop.findUniqueOrThrow({ where: { id: shopId }, include: { vendor: true } });
    const patch: Prisma.ShopUpdateInput = {};
    if (isRemovedShop(shop.slug) && (op === "activate" || op === "pending")) {
      return { ok: false, error: "This shop has been removed from the store." };
    }
    if (op === "verifyOwner") patch.ownerVerified = true;
    else if (op === "unverifyOwner") patch.ownerVerified = false;
    else if (op === "verifyCompliance") patch.complianceVerified = true;
    else if (op === "unverifyCompliance") patch.complianceVerified = false;
    else if (op === "activate") {
      if (!shop.vendorId) return { ok: false, error: "Attach a vendor account before activating" };
      if (!shop.ownerVerified) return { ok: false, error: "Verify the owner before activating" };
      patch.status = "ACTIVE";
    } else if (op === "suspend") patch.status = "SUSPENDED";
    else if (op === "deactivate") patch.status = "DEACTIVATED";
    else if (op === "pending") patch.status = "PENDING";
    else throw new OrderError("invalid_transition");
    const after = await db.shop.update({ where: { id: shopId }, data: patch });
    await log(`shop.${op}`, "shop", shopId, { status: shop.status, ownerVerified: shop.ownerVerified, complianceVerified: shop.complianceVerified }, patch);
    if (shop.vendor && (op === "activate" || op === "suspend")) {
      await notifyUser(shop.vendor.userId, `shop.${op}`, op === "activate" ? "Your shop is live on DwaarTak! 🎉" : "Your shop has been suspended", op === "activate" ? "Customers can now order from you." : "Contact DwaarTak support.", "/vendor");
    }
    void after;
    revalidatePath(`/admin/shops/${shopId}`);
    return { ok: true, message: "✓" };
  });
}

/** Links a LEAD (or vendor-less) shop to a vendor login by mobile number. */
export async function adminAttachVendor(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { log } = await assertAdmin();
    const shopId = id(fd);
    const phone = normalizeIndianMobile(fdString(fd, "phone") ?? "");
    const ownerName = z.string().min(2).max(80).parse(fdString(fd, "ownerName"));
    if (!phone) return { ok: false, error: "Invalid mobile number" };
    const shop = await db.shop.findUniqueOrThrow({ where: { id: shopId } });
    if (shop.vendorId) return { ok: false, error: "Shop already has a vendor" };
    const existing = await db.user.findUnique({ where: { phone } });
    if (existing && existing.role !== "CUSTOMER" && existing.role !== "VENDOR") return { ok: false, error: `This number is a ${existing.role} account` };
    await db.$transaction(async (tx) => {
      const user = existing ? await tx.user.update({ where: { id: existing.id }, data: { role: "VENDOR", name: existing.name ?? ownerName } }) : await tx.user.create({ data: { phone, name: ownerName, role: "VENDOR" } });
      const profile = (await tx.vendorProfile.findUnique({ where: { userId: user.id } })) ?? (await tx.vendorProfile.create({ data: { userId: user.id, ownerName } }));
      await tx.shop.update({ where: { id: shopId }, data: { vendorId: profile.id, status: shop.status === "LEAD" ? "PENDING" : shop.status, contactPhone: shop.contactPhone ?? phone } });
    });
    if (existing) await revokeSessions(existing.id);
    await log("shop.attach_vendor", "shop", shopId, { vendorId: null }, { phone, ownerName });
    revalidatePath(`/admin/shops/${shopId}`);
    return { ok: true, message: "✓ Vendor attached — they can log in with this mobile number" };
  });
}

export async function adminReviewDocument(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user, log } = await assertAdmin();
    const docId = id(fd);
    const status = z.enum(["VERIFIED", "REJECTED"]).parse(fdString(fd, "status"));
    const before = await db.shopDocument.findUniqueOrThrow({ where: { id: docId } });
    await db.shopDocument.update({ where: { id: docId }, data: { status, notes: fdString(fd, "notes"), reviewedBy: user.id, reviewedAt: new Date() } });
    await log(`document.${status.toLowerCase()}`, "shop_document", docId, { status: before.status }, { status });
    revalidatePath(`/admin/shops/${before.shopId}`);
    return { ok: true };
  });
}

export async function adminToggleProduct(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { log } = await assertAdmin();
    const p = await db.product.findUniqueOrThrow({ where: { id: id(fd) } });
    await db.product.update({ where: { id: p.id }, data: { adminDisabled: !p.adminDisabled } });
    await log(p.adminDisabled ? "product.admin_enable" : "product.admin_disable", "product", p.id);
    revalidatePath(`/admin/shops/${p.shopId}`);
    revalidatePath(`/products/${p.id}`);
    return { ok: true };
  });
}

/** Super Admin can edit any shop's catalogue (price, stock, name, etc.), including shops with no vendor login. */
export async function adminSaveProduct(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user, log } = await assertAdmin();
    const productId = id(fd);
    const existing = await db.product.findUniqueOrThrow({ where: { id: productId }, include: { shop: true } });
    const p = z
      .object({
        name: z.string().min(2).max(120),
        nameHi: z.string().max(120).optional(),
        categoryId: z.string().min(1),
        brand: z.string().max(60).optional(),
        description: z.string().max(1000).optional(),
        descriptionHi: z.string().max(1000).optional(),
        taxRate: z.coerce.number().refine((v) => [0, 5, 12, 18, 28].includes(v), "GST rate must be 0, 5, 12, 18 or 28"),
        hsnCode: z.string().max(10).optional(),
        tags: z.string().max(300).optional(),
        isVeg: z.enum(["", "veg", "nonveg"]),
        active: z.boolean(),
        requiresPrescription: z.boolean(),
      })
      .parse({
        name: fdString(fd, "name"),
        nameHi: fdString(fd, "nameHi"),
        categoryId: fdString(fd, "categoryId"),
        brand: fdString(fd, "brand"),
        description: fdString(fd, "description"),
        descriptionHi: fdString(fd, "descriptionHi"),
        taxRate: fdString(fd, "taxRate") ?? "0",
        hsnCode: fdString(fd, "hsnCode"),
        tags: fdString(fd, "tags"),
        isVeg: fdString(fd, "isVeg") ?? "",
        active: fd.get("active") === "on",
        requiresPrescription: fd.get("requiresPrescription") === "on",
      });
    const category = await db.category.findUnique({ where: { id: p.categoryId } });
    if (!category || !category.active) return { ok: false, error: "Invalid category" };
    if (category.restricted && existing.shop.type !== "PHARMACY") {
      return { ok: false, error: "This category is restricted to verified pharmacies" };
    }

    const col = (k: string) => fd.getAll(k).map((v) => String(v).trim());
    const ids = col("v_id");
    const labels = col("v_label");
    const rows = labels
      .map((label, i) => ({
        id: ids[i] || undefined,
        label,
        unit: col("v_unit")[i] || "pc",
        price: col("v_price")[i],
        mrp: col("v_mrp")[i],
        stock: col("v_stock")[i],
        sku: col("v_sku")[i] || null,
        low: col("v_low")[i],
      }))
      .filter((r) => r.id || r.label);
    const variants = rows.map((r) =>
      z
        .object({
          id: z.string().optional(),
          label: z.string().max(40),
          unit: z.string().max(10),
          pricePaise: z.number().int().positive("Price is required"),
          mrpPaise: z.number().int().positive().nullable(),
          stock: z.number().int().min(0).max(100000),
          sku: z.string().max(40).nullable(),
          lowStockThreshold: z.number().int().min(0).max(1000),
        })
        .parse({
          id: r.id,
          label: r.label,
          unit: r.unit,
          pricePaise: r.price ? rupeesToPaise(z.coerce.number().min(0).max(1_000_000).parse(r.price)) : 0,
          mrpPaise: r.mrp ? rupeesToPaise(z.coerce.number().min(0).max(1_000_000).parse(r.mrp)) : null,
          stock: Number(r.stock || 0),
          sku: r.sku,
          lowStockThreshold: Number(r.low || 5),
        }),
    );
    const live = variants.filter((v) => v.label);
    if (live.length === 0) return { ok: false, error: "Add at least one variant with a price" };
    for (const v of live) if (v.mrpPaise && v.mrpPaise < v.pricePaise) return { ok: false, error: `MRP must be ≥ price (${v.label})` };

    const image = fdFile(fd, "image");
    const imageUrl = image ? publicUrl((await saveUpload(image, "pub")).key) : undefined;
    const productData = {
      name: p.name,
      nameHi: p.nameHi ?? null,
      categoryId: p.categoryId,
      brand: p.brand ?? null,
      description: p.description ?? null,
      descriptionHi: p.descriptionHi ?? null,
      taxRateBps: p.taxRate * 100,
      hsnCode: p.hsnCode ?? null,
      tags: (p.tags ?? "")
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 20),
      isVeg: p.isVeg === "" ? null : p.isVeg === "veg",
      active: p.active,
      requiresPrescription: category.restricted ? p.requiresPrescription : false,
      ...(imageUrl ? { imageUrl } : {}),
    };

    await db.$transaction(async (tx) => {
      const before = await tx.productVariant.findMany({ where: { productId } });
      await tx.product.update({ where: { id: productId }, data: productData });
      for (const [i, v] of variants.entries()) {
        if (v.id) {
          const cur = await tx.productVariant.findFirst({ where: { id: v.id, productId } });
          if (!cur) throw new OrderError("not_found");
          if (!v.label) {
            await tx.productVariant.update({ where: { id: v.id }, data: { active: false } });
            continue;
          }
          await tx.productVariant.update({
            where: { id: v.id },
            data: {
              label: v.label,
              unit: v.unit,
              pricePaise: v.pricePaise,
              mrpPaise: v.mrpPaise,
              stock: v.stock,
              sku: v.sku,
              lowStockThreshold: v.lowStockThreshold,
              active: true,
              sortOrder: i,
            },
          });
          if (cur.stock !== v.stock) {
            await tx.inventoryMovement.create({
              data: { variantId: v.id, delta: v.stock - cur.stock, reason: "MANUAL", actorId: user.id },
            });
          }
        } else if (v.label) {
          const nv = await tx.productVariant.create({
            data: {
              productId,
              label: v.label,
              unit: v.unit,
              pricePaise: v.pricePaise,
              mrpPaise: v.mrpPaise,
              stock: v.stock,
              sku: v.sku,
              lowStockThreshold: v.lowStockThreshold,
              sortOrder: i,
            },
          });
          if (v.stock) {
            await tx.inventoryMovement.create({
              data: { variantId: nv.id, delta: v.stock, reason: "MANUAL", actorId: user.id },
            });
          }
        }
      }
      await syncStandardQuantities(tx, productId, before);
    });

    await log("product.admin_update", "product", productId, undefined, {
      name: p.name,
      prices: live.map((v) => ({ label: v.label, pricePaise: v.pricePaise, stock: v.stock })),
    });
    revalidatePath(`/admin/shops/${existing.shopId}`);
    revalidatePath(`/admin/products/${productId}`);
    revalidatePath(`/products/${productId}`);
    revalidatePath(`/shops/${existing.shop.slug}`);
    return { ok: true, message: "Product updated" };
  });
}

// ------------------------------------------------------------------ orders

export async function adminOrderTransition(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user, log } = await assertAdmin();
    const orderId = id(fd, "orderId");
    const to = fdString(fd, "to") as OrderStatus;
    const reason = fdString(fd, "reason")?.slice(0, 200);
    const op = fdString(fd, "op");
    if (op === "approveCancel" || op === "declineCancel") await resolveCancelRequest(orderId, op === "approveCancel", "ADMIN", user.id);
    else if (op === "unassign") {
      const o = await db.order.findUniqueOrThrow({ where: { id: orderId } });
      await db.deliveryAssignment.updateMany({ where: { orderId, status: { in: ["OFFERED", "ACCEPTED"] } }, data: { status: "CANCELLED", respondedAt: new Date() } });
      await db.order.update({ where: { id: orderId }, data: { riderId: null } });
      if (o.status === "RIDER_ASSIGNED") await transitionOrder(orderId, "READY_FOR_PICKUP", "ADMIN", user.id, { note: "Rider unassigned by admin" });
    } else await transitionOrder(orderId, to, "ADMIN", user.id, { reason: reason ?? "Updated by Super Admin" });
    await log(`order.${op ?? to}`, "order", orderId, undefined, { to, reason });
    revalidatePath(`/admin/orders/${orderId}`);
    return { ok: true, message: "✓" };
  });
}

export async function adminAssignRider(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user, log } = await assertAdmin();
    const orderId = id(fd, "orderId");
    const riderId = id(fd, "riderId");
    await offerToRider(orderId, riderId, "MANUAL", user.id);
    await log("order.assign_rider", "order", orderId, undefined, { riderId });
    revalidatePath(`/admin/orders/${orderId}`);
    return { ok: true, message: "✓ Offer sent to rider" };
  });
}

export async function adminEditOrderAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user } = await assertAdmin();
    const orderId = id(fd, "orderId");
    const contactPhone = fdString(fd, "contactPhone");
    const phone = contactPhone ? normalizeIndianMobile(contactPhone) : undefined;
    if (contactPhone && !phone) return { ok: false, error: "Invalid phone" };
    await adminEditOrder(orderId, user.id, { instructions: fdString(fd, "instructions") ?? "", landmark: fdString(fd, "landmark") ?? "", contactPhone: phone ?? undefined });
    revalidatePath(`/admin/orders/${orderId}`);
    return { ok: true, message: "✓" };
  });
}

export async function adminRefundOrder(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user } = await assertAdmin();
    const orderId = id(fd, "orderId");
    const reason = z.string().min(3).max(200).parse(fdString(fd, "reason"));
    await adminInitiateRefund(orderId, user.id, amount(fd), reason, fd.get("chargeVendor") === "on");
    revalidatePath(`/admin/orders/${orderId}`);
    return { ok: true, message: "✓ Refund initiated" };
  });
}

// ------------------------------------------------------------------ refunds

export async function adminDecideRefund(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user } = await assertAdmin();
    const approve = fdString(fd, "decision") === "approve";
    await decideRefund(id(fd), approve, user.id, {
      amountPaise: fdString(fd, "amount") ? amount(fd) : undefined,
      chargeVendor: fd.get("chargeVendor") === "on",
      notes: fdString(fd, "notes"),
    });
    revalidatePath("/admin/refunds");
    return { ok: true };
  });
}

export async function adminRetryRefund(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user, log } = await assertAdmin();
    const r = await db.refund.findUniqueOrThrow({ where: { id: id(fd) } });
    if (r.status !== "FAILED") return { ok: false, error: "Only failed refunds can be retried" };
    await db.refund.update({ where: { id: r.id }, data: { status: "APPROVED", gatewayRefundId: null } });
    await log("refund.retry", "refund", r.id);
    await processRefund(r.id, user.id);
    revalidatePath("/admin/refunds");
    return { ok: true };
  });
}

export async function adminCompleteManualRefund(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user } = await assertAdmin();
    const reference = z.string().min(3).max(60).parse(fdString(fd, "reference"));
    await completeManualRefund(id(fd), user.id, reference);
    revalidatePath("/admin/refunds");
    return { ok: true };
  });
}

// ------------------------------------------------------------------ customers

export async function adminSetUserStatus(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user, log } = await assertAdmin();
    const userId = id(fd);
    if (userId === user.id) return { ok: false, error: "You can't block yourself" };
    const status = z.enum(["ACTIVE", "BLOCKED"]).parse(fdString(fd, "status"));
    const reason = fdString(fd, "reason")?.slice(0, 200) ?? null;
    const before = await db.user.findUniqueOrThrow({ where: { id: userId } });
    await db.user.update({ where: { id: userId }, data: { status, blockedReason: status === "BLOCKED" ? reason : null } });
    if (status === "BLOCKED") {
      await revokeSessions(userId);
      await db.deliveryProfile.updateMany({ where: { userId }, data: { isOnline: false } });
    }
    await log(`user.${status.toLowerCase()}`, "user", userId, { status: before.status }, { status, reason });
    revalidatePath(`/admin/customers/${userId}`);
    return { ok: true };
  });
}

export async function adminAdjustPromoCredit(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { log } = await assertAdmin();
    const userId = id(fd);
    const delta = rupeesToPaise(z.coerce.number().min(-100000).max(100000).parse(fdString(fd, "delta")));
    const memo = z.string().min(3).max(200).parse(fdString(fd, "memo"));
    const res = await db.user.updateMany({ where: { id: userId, promoCreditPaise: { gte: Math.max(0, -delta) } }, data: { promoCreditPaise: { increment: delta } } });
    if (res.count !== 1) return { ok: false, error: "Credit can't go below zero" };
    await log("user.promo_credit", "user", userId, undefined, { deltaPaise: delta, memo });
    revalidatePath(`/admin/customers/${userId}`);
    return { ok: true, message: "✓" };
  });
}

// ------------------------------------------------------------------ delivery partners

export async function adminRiderUpdate(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { log } = await assertAdmin();
    const riderId = id(fd);
    const op = fdString(fd, "op");
    const r = await db.deliveryProfile.findUniqueOrThrow({ where: { id: riderId } });
    let patch: Prisma.DeliveryProfileUpdateInput;
    if (op === "verify") patch = { verificationStatus: "VERIFIED" };
    else if (op === "reject") patch = { verificationStatus: "REJECTED", isOnline: false };
    else if (op === "deactivate") patch = { active: false, isOnline: false };
    else if (op === "activate") patch = { active: true };
    else if (op === "offline") patch = { isOnline: false };
    else if (op === "rate") {
      const v = fdString(fd, "perDelivery");
      patch = { perDeliveryPaise: v ? rupeesToPaise(z.coerce.number().min(0).max(1000).parse(v)) : null };
    } else throw new OrderError("invalid_transition");
    await db.deliveryProfile.update({ where: { id: riderId }, data: patch });
    await log(`rider.${op}`, "delivery_profile", riderId, { verificationStatus: r.verificationStatus, active: r.active, perDeliveryPaise: r.perDeliveryPaise }, patch);
    if (op === "verify") await notifyUser(r.userId, "rider.verified", "You're verified! 🎉", "Go online to start receiving deliveries. / ऑनलाइन होकर डिलीवरी पाना शुरू करें।", "/delivery");
    revalidatePath(`/admin/delivery/${riderId}`);
    return { ok: true, message: "✓" };
  });
}

export async function adminCodDeposit(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user, log } = await assertAdmin();
    const riderId = id(fd);
    const amt = amount(fd);
    const bal = await riderBalance(riderId);
    if (amt > bal.codHeld) return { ok: false, error: `Rider holds only ₹${bal.codHeld / 100}` };
    const memo = fdString(fd, "memo")?.slice(0, 200);
    await db.$transaction((tx) => postCodDeposit(tx, riderId, amt, user.id, memo));
    await log("rider.cod_deposit", "delivery_profile", riderId, undefined, { amountPaise: amt, memo });
    revalidatePath(`/admin/delivery/${riderId}`);
    revalidatePath("/admin/finance");
    return { ok: true, message: "✓" };
  });
}

export async function adminRiderIncentive(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user, log } = await assertAdmin();
    const riderId = id(fd);
    const amt = amount(fd);
    const memo = z.string().min(3).max(200).parse(fdString(fd, "memo"));
    await db.$transaction((tx) => postRiderIncentive(tx, riderId, amt, user.id, memo));
    await log("rider.incentive", "delivery_profile", riderId, undefined, { amountPaise: amt, memo });
    revalidatePath(`/admin/delivery/${riderId}`);
    return { ok: true, message: "✓" };
  });
}

/** Records a payout made outside the system (bank/UPI transfer) and debits the ledger. */
export async function adminRecordPayout(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user, log } = await assertAdmin();
    const party = z.enum(["VENDOR", "RIDER"]).parse(fdString(fd, "party"));
    const targetId = id(fd, "targetId");
    const amt = amount(fd);
    const reference = z.string().min(3).max(80).parse(fdString(fd, "reference"));
    const available = party === "VENDOR" ? (await vendorBalance(targetId)).balance : (await riderBalance(targetId)).balance;
    if (amt > available) return { ok: false, error: `Amount exceeds the balance due (₹${available / 100})` };
    if (party === "VENDOR") {
      const shop = await db.shop.findUniqueOrThrow({ where: { id: targetId }, include: { vendor: true } });
      if (!shop.vendor?.bankVerified) return { ok: false, error: "Verify the vendor's payout account (bank/UPI) first" };
    }
    const payout = await db.$transaction(async (tx) => {
      const p = await tx.payout.create({
        data: { party, shopId: party === "VENDOR" ? targetId : null, riderId: party === "RIDER" ? targetId : null, amountPaise: amt, status: "PAID", reference, notes: fdString(fd, "notes"), createdById: user.id, paidAt: new Date() },
      });
      await postPayout(tx, p, user.id);
      return p;
    });
    await log("payout.record", "payout", payout.id, undefined, payout);
    revalidatePath("/admin/finance");
    return { ok: true, message: "✓ Payout recorded" };
  });
}

export async function adminVerifyVendorBank(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { log } = await assertAdmin();
    const profileId = id(fd);
    const verified = fdString(fd, "verified") === "1";
    await db.vendorProfile.update({ where: { id: profileId }, data: { bankVerified: verified } });
    await log(verified ? "vendor.bank_verify" : "vendor.bank_unverify", "vendor_profile", profileId);
    revalidatePath("/admin/finance");
    return { ok: true };
  });
}

// ------------------------------------------------------------------ catalogue, zones, promotions

export async function adminSaveCategory(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { log } = await assertAdmin();
    const d = z
      .object({
        slug: z.string().regex(/^[a-z0-9-]{2,40}$/, "slug: lowercase letters, digits, dashes"),
        name: z.string().min(2).max(60),
        nameHi: z.string().min(1).max(60),
        icon: z.string().min(1).max(8),
        sortOrder: z.coerce.number().int().min(0).max(999),
        restricted: z.boolean(),
        active: z.boolean(),
      })
      .parse({
        slug: fdString(fd, "slug"),
        name: fdString(fd, "name"),
        nameHi: fdString(fd, "nameHi"),
        icon: fdString(fd, "icon") ?? "🛒",
        sortOrder: fdString(fd, "sortOrder") ?? "0",
        restricted: fd.get("restricted") === "on",
        active: fd.get("active") === "on",
      });
    const catId = fdString(fd, "id");
    const saved = catId ? await db.category.update({ where: { id: catId }, data: d }) : await db.category.create({ data: d });
    await log(catId ? "category.update" : "category.create", "category", saved.id, undefined, d);
    revalidatePath("/admin/categories");
    return { ok: true, message: "✓" };
  });
}

export async function adminSaveZone(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { log } = await assertAdmin();
    const d = z
      .object({
        name: z.string().min(2).max(60),
        nameHi: z.string().max(60).optional(),
        anchorNote: z.string().max(200).optional(),
        centerLat: z.coerce.number().min(-90).max(90),
        centerLng: z.coerce.number().min(-180).max(180),
        radiusKm: z.coerce.number().min(0.2).max(20),
        fee: z.string().optional(),
        active: z.boolean(),
      })
      .parse({
        name: fdString(fd, "name"),
        nameHi: fdString(fd, "nameHi"),
        anchorNote: fdString(fd, "anchorNote"),
        centerLat: fdString(fd, "centerLat"),
        centerLng: fdString(fd, "centerLng"),
        radiusKm: fdString(fd, "radiusKm"),
        fee: fdString(fd, "fee"),
        active: fd.get("active") === "on",
      });
    const { fee, ...rest } = d;
    const data = { ...rest, nameHi: rest.nameHi ?? null, anchorNote: rest.anchorNote ?? null, deliveryFeePaise: fee ? rupeesToPaise(Number(fee)) : null };
    const zoneId = fdString(fd, "id");
    let saved;
    if (zoneId) {
      const before = await db.serviceZone.findUniqueOrThrow({ where: { id: zoneId } });
      saved = await db.serviceZone.update({ where: { id: zoneId }, data });
      await log("zone.update", "service_zone", zoneId, before, saved);
    } else {
      const town = await db.town.findFirstOrThrow({ where: { active: true }, orderBy: { createdAt: "asc" } });
      saved = await db.serviceZone.create({ data: { ...data, townId: town.id } });
      await log("zone.create", "service_zone", saved.id, undefined, saved);
    }
    revalidatePath("/admin/zones");
    return { ok: true, message: "✓" };
  });
}

export async function adminSaveCoupon(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { log } = await assertAdmin();
    const d = z
      .object({
        code: z.string().regex(/^[A-Z0-9]{3,20}$/, "Code: 3–20 letters/digits"),
        description: z.string().min(3).max(200),
        descriptionHi: z.string().max(200).optional(),
        type: z.enum(["PERCENT", "FLAT", "FREE_DELIVERY"]),
        value: z.coerce.number().min(0).max(100000),
        maxDiscount: z.string().optional(),
        minOrder: z.coerce.number().min(0).max(100000),
        shopId: z.string().optional(),
        categoryId: z.string().optional(),
        firstOrderOnly: z.boolean(),
        startsAt: z.coerce.date(),
        endsAt: z.coerce.date(),
        usageLimit: z.string().optional(),
        perUserLimit: z.coerce.number().int().min(1).max(100),
        active: z.boolean(),
      })
      .parse({
        code: fdString(fd, "code")?.toUpperCase(),
        description: fdString(fd, "description"),
        descriptionHi: fdString(fd, "descriptionHi"),
        type: fdString(fd, "type"),
        value: fdString(fd, "value") ?? "0",
        maxDiscount: fdString(fd, "maxDiscount"),
        minOrder: fdString(fd, "minOrder") ?? "0",
        shopId: fdString(fd, "shopId"),
        categoryId: fdString(fd, "categoryId"),
        firstOrderOnly: fd.get("firstOrderOnly") === "on",
        startsAt: istLocal(fdString(fd, "startsAt")),
        endsAt: istLocal(fdString(fd, "endsAt")),
        usageLimit: fdString(fd, "usageLimit"),
        perUserLimit: fdString(fd, "perUserLimit") ?? "1",
        active: fd.get("active") === "on",
      });
    if (d.type === "PERCENT" && (d.value <= 0 || d.value > 100)) return { ok: false, error: "Percent must be 1–100" };
    if (d.endsAt <= d.startsAt) return { ok: false, error: "End must be after start" };
    const data = {
      code: d.code,
      description: d.description,
      descriptionHi: d.descriptionHi ?? null,
      type: d.type,
      value: d.type === "FLAT" ? rupeesToPaise(d.value) : Math.round(d.value),
      maxDiscountPaise: d.maxDiscount ? rupeesToPaise(Number(d.maxDiscount)) : null,
      minOrderPaise: rupeesToPaise(d.minOrder),
      shopId: d.shopId ?? null,
      categoryId: d.categoryId ?? null,
      firstOrderOnly: d.firstOrderOnly,
      startsAt: d.startsAt,
      endsAt: d.endsAt,
      usageLimit: d.usageLimit ? Number(d.usageLimit) : null,
      perUserLimit: d.perUserLimit,
      active: d.active,
      autoExpired: d.active ? false : undefined,
    };
    const couponId = fdString(fd, "id");
    const saved = couponId ? await db.coupon.update({ where: { id: couponId }, data }) : await db.coupon.create({ data });
    await log(couponId ? "coupon.update" : "coupon.create", "coupon", saved.id, undefined, data);
    revalidatePath("/admin/promotions");
    return { ok: true, message: "✓" };
  });
}

export async function adminToggleLaunchOffer(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { log } = await assertAdmin();
    const enable = fd.get("enable") === "1";
    const coupon = await db.coupon.findUnique({ where: { code: "FIRST100" } });
    if (!coupon) return { ok: false, error: "FIRST100 coupon is not configured" };
    const saved = await db.coupon.update({
      where: { id: coupon.id },
      data: enable ? { active: true, autoExpired: false } : { active: false },
    });
    await log(enable ? "coupon.launch_enable" : "coupon.launch_disable", "coupon", saved.id, { active: coupon.active }, { active: saved.active });
    revalidatePath("/admin/promotions");
    revalidatePath("/admin");
    return { ok: true, message: enable ? "FIRST100 enabled" : "FIRST100 disabled" };
  });
}

export async function adminSaveBanner(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { log } = await assertAdmin();
    const d = z
      .object({
        title: z.string().min(2).max(80),
        titleHi: z.string().max(80).optional(),
        subtitle: z.string().max(120).optional(),
        subtitleHi: z.string().max(120).optional(),
        bgColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        link: z
          .string()
          .regex(/^\/[^/]/, "Link must be an internal path like /offers")
          .optional(),
        sortOrder: z.coerce.number().int().min(0).max(999),
        active: z.boolean(),
      })
      .parse({
        title: fdString(fd, "title"),
        titleHi: fdString(fd, "titleHi"),
        subtitle: fdString(fd, "subtitle"),
        subtitleHi: fdString(fd, "subtitleHi"),
        bgColor: fdString(fd, "bgColor") ?? "#F8CB46",
        link: fdString(fd, "link"),
        sortOrder: fdString(fd, "sortOrder") ?? "0",
        active: fd.get("active") === "on",
      });
    const image = fdFile(fd, "image");
    const imageUrl = image ? publicUrl((await saveUpload(image, "pub")).key) : undefined;
    const bannerId = fdString(fd, "id");
    const data = { ...d, titleHi: d.titleHi ?? null, subtitle: d.subtitle ?? null, subtitleHi: d.subtitleHi ?? null, link: d.link ?? null, ...(imageUrl ? { imageUrl } : {}) };
    const saved = bannerId ? await db.banner.update({ where: { id: bannerId }, data }) : await db.banner.create({ data });
    await log(bannerId ? "banner.update" : "banner.create", "banner", saved.id, undefined, data);
    revalidatePath("/admin/promotions");
    return { ok: true, message: "✓" };
  });
}

// ------------------------------------------------------------------ settings

export async function adminSaveSettings(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user, log } = await assertAdmin();
    const section = fdString(fd, "section") as keyof PlatformSettings;
    const def = SETTINGS_FORM[section];
    if (!def) return { ok: false, error: "Unknown section" };
    let parsed: Record<string, unknown>;
    try {
      parsed = parseSection(def.fields, fd);
    } catch (e) {
      return { ok: false, error: (e as Error).message };
    }
    const current = await getSettings();
    const next = { ...current[section], ...parsed } as PlatformSettings[typeof section];
    await saveSettings(section, next, user.id);
    await log(`settings.${section}`, "setting", section, current[section], next);
    revalidatePath("/", "layout");
    return { ok: true, message: "✓ Saved" };
  });
}

// ------------------------------------------------------------------ support & reviews

export async function adminReplyTicket(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user, log } = await assertAdmin();
    const ticketId = id(fd, "ticketId");
    const body = fdString(fd, "body");
    const status = z.enum(["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"]).parse(fdString(fd, "status") ?? "IN_PROGRESS");
    const t = await db.supportTicket.findUniqueOrThrow({ where: { id: ticketId } });
    if (body) await db.ticketMessage.create({ data: { ticketId, authorId: user.id, fromStaff: true, body: body.slice(0, 2000) } });
    await db.supportTicket.update({ where: { id: ticketId }, data: { status } });
    if (status !== t.status) await log("ticket.status", "support_ticket", ticketId, { status: t.status }, { status });
    if (body || status !== t.status) await notifyUser(t.userId, "ticket.reply", `Support: ${t.subject}`, body?.slice(0, 120) ?? status, `/account/support?ticket=${ticketId}`);
    revalidatePath("/admin/support");
    return { ok: true };
  });
}

export async function adminToggleReview(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { log } = await assertAdmin();
    const r = await db.review.findUniqueOrThrow({ where: { id: id(fd) } });
    await db.$transaction(async (tx) => {
      await tx.review.update({ where: { id: r.id }, data: { hidden: !r.hidden } });
      const s = await tx.review.aggregate({ where: { shopId: r.shopId, hidden: false }, _avg: { shopRating: true }, _count: true });
      await tx.shop.update({ where: { id: r.shopId }, data: { ratingAvg: s._avg.shopRating ?? 0, ratingCount: s._count } });
    });
    await log(r.hidden ? "review.unhide" : "review.hide", "review", r.id);
    revalidatePath("/admin/reviews");
    return { ok: true };
  });
}

/** Broadcast a test realtime event to the current admin (verifies SSE end-to-end). */
export async function adminPing(): Promise<ActionResult> {
  return runAction(async () => {
    const { user } = await assertAdmin();
    await publish({ type: "ping", userIds: [user.id], title: "Realtime OK ✓", body: new Date().toISOString() });
    return { ok: true, message: "Sent — watch for the toast" };
  });
}
