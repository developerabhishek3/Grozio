"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { assertRole } from "@/lib/auth/session";
import { normalizeIndianMobile } from "@/lib/phone";
import type { ActionResult } from "@/components/action-form";
import { fdString, runAction } from "@/server/action-utils";
import { customerCancel, OrderError } from "@/server/services/orders";
import { notifyAdmins } from "@/server/notify";

const ANY = ["CUSTOMER", "VENDOR", "DELIVERY", "SUBADMIN", "ADMIN"] as const;

const addressSchema = z.object({
  label: z.enum(["HOME", "OFFICE", "OTHER"]),
  contactName: z.string().min(2).max(80),
  contactPhone: z.string(),
  house: z.string().min(1).max(80),
  locality: z.string().min(2).max(120),
  road: z.string().max(120).optional(),
  landmark: z.string().max(120).optional(),
  ward: z.string().max(40).optional(),
  city: z.string().max(60).default("Niwari"),
  pinCode: z.string().regex(/^\d{6}$/),
  instructions: z.string().max(300).optional(),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  isDefault: z.boolean(),
});

export async function saveAddress(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertRole([...ANY]);
    if (!fdString(fd, "pinLat") || !fdString(fd, "pinLng")) return { ok: false, error: "📍 Please mark your location on the map / मैप पर लोकेशन चुनें" };
    const data = addressSchema.parse({
      label: fdString(fd, "label") ?? "HOME",
      contactName: fdString(fd, "contactName"),
      contactPhone: fdString(fd, "contactPhone"),
      house: fdString(fd, "house"),
      locality: fdString(fd, "locality"),
      road: fdString(fd, "road"),
      landmark: fdString(fd, "landmark"),
      ward: fdString(fd, "ward"),
      city: fdString(fd, "city") ?? "Niwari",
      pinCode: fdString(fd, "pinCode") ?? "472442",
      instructions: fdString(fd, "instructions"),
      lat: fdString(fd, "pinLat"),
      lng: fdString(fd, "pinLng"),
      isDefault: fd.get("isDefault") === "on",
    });
    const phone = normalizeIndianMobile(data.contactPhone);
    if (!phone) return { ok: false, error: "Invalid mobile number / अमान्य मोबाइल नंबर" };
    const id = fdString(fd, "id");
    const count = await db.address.count({ where: { userId: user.id, deletedAt: null } });
    const isDefault = data.isDefault || count === 0;
    const saved = await db.$transaction(async (tx) => {
      if (isDefault) await tx.address.updateMany({ where: { userId: user.id }, data: { isDefault: false } });
      if (id) {
        const own = await tx.address.findFirst({ where: { id, userId: user.id } });
        if (!own) throw new OrderError("not_found");
        return tx.address.update({ where: { id }, data: { ...data, contactPhone: phone, isDefault } });
      }
      return tx.address.create({ data: { ...data, contactPhone: phone, isDefault, userId: user.id } });
    });
    revalidatePath("/account/addresses");
    revalidatePath("/checkout");
    const back = fdString(fd, "returnTo");
    return { ok: true, message: "✓", redirect: back && back.startsWith("/") ? `${back}${back.includes("?") ? "&" : "?"}address=${saved.id}` : undefined };
  });
}

export async function deleteAddress(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertRole([...ANY]);
    const id = fdString(fd, "id")!;
    await db.address.updateMany({ where: { id, userId: user.id }, data: { deletedAt: new Date(), isDefault: false } });
    revalidatePath("/account/addresses");
  });
}

export async function updateProfile(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertRole([...ANY]);
    const data = z
      .object({ name: z.string().min(2).max(80), email: z.string().email().optional().or(z.literal("")), whatsappOptIn: z.boolean() })
      .parse({ name: fdString(fd, "name"), email: fdString(fd, "email") ?? "", whatsappOptIn: fd.get("whatsappOptIn") === "on" });
    await db.user.update({ where: { id: user.id }, data: { name: data.name, email: data.email || null, whatsappOptIn: data.whatsappOptIn } });
    revalidatePath("/account");
  });
}

