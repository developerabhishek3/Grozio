"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Prisma, ShopType } from "@prisma/client";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { assertRole, refreshSessionRole } from "@/lib/auth/session";
import { rupeesToPaise } from "@/lib/money";
import type { ActionResult } from "@/components/action-form";
import { fdFile, fdString, runAction } from "@/server/action-utils";
import { audit } from "@/server/audit";
import { notifyAdmins } from "@/server/notify";
import { getSettings } from "@/server/settings";
import { FOOD_TYPES } from "@/server/shop-availability";
import { publicUrl, saveUpload } from "@/server/storage";
import { getDefaultTown } from "@/server/store";
import { OrderError, resolveCancelRequest, transitionOrder } from "@/server/services/orders";
import { assertVendorShop, hoursFromForm, parseCsv, slugify } from "@/server/vendor";

const SHOP_TYPES = ["GROCERY", "GENERAL", "SWEETS", "RESTAURANT", "PHARMACY", "BAKERY", "FRUITS_VEGETABLES", "STATIONERY", "OTHER"] as const;
const DOC_TYPES = ["SHOP_PHOTO", "GST", "FSSAI", "DRUG_LICENCE", "ID_PROOF", "BANK_PROOF", "OTHER"] as const;

const money = z.coerce.number().min(0).max(1_000_000);

// ------------------------------------------------------------------ registration

export async function registerVendor(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertRole(["CUSTOMER", "VENDOR", "ADMIN"]);
    const existing = await db.vendorProfile.findUnique({ where: { userId: user.id }, include: { shops: true } });
    if (existing?.shops.length) return { ok: true, redirect: user.role === "ADMIN" ? "/admin/shops" : "/vendor" };

    const data = z
      .object({
        ownerName: z.string().min(2).max(80),
        shopName: z.string().min(2).max(80),
        shopNameHi: z.string().max(80).optional(),
        type: z.enum(SHOP_TYPES),
        addressLine: z.string().min(5).max(200),
        landmark: z.string().max(120).optional(),
        pinCode: z.string().regex(/^\d{6}$/),
        lat: z.coerce.number().min(-90).max(90),
        lng: z.coerce.number().min(-180).max(180),
        regNo: z.string().max(40).optional(),
        // Empty optional fields must be omitted — "" fails .optional().regex(...) in Zod.
        gstin: z.string().regex(/^[0-9A-Z]{15}$/, "GSTIN must be exactly 15 characters (or leave blank)").optional(),
        fssai: z.string().regex(/^\d{14}$/, "FSSAI number must be exactly 14 digits (or leave blank)").optional(),
        drugLicence: z.string().max(60).optional(),
        bankName: z.string().max(80).optional(),
        bankAccount: z.string().regex(/^\d{6,18}$/, "Account number must be 6–18 digits (or leave blank)").optional(),
        ifsc: z.string().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, "Invalid IFSC (or leave blank)").optional(),
        upi: z.string().regex(/^[\w.\-]{2,}@[a-zA-Z]{2,}$/i, "Invalid UPI ID (or leave blank)").optional(),
        radius: z.coerce.number().min(0.5).max(15),
      })
      .parse({
        ownerName: fdString(fd, "ownerName"),
        shopName: fdString(fd, "shopName"),
        shopNameHi: fdString(fd, "shopNameHi"),
        type: fdString(fd, "type"),
        addressLine: fdString(fd, "addressLine"),
        landmark: fdString(fd, "landmark"),
        pinCode: fdString(fd, "pinCode") ?? "472442",
        lat: fdString(fd, "pinLat"),
        lng: fdString(fd, "pinLng"),
        regNo: fdString(fd, "regNo"),
        gstin: fdString(fd, "gstin")?.toUpperCase(),
        fssai: fdString(fd, "fssai"),
        drugLicence: fdString(fd, "drugLicence"),
        bankName: fdString(fd, "bankName"),
        bankAccount: fdString(fd, "bankAccount")?.replace(/\s/g, ""),
        ifsc: fdString(fd, "ifsc")?.toUpperCase(),
        upi: fdString(fd, "upi"),
        radius: fdString(fd, "radius") ?? "3",
      });
    if (FOOD_TYPES.includes(data.type as ShopType) && !data.fssai) return { ok: false, error: "FSSAI licence number is required for food businesses / खाद्य व्यवसाय के लिए FSSAI नंबर ज़रूरी है" };
    if (data.type === "PHARMACY" && !data.drugLicence) return { ok: false, error: "Drug licence number is required for pharmacies / फ़ार्मेसी के लिए ड्रग लाइसेंस ज़रूरी है" };

    const town = await getDefaultTown();
    if (!town) throw new OrderError("not_found");

    const photo = fdFile(fd, "photo");
    const photoKey = photo ? (await saveUpload(photo, "pub")).key : null;
    const docs: { type: string; key: string; mime: string }[] = [];
    for (const [field, type] of [
      ["docGst", "GST"],
      ["docFssai", "FSSAI"],
      ["docDrug", "DRUG_LICENCE"],
      ["docId", "ID_PROOF"],
    ] as const) {
      const f = fdFile(fd, field);
      if (f) {
        const up = await saveUpload(f, "priv", true);
        docs.push({ type, key: up.key, mime: up.mime });
      }
    }
    const categoryIds = fd.getAll("cat").map(String).slice(0, 10);

    // Never demote ADMIN_PHONES — same browser/session is often used to test both portals.
    const keepAdmin = env.adminPhones.includes(user.phone) || user.role === "ADMIN";
    const nextRole = keepAdmin ? ("ADMIN" as const) : ("VENDOR" as const);

    const shop = await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { role: nextRole, name: user.name ?? data.ownerName } });
      const profile =
        existing ??
        (await tx.vendorProfile.create({
          data: {
            userId: user.id,
            ownerName: data.ownerName,
            businessRegNo: data.regNo,
            bankAccountName: data.bankName,
            bankAccountLast4: data.bankAccount?.slice(-4),
            bankIfsc: data.ifsc,
            upiId: data.upi,
          },
        }));
      const shop = await tx.shop.create({
        data: {
          vendorId: profile.id,
          townId: town.id,
          name: data.shopName,
          nameHi: data.shopNameHi,
          slug: slugify(data.shopName),
          type: data.type,
          addressLine: data.addressLine,
          landmark: data.landmark,
          pinCode: data.pinCode,
          lat: data.lat,
          lng: data.lng,
          contactPhone: user.phone,
          gstin: data.gstin,
          fssaiNo: data.fssai,
          drugLicenceNo: data.drugLicence,
          deliveryRadiusKm: data.radius,
          openingHours: hoursFromForm(fd),
          imageUrl: publicUrl(photoKey),
          status: "PENDING",
          categories: { create: categoryIds.map((categoryId) => ({ categoryId })) },
          documents: {
            create: [...docs.map((d) => ({ type: d.type, fileKey: d.key, mimeType: d.mime })), ...(photoKey ? [{ type: "SHOP_PHOTO", fileKey: photoKey, mimeType: "image/jpeg" }] : [])],
          },
        },
      });
      await audit({ actorId: user.id, actorRole: nextRole, action: "shop.register", entity: "shop", entityId: shop.id, after: { name: shop.name, type: shop.type } }, tx);
      return shop;
    });
    await refreshSessionRole(user.sessionId, user.id, nextRole);
    await notifyAdmins("shop.registered", `New shop registration: ${shop.name}`, `${data.ownerName} · ${data.type}`, `/admin/shops/${shop.id}`);
    return { ok: true, redirect: keepAdmin ? "/admin/shops" : "/vendor?registered=1" };
  });
}

