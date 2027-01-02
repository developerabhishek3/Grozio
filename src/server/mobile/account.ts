import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { AuthError, assertRole, destroySession, getCurrentUser } from "@/lib/auth/session";
import { normalizeIndianMobile } from "@/lib/phone";
import { customerCancel, OrderError } from "@/server/services/orders";
import { notifyAdmins } from "@/server/notify";
import { serializeAddress, serializeOrder } from "./serialize";
import { getSettings } from "@/server/settings";
import { showCustomerSupport, showRiderContact, supportContacts } from "@/lib/order-contact";
import { customerCancelMode } from "@/server/order-state";
import type { OrderStatus } from "@prisma/client";

const ANY = ["CUSTOMER", "VENDOR", "DELIVERY", "SUBADMIN", "ADMIN"] as const;

const addressSchema = z.object({
  label: z.enum(["HOME", "OFFICE", "OTHER"]).default("HOME"),
  contactName: z.string().min(2).max(80),
  contactPhone: z.string(),
  house: z.string().min(1).max(80),
  locality: z.string().min(2).max(120),
  road: z.string().max(120).optional().nullable(),
  landmark: z.string().max(120).optional().nullable(),
  ward: z.string().max(40).optional().nullable(),
  city: z.string().max(60).default("Niwari"),
  pinCode: z.string().regex(/^\d{6}$/),
  instructions: z.string().max(300).optional().nullable(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  isDefault: z.boolean().optional(),
});

export async function mobileMe() {
  const user = await getCurrentUser();
  if (!user) return { ok: false as const, user: null };
  const row = await db.user.findUnique({ where: { id: user.id }, select: { promoCreditPaise: true, whatsappOptIn: true } });
  return {
    ok: true as const,
    user: {
      id: user.id,
      phone: user.phone,
      name: user.name,
      email: user.email,
      role: user.role,
      promoCreditPaise: row?.promoCreditPaise ?? 0,
      whatsappOptIn: row?.whatsappOptIn ?? false,
    },
  };
}

export async function mobileUpdateProfile(body: unknown) {
  const user = await assertRole([...ANY]);
  const data = z
    .object({
      name: z.string().min(2).max(80),
      email: z.string().email().optional().or(z.literal("")),
      whatsappOptIn: z.boolean().optional(),
    })
    .parse(body);
  await db.user.update({
    where: { id: user.id },
    data: { name: data.name, email: data.email || null, ...(data.whatsappOptIn != null ? { whatsappOptIn: data.whatsappOptIn } : {}) },
  });
  return { ok: true as const };
}

export async function mobileAddresses() {
  const user = await assertRole([...ANY]);
  const rows = await db.address.findMany({ where: { userId: user.id, deletedAt: null }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] });
  return { ok: true as const, addresses: rows.map(serializeAddress) };
}

export async function mobileSaveAddress(body: unknown, id?: string) {
  const user = await assertRole([...ANY]);
  const data = addressSchema.parse(body);
  const phone = normalizeIndianMobile(data.contactPhone);
  if (!phone) return { error: "Invalid mobile number", status: 400 as const };
  const count = await db.address.count({ where: { userId: user.id, deletedAt: null } });
  const isDefault = data.isDefault || count === 0;
  const saved = await db.$transaction(async (tx) => {
    if (isDefault) await tx.address.updateMany({ where: { userId: user.id }, data: { isDefault: false } });
    if (id) {
      const own = await tx.address.findFirst({ where: { id, userId: user.id, deletedAt: null } });
      if (!own) throw new OrderError("not_found");
      return tx.address.update({
        where: { id },
        data: {
          label: data.label,
          contactName: data.contactName,
          contactPhone: phone,
          house: data.house,
          locality: data.locality,
          road: data.road ?? null,
          landmark: data.landmark ?? null,
          ward: data.ward ?? null,
          city: data.city,
          pinCode: data.pinCode,
          instructions: data.instructions ?? null,
          lat: data.lat,
          lng: data.lng,
          isDefault,
        },
      });
    }
    return tx.address.create({
      data: {
        label: data.label,
        contactName: data.contactName,
        contactPhone: phone,
        house: data.house,
        locality: data.locality,
        road: data.road ?? null,
        landmark: data.landmark ?? null,
        ward: data.ward ?? null,
        city: data.city,
        pinCode: data.pinCode,
        instructions: data.instructions ?? null,
        lat: data.lat,
        lng: data.lng,
        isDefault,
        userId: user.id,
      },
    });
  });
  return { ok: true as const, address: serializeAddress(saved) };
}