export async function cancelMyOrder(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertRole([...ANY]);
    const reason = fdString(fd, "reason") ?? "Cancelled by customer";
    await customerCancel(fdString(fd, "orderId")!, user.id, reason.slice(0, 200));
    revalidatePath(`/orders/${fdString(fd, "orderId")}`);
    return { ok: true, message: "✓" };
  });
}

export async function submitReview(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertRole([...ANY]);
    const orderId = fdString(fd, "orderId")!;
    const shopRating = z.coerce.number().int().min(1).max(5).parse(fdString(fd, "shopRating"));
    const deliveryRating = fdString(fd, "deliveryRating") ? z.coerce.number().int().min(1).max(5).parse(fdString(fd, "deliveryRating")) : null;
    const comment = fdString(fd, "comment")?.slice(0, 500);
    const order = await db.order.findFirst({ where: { id: orderId, customerId: user.id, status: "DELIVERED" }, include: { review: true } });
    if (!order) throw new OrderError("not_found");
    if (order.review) return { ok: false, error: "Already rated" };
    await db.$transaction(async (tx) => {
      await tx.review.create({ data: { orderId, userId: user.id, shopId: order.shopId, riderId: order.riderId, shopRating, deliveryRating, comment } });
      const s = await tx.review.aggregate({ where: { shopId: order.shopId, hidden: false }, _avg: { shopRating: true }, _count: true });
      await tx.shop.update({ where: { id: order.shopId }, data: { ratingAvg: s._avg.shopRating ?? 0, ratingCount: s._count } });
      if (order.riderId && deliveryRating) {
        const r = await tx.review.aggregate({ where: { riderId: order.riderId, deliveryRating: { not: null } }, _avg: { deliveryRating: true }, _count: true });
        await tx.deliveryProfile.update({ where: { id: order.riderId }, data: { ratingAvg: r._avg.deliveryRating ?? 0, ratingCount: r._count } });
      }
    });
    revalidatePath(`/orders/${orderId}`);
    return { ok: true, message: "🙏" };
  });
}

export async function createTicket(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertRole([...ANY]);
    const data = z
      .object({ subject: z.string().min(3).max(120), message: z.string().min(5).max(2000), against: z.enum(["PLATFORM", "SHOP", "RIDER", "PAYMENT"]), orderId: z.string().optional() })
      .parse({ subject: fdString(fd, "subject"), message: fdString(fd, "message"), against: fdString(fd, "against") ?? "PLATFORM", orderId: fdString(fd, "orderId") });
    if (data.orderId) {
      const own = await db.order.count({ where: { id: data.orderId, customerId: user.id } });
      if (!own) throw new OrderError("not_found");
    }
    const ticket = await db.supportTicket.create({
      data: { userId: user.id, orderId: data.orderId, against: data.against, subject: data.subject, messages: { create: { authorId: user.id, body: data.message } } },
    });
    await notifyAdmins("ticket.new", `New ticket: ${data.subject}`, data.message.slice(0, 120), `/admin/support?ticket=${ticket.id}`);
    revalidatePath("/account/support");
    return { ok: true, message: "✓", redirect: `/account/support?ticket=${ticket.id}` };
  });
}

export async function replyTicket(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertRole([...ANY]);
    const ticketId = fdString(fd, "ticketId")!;
    const body = z.string().min(1).max(2000).parse(fdString(fd, "body"));
    const t = await db.supportTicket.findFirst({ where: { id: ticketId, userId: user.id } });
    if (!t) throw new OrderError("not_found");
    await db.ticketMessage.create({ data: { ticketId, authorId: user.id, body } });
    await db.supportTicket.update({ where: { id: ticketId }, data: { status: t.status === "RESOLVED" || t.status === "CLOSED" ? "OPEN" : t.status } });
    await notifyAdmins("ticket.reply", `Ticket reply: ${t.subject}`, body.slice(0, 120), `/admin/support?ticket=${ticketId}`);
    revalidatePath("/account/support");
    return { ok: true };
  });
}

export async function markNotificationsRead(): Promise<void> {
  const user = await assertRole([...ANY]);
  await db.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/account/notifications");
}