// ------------------------------------------------------------------ products

export async function saveProduct(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user, shop } = await assertVendorShop();
    const id = fdString(fd, "id");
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
    if (category.restricted && shop.type !== "PHARMACY") return { ok: false, error: "This category is restricted to verified pharmacies / यह श्रेणी केवल सत्यापित फ़ार्मेसी के लिए है" };

    // Variant rows: parallel arrays from the form.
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
          pricePaise: r.price ? rupeesToPaise(money.parse(r.price)) : 0,
          mrpPaise: r.mrp ? rupeesToPaise(money.parse(r.mrp)) : null,
          stock: Number(r.stock || 0),
          sku: r.sku,
          lowStockThreshold: Number(r.low || 5),
        }),
    );
    const live = variants.filter((v) => v.label);
    if (live.length === 0) return { ok: false, error: "Add at least one variant (e.g. 1 kg) with a price / कम से कम एक वैरिएंट जोड़ें" };
    for (const v of live) if (v.mrpPaise && v.mrpPaise < v.pricePaise) return { ok: false, error: `MRP must be ≥ price (${v.label}) / MRP कीमत से कम नहीं हो सकता` };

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

    const productId = await db.$transaction(async (tx) => {
      let pid = id;
      if (pid) {
        const own = await tx.product.findFirst({ where: { id: pid, shopId: shop.id } });
        if (!own) throw new OrderError("not_found");
        await tx.product.update({ where: { id: pid }, data: productData });
      } else {
        pid = (await tx.product.create({ data: { ...productData, shopId: shop.id } })).id;
      }
      for (const [i, v] of variants.entries()) {
        if (v.id) {
          const cur = await tx.productVariant.findFirst({ where: { id: v.id, productId: pid } });
          if (!cur) throw new OrderError("not_found");
          if (!v.label) {
            await tx.productVariant.update({ where: { id: v.id }, data: { active: false } });
            continue;
          }
          await tx.productVariant.update({
            where: { id: v.id },
            data: { label: v.label, unit: v.unit, pricePaise: v.pricePaise, mrpPaise: v.mrpPaise, stock: v.stock, sku: v.sku, lowStockThreshold: v.lowStockThreshold, active: true, sortOrder: i },
          });
          if (cur.stock !== v.stock) await tx.inventoryMovement.create({ data: { variantId: v.id, delta: v.stock - cur.stock, reason: "MANUAL", actorId: user.id } });
        } else {
          const nv = await tx.productVariant.create({
            data: { productId: pid, label: v.label, unit: v.unit, pricePaise: v.pricePaise, mrpPaise: v.mrpPaise, stock: v.stock, sku: v.sku, lowStockThreshold: v.lowStockThreshold, sortOrder: i },
          });
          if (v.stock) await tx.inventoryMovement.create({ data: { variantId: nv.id, delta: v.stock, reason: "MANUAL", actorId: user.id } });
        }
      }
      return pid;
    });
    revalidatePath("/vendor/products");
    return { ok: true, message: "✓", redirect: id ? undefined : `/vendor/products/${productId}?saved=1` };
  });
}