export async function mobileDeleteAddress(id: string) {
  const user = await assertRole([...ANY]);
  await db.address.updateMany({ where: { id, userId: user.id }, data: { deletedAt: new Date(), isDefault: false } });
  return { ok: true as const };
}

export async function mobileOrders(page = 1) {
  const user = await assertRole([...ANY]);
  const size = 20;
  const skip = (Math.max(1, page) - 1) * size;
  const [rows, total] = await Promise.all([
    db.order.findMany({
      where: { customerId: user.id, placedAt: { not: null } },
      orderBy: { placedAt: "desc" },
      skip,
      take: size,
      include: { shop: true, items: true },
    }),
    db.order.count({ where: { customerId: user.id, placedAt: { not: null } } }),
  ]);
  return { ok: true as const, page, total, orders: rows.map((o) => serializeOrder(o, { includeOtp: false })) };
}

export async function mobileOrder(id: string) {
  const user = await getCurrentUser();
  if (!user) throw new AuthError("Please log in", 401);
  const order = await db.order.findUnique({
    where: { id },
    include: {
      shop: true,
      items: true,
      history: { orderBy: { createdAt: "asc" } },
      rider: { include: { user: { select: { phone: true } } } },
      review: true,
      refunds: { orderBy: { createdAt: "desc" } },
    },
  });
  if (!order) return { error: "Not found", status: 404 as const };
  const isOwner = order.customerId === user.id;
  const isStaff = user.role === "ADMIN" || user.role === "SUBADMIN";
  const isVendor = user.role === "VENDOR";
  if (!isOwner && !isStaff && !isVendor) return { error: "Forbidden", status: 403 as const };
  if (isVendor) {
    const profile = await db.vendorProfile.findUnique({ where: { userId: user.id } });
    const shop = profile ? await db.shop.findFirst({ where: { vendorId: profile.id } }) : null;
    if (!shop || shop.id !== order.shopId) return { error: "Forbidden", status: 403 as const };
  }
  const payload = serializeOrder(order, { includeOtp: isOwner || isStaff });
  const history = order.history.map((h) => ({
    fromStatus: h.fromStatus,
    toStatus: h.toStatus,
    note: h.note,
    createdAt: h.createdAt.toISOString(),
  }));
  if (!isOwner) {
    return { ok: true as const, order: payload, history };
  }
  const settings = await getSettings();
  const support = supportContacts(settings.brand);
  const riderVisible = showRiderContact(order.status, Boolean(order.rider?.user.phone));
  return {
    ok: true as const,
    order: {
      ...payload,
      support: showCustomerSupport(order.status) ? support : null,
      rider: riderVisible && order.rider ? { name: order.rider.fullName, phone: order.rider.user.phone } : null,
      cancelMode: customerCancelMode(order.status as OrderStatus),
      review: order.review ? { shopRating: order.review.shopRating, deliveryRating: order.review.deliveryRating, comment: order.review.comment } : null,
      refunds: order.refunds.map((r) => ({ id: r.id, amountPaise: r.amountPaise, status: r.status })),
    },
    history,
  };
}

export async function mobileDeleteAccount() {
  const user = await assertRole([...ANY]);
  if (user.role === "ADMIN") return { error: "Admin accounts cannot be deleted from the app.", status: 403 as const };
  const stamp = Date.now().toString(36);
  await db.$transaction(async (tx) => {
    await tx.session.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
    await tx.mobilePushToken.deleteMany({ where: { userId: user.id } });
    await tx.address.updateMany({ where: { userId: user.id, deletedAt: null }, data: { deletedAt: new Date(), isDefault: false } });
    await tx.user.update({
      where: { id: user.id },
      data: {
        status: "BLOCKED",
        blockedReason: "Account deleted by user",
        name: "Deleted user",
        email: null,
        phone: `deleted-${user.id.slice(-10)}-${stamp}`.slice(0, 32),
        whatsappOptIn: false,
        promoCreditPaise: 0,
      },
    });
  });
  await destroySession();
  return { ok: true as const };
}