export async function toggleProduct(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { shop } = await assertVendorShop();
    const id = fdString(fd, "id")!;
    const p = await db.product.findFirst({ where: { id, shopId: shop.id } });
    if (!p) throw new OrderError("not_found");
    await db.product.update({ where: { id }, data: { active: !p.active } });
    revalidatePath("/vendor/products");
    return { ok: true };
  });
}

export async function updateStock(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user, shop } = await assertVendorShop();
    const variantId = fdString(fd, "variantId")!;
    const stock = z.coerce.number().int().min(0).max(100000).parse(fdString(fd, "stock"));
    const v = await db.productVariant.findFirst({ where: { id: variantId, product: { shopId: shop.id } } });
    if (!v) throw new OrderError("not_found");
    // Conditional on the stock we read so a concurrent order reservation isn't overwritten silently.
    const res = await db.productVariant.updateMany({ where: { id: variantId, stock: v.stock }, data: { stock } });
    if (res.count !== 1) return { ok: false, error: "Stock just changed due to an order — refresh and retry / स्टॉक अभी बदला है, रीफ़्रेश करें" };
    if (stock !== v.stock) await db.inventoryMovement.create({ data: { variantId, delta: stock - v.stock, reason: "MANUAL", actorId: user.id } });
    revalidatePath("/vendor/inventory");
    return { ok: true, message: "✓" };
  });
}

/** CSV columns: name,name_hi,category_slug,brand,variant_label,unit,price,mrp,stock,sku,barcode,tax_rate,description */
export async function importProductsCsv(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user, shop } = await assertVendorShop();
    const file = fdFile(fd, "csv");
    if (!file) return { ok: false, error: "Choose a CSV file" };
    if (file.size > 1_000_000) return { ok: false, error: "CSV must be under 1 MB" };
    const rows = parseCsv(await file.text());
    if (rows.length < 2) return { ok: false, error: "CSV has no data rows" };
    const header = rows[0].map((h) => h.trim().toLowerCase());
    const idx = (k: string) => header.indexOf(k);
    for (const k of ["name", "category_slug", "variant_label", "price"]) if (idx(k) < 0) return { ok: false, error: `Missing column: ${k}` };
    if (rows.length > 1001) return { ok: false, error: "Max 1000 rows per import" };

    const cats = new Map((await db.category.findMany({ where: { active: true } })).map((c) => [c.slug, c]));
    const errors: string[] = [];
    let created = 0;
    let updated = 0;
    for (const [n, r] of rows.slice(1).entries()) {
      const get = (k: string) => (idx(k) >= 0 ? (r[idx(k)] ?? "").trim() : "");
      const line = n + 2;
      try {
        const name = get("name");
        const cat = cats.get(get("category_slug"));
        const label = get("variant_label");
        const price = Number(get("price"));
        const mrp = get("mrp") ? Number(get("mrp")) : null;
        const stock = get("stock") ? Number(get("stock")) : 0;
        const tax = get("tax_rate") ? Number(get("tax_rate")) : 0;
        if (!name || name.length > 120) throw new Error("name");
        if (!cat) throw new Error("category_slug");
        if (cat.restricted && shop.type !== "PHARMACY") throw new Error("restricted category");
        if (!label) throw new Error("variant_label");
        if (!(price > 0) || price > 1_000_000) throw new Error("price");
        if (mrp !== null && !(mrp >= price)) throw new Error("mrp");
        if (!Number.isInteger(stock) || stock < 0) throw new Error("stock");
        if (![0, 5, 12, 18, 28].includes(tax)) throw new Error("tax_rate");
        await db.$transaction(async (tx) => {
          let product = await tx.product.findFirst({ where: { shopId: shop.id, name: { equals: name, mode: "insensitive" } } });
          if (!product) {
            product = await tx.product.create({
              data: { shopId: shop.id, name, nameHi: get("name_hi") || null, categoryId: cat.id, brand: get("brand") || null, description: get("description") || null, taxRateBps: tax * 100 },
            });
          }
          const existing = await tx.productVariant.findFirst({ where: { productId: product.id, label } });
          const data = { unit: get("unit") || "pc", pricePaise: rupeesToPaise(price), mrpPaise: mrp ? rupeesToPaise(mrp) : null, sku: get("sku") || null, barcode: get("barcode") || null, active: true };
          if (existing) {
            await tx.productVariant.update({ where: { id: existing.id }, data: { ...data, stock } });
            if (stock !== existing.stock) await tx.inventoryMovement.create({ data: { variantId: existing.id, delta: stock - existing.stock, reason: "CSV_IMPORT", actorId: user.id } });
            updated++;
          } else {
            const v = await tx.productVariant.create({ data: { ...data, productId: product.id, label, stock } });
            if (stock) await tx.inventoryMovement.create({ data: { variantId: v.id, delta: stock, reason: "CSV_IMPORT", actorId: user.id } });
            created++;
          }
        });
      } catch (e) {
        errors.push(`Row ${line}: ${(e as Error).message}`);
      }
    }
    revalidatePath("/vendor/products");
    const summary = `Created ${created}, updated ${updated}${errors.length ? `, ${errors.length} errors — ${errors.slice(0, 5).join("; ")}` : ""}`;
    return errors.length && !created && !updated ? { ok: false, error: summary } : { ok: true, message: summary };
  });
}

// ------------------------------------------------------------------ orders

const REJECT_REASONS: Record<string, string> = {
  OUT_OF_STOCK: "Items out of stock",
  SHOP_CLOSING: "Shop closing",
  TOO_BUSY: "Shop too busy",
  OTHER: "Rejected by shop",
};

export async function vendorOrderAction(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user, shop } = await assertVendorShop();
    const orderId = fdString(fd, "orderId")!;
    const op = fdString(fd, "op");
    const order = await db.order.findFirst({ where: { id: orderId, shopId: shop.id } });
    if (!order) throw new OrderError("not_found");
    if (op === "accept") await transitionOrder(orderId, "ACCEPTED", "VENDOR", user.id);
    else if (op === "reject") {
      const code = fdString(fd, "reason") ?? "OTHER";
      const note = fdString(fd, "note")?.slice(0, 200);
      await transitionOrder(orderId, "REJECTED", "VENDOR", user.id, { reason: [REJECT_REASONS[code] ?? REJECT_REASONS.OTHER, note].filter(Boolean).join(" — ") });
    } else if (op === "preparing") await transitionOrder(orderId, "PREPARING", "VENDOR", user.id);
    else if (op === "ready") await transitionOrder(orderId, "READY_FOR_PICKUP", "VENDOR", user.id);
    else if (op === "approveCancel") await resolveCancelRequest(orderId, true, "VENDOR", user.id);
    else if (op === "declineCancel") await resolveCancelRequest(orderId, false, "VENDOR", user.id);
    else throw new OrderError("invalid_transition");
    revalidatePath("/vendor/orders");
    revalidatePath("/vendor");
    return { ok: true, message: "✓" };
  });
}

// ------------------------------------------------------------------ shop settings

export async function toggleAccepting(): Promise<ActionResult> {
  return runAction(async () => {
    const { user, shop } = await assertVendorShop();
    await db.shop.update({ where: { id: shop.id }, data: { isAcceptingOrders: !shop.isAcceptingOrders } });
    await audit({ actorId: user.id, actorRole: "VENDOR", action: shop.isAcceptingOrders ? "shop.pause" : "shop.resume", entity: "shop", entityId: shop.id });
    revalidatePath("/vendor", "layout");
    return { ok: true };
  });
}