export async function mobileCancelOrder(id: string, reason?: string) {
  const user = await assertRole([...ANY]);
  await customerCancel(id, user.id, (reason ?? "Cancelled by customer").slice(0, 200));
  return { ok: true as const };
}

export async function mobileReview(orderId: string, body: unknown) {
  const user = await assertRole([...ANY]);
  const data = z
    .object({
      shopRating: z.number().int().min(1).max(5),
      deliveryRating: z.number().int().min(1).max(5).optional().nullable(),
      comment: z.string().max(500).optional().nullable(),
    })
    .parse(body);
  const order = await db.order.findFirst({ where: { id: orderId, customerId: user.id, status: "DELIVERED" }, include: { review: true } });
  if (!order) throw new OrderError("not_found");
  if (order.review) return { error: "Already rated", status: 409 as const };
  await db.$transaction(async (tx) => {
    await tx.review.create({
      data: {
        orderId,
        userId: user.id,
        shopId: order.shopId,
        riderId: order.riderId,
        shopRating: data.shopRating,
        deliveryRating: data.deliveryRating ?? null,
        comment: data.comment ?? null,
      },
    });
    const s = await tx.review.aggregate({ where: { shopId: order.shopId, hidden: false }, _avg: { shopRating: true }, _count: true });
    await tx.shop.update({ where: { id: order.shopId }, data: { ratingAvg: s._avg.shopRating ?? 0, ratingCount: s._count } });
  });
  return { ok: true as const };
}

export async function mobileTickets() {
  const user = await assertRole([...ANY]);
  const tickets = await db.supportTicket.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 40,
    include: { messages: { orderBy: { createdAt: "asc" }, take: 20 } },
  });
  return {
    ok: true as const,
    tickets: tickets.map((t) => ({
      id: t.id,
      subject: t.subject,
      status: t.status,
      against: t.against,
      orderId: t.orderId,
      createdAt: t.createdAt.toISOString(),
      messages: t.messages.map((m) => ({ id: m.id, body: m.body, fromStaff: m.fromStaff, createdAt: m.createdAt.toISOString() })),
    })),
  };
}

export async function mobileCreateTicket(body: unknown) {
  const user = await assertRole([...ANY]);
  const data = z
    .object({
      subject: z.string().min(3).max(120),
      message: z.string().min(5).max(2000),
      against: z.enum(["PLATFORM", "SHOP", "RIDER", "PAYMENT"]).default("PLATFORM"),
      orderId: z.string().optional(),
    })
    .parse(body);
  if (data.orderId) {
    const own = await db.order.count({ where: { id: data.orderId, customerId: user.id } });
    if (!own) throw new OrderError("not_found");
  }
  const ticket = await db.supportTicket.create({
    data: { userId: user.id, orderId: data.orderId, against: data.against, subject: data.subject, messages: { create: { authorId: user.id, body: data.message } } },
  });
  await notifyAdmins("ticket.new", `New ticket: ${data.subject}`, data.message.slice(0, 120), `/admin/support?ticket=${ticket.id}`);
  return { ok: true as const, id: ticket.id };
}

export async function mobileReplyTicket(ticketId: string, body: unknown) {
  const user = await assertRole([...ANY]);
  const text = z.object({ body: z.string().min(1).max(2000) }).parse(body).body;
  const t = await db.supportTicket.findFirst({ where: { id: ticketId, userId: user.id } });
  if (!t) throw new OrderError("not_found");
  await db.ticketMessage.create({ data: { ticketId, authorId: user.id, body: text } });
  await db.supportTicket.update({
    where: { id: ticketId },
    data: { status: t.status === "RESOLVED" || t.status === "CLOSED" ? "OPEN" : t.status },
  });
  return { ok: true as const };
}