export async function saveShopSettings(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user, shop } = await assertVendorShop();
    const settings = await getSettings();
    const d = z
      .object({
        nameHi: z.string().max(80).optional(),
        description: z.string().max(500).optional(),
        descriptionHi: z.string().max(500).optional(),
        landmark: z.string().max(120).optional(),
        prepTimeMinutes: z.coerce.number().int().min(5).max(120),
        deliveryRadiusKm: z.coerce.number().min(0.5).max(settings.delivery.maxDistanceKm),
        minOrder: z.coerce.number().min(settings.orders.minOrderPaise / 100).max(5000),
      })
      .parse({
        nameHi: fdString(fd, "nameHi"),
        description: fdString(fd, "description"),
        descriptionHi: fdString(fd, "descriptionHi"),
        landmark: fdString(fd, "landmark"),
        prepTimeMinutes: fdString(fd, "prepTimeMinutes"),
        deliveryRadiusKm: fdString(fd, "deliveryRadiusKm"),
        minOrder: fdString(fd, "minOrder"),
      });
    const image = fdFile(fd, "image");
    const imageUrl = image ? publicUrl((await saveUpload(image, "pub")).key) : undefined;
    const after = {
      nameHi: d.nameHi ?? null,
      description: d.description ?? null,
      descriptionHi: d.descriptionHi ?? null,
      landmark: d.landmark ?? null,
      prepTimeMinutes: d.prepTimeMinutes,
      deliveryRadiusKm: d.deliveryRadiusKm,
      minOrderPaise: rupeesToPaise(d.minOrder),
      openingHours: hoursFromForm(fd) as Prisma.InputJsonValue,
      ...(imageUrl ? { imageUrl } : {}),
    };
    await db.shop.update({ where: { id: shop.id }, data: after });
    await audit({
      actorId: user.id,
      actorRole: "VENDOR",
      action: "shop.settings",
      entity: "shop",
      entityId: shop.id,
      before: { prepTimeMinutes: shop.prepTimeMinutes, deliveryRadiusKm: shop.deliveryRadiusKm, minOrderPaise: shop.minOrderPaise, openingHours: shop.openingHours },
      after,
    });
    revalidatePath("/vendor", "layout");
    return { ok: true, message: "✓" };
  });
}

export async function uploadShopDocument(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { shop } = await assertVendorShop();
    const type = z.enum(DOC_TYPES).parse(fdString(fd, "type"));
    const file = fdFile(fd, "file");
    if (!file) return { ok: false, error: "Choose a file" };
    const up = await saveUpload(file, "priv", true);
    await db.shopDocument.create({ data: { shopId: shop.id, type, fileKey: up.key, mimeType: up.mime } });
    await notifyAdmins("shop.document", `Document uploaded: ${shop.name}`, type, `/admin/shops/${shop.id}`);
    revalidatePath("/vendor/settings");
    return { ok: true, message: "✓" };
  });
}

export async function saveBankDetails(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const { user, profile } = await assertVendorShop();
    const d = z
      .object({
        bankName: z.string().min(2).max(80),
        bankAccount: z.string().regex(/^\d{6,18}$/).optional(),
        ifsc: z.string().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/).optional(),
        upi: z.string().regex(/^[\w.\-]{2,}@[a-zA-Z]{2,}$/).optional(),
      })
      .parse({ bankName: fdString(fd, "bankName"), bankAccount: fdString(fd, "bankAccount")?.replace(/\s/g, ""), ifsc: fdString(fd, "ifsc")?.toUpperCase(), upi: fdString(fd, "upi") });
    const after = {
      bankAccountName: d.bankName,
      bankAccountLast4: d.bankAccount ? d.bankAccount.slice(-4) : profile.bankAccountLast4,
      bankIfsc: d.ifsc ?? profile.bankIfsc,
      upiId: d.upi ?? profile.upiId,
      bankVerified: false,
    };
    await db.vendorProfile.update({ where: { id: profile.id }, data: after });
    await audit({ actorId: user.id, actorRole: "VENDOR", action: "vendor.bank", entity: "vendor_profile", entityId: profile.id, before: { last4: profile.bankAccountLast4, ifsc: profile.bankIfsc, upi: profile.upiId }, after });
    await notifyAdmins("vendor.bank", "Vendor bank details changed", `${profile.ownerName} — re-verify before next payout`, `/admin/finance`);
    revalidatePath("/vendor/finance");
    return { ok: true, message: "✓" };
  });
}