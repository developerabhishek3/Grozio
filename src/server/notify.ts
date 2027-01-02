import "server-only";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { makeT, type Lang } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { isStaffPushEvent, type StaffPushEvent } from "@/lib/push-events";
import { publish } from "./realtime";
import { sendFcmToUsers } from "./fcm";
import { pushToStaff } from "./push";
import { sendSms, sendWhatsAppTemplate } from "./messaging";
import { getSettings } from "./settings";

export type OrderEvent =
  | "new"
  | "accepted"
  | "rejected"
  | "preparing"
  | "ready"
  | "rider_assigned"
  | "picked_up"
  | "out_for_delivery"
  | "delivered"
  | "delivery_failed"
  | "payment_failed"
  | "cancel_requested"
  | "cancelled"
  | "refund"
  | "unaccepted_alert";

// PRD §7.4 notification matrix.
const MATRIX: Record<OrderEvent, { customer: boolean; vendor: boolean; rider: boolean; admin: boolean }> = {
  new: { customer: true, vendor: false, rider: false, admin: true },
  accepted: { customer: true, vendor: true, rider: false, admin: true },
  rejected: { customer: true, vendor: true, rider: false, admin: true },
  preparing: { customer: true, vendor: false, rider: true, admin: false },
  ready: { customer: true, vendor: true, rider: true, admin: true },
  rider_assigned: { customer: true, vendor: true, rider: true, admin: true },
  picked_up: { customer: true, vendor: true, rider: true, admin: false },
  out_for_delivery: { customer: true, vendor: false, rider: true, admin: true },
  delivered: { customer: true, vendor: true, rider: true, admin: true },
  delivery_failed: { customer: true, vendor: true, rider: true, admin: true },
  payment_failed: { customer: true, vendor: false, rider: false, admin: true },
  cancel_requested: { customer: true, vendor: false, rider: false, admin: true },
  cancelled: { customer: true, vendor: true, rider: true, admin: true },
  refund: { customer: true, vendor: false, rider: false, admin: true },
  unaccepted_alert: { customer: false, vendor: false, rider: false, admin: true },
};

const EVENT_STATUS_KEY: Record<OrderEvent, Parameters<ReturnType<typeof makeT>>[0]> = {
  new: "status.PLACED",
  accepted: "status.ACCEPTED",
  rejected: "status.REJECTED",
  preparing: "status.PREPARING",
  ready: "status.READY_FOR_PICKUP",
  rider_assigned: "status.RIDER_ASSIGNED",
  picked_up: "status.PICKED_UP",
  out_for_delivery: "status.OUT_FOR_DELIVERY",
  delivered: "status.DELIVERED",
  delivery_failed: "status.DELIVERY_FAILED",
  payment_failed: "status.PAYMENT_FAILED",
  cancel_requested: "status.CANCELLATION_REQUESTED",
  cancelled: "status.CANCELLED",
  refund: "status.REFUND_INITIATED",
  unaccepted_alert: "vendor.acceptOverdue",
};

const PUSH_TITLE: Record<StaffPushEvent, Record<Lang, string>> = {
  new: { en: "You received a new order", hi: "आपको नया ऑर्डर मिला" },
  unaccepted_alert: { en: "⏰ Order still waiting", hi: "⏰ ऑर्डर अभी भी बाकी है" },
  cancel_requested: { en: "❗ Cancellation requested", hi: "❗ रद्द करने का अनुरोध" },
};

let adminCache: { ids: { id: string; lang: string }[]; at: number } | null = null;
async function admins() {
  if (adminCache && Date.now() - adminCache.at < 60_000) return adminCache.ids;
  const ids = await db.user.findMany({ where: { role: "ADMIN", status: "ACTIVE" }, select: { id: true, lang: true } });
  adminCache = { ids, at: Date.now() };
  return ids;
}

/** Never throws — notification failures must not break order processing. */
export async function notifyOrder(orderId: string, event: OrderEvent, extra?: string) {
  try {
    const order = await db.order.findUnique({
      where: { id: orderId },
      include: {
        customer: { select: { id: true, lang: true, phone: true, whatsappOptIn: true } },
        shop: { select: { name: true, nameHi: true, contactPhone: true, vendor: { select: { user: { select: { id: true, lang: true, phone: true } } } } } },
        rider: { select: { user: { select: { id: true, lang: true } } } },
      },
    });
    if (!order) return;
    const m = MATRIX[event];
    const recipients: { id: string; lang: string; role: "customer" | "vendor" | "rider" | "admin" | "subadmin" }[] = [];
    // Query directly so newly added or removed subadmins take effect immediately.
    const subadmins = await db.user.findMany({
      where: { role: "SUBADMIN", status: "ACTIVE" },
      select: { id: true, lang: true, phone: true },
    });
    for (const a of subadmins) recipients.push({ id: a.id, lang: a.lang, role: "subadmin" });
    if (m.customer) recipients.push({ ...order.customer, role: "customer" });
    const vendorUser = order.shop.vendor?.user;
    if (m.vendor && vendorUser) recipients.push({ ...vendorUser, role: "vendor" });
    if (m.rider && order.rider) recipients.push({ ...order.rider.user, role: "rider" });
    if (m.admin) for (const a of await admins()) recipients.push({ ...a, role: "admin" });

    const seen = new Set<string>();
    const rows = recipients
      .filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)))
      .map((r) => {
        const t = makeT((r.lang as Lang) ?? "en");
        const lang: Lang = r.lang === "hi" ? "hi" : "en";
        const staff = r.role === "admin" || r.role === "subadmin";
        const link =
          r.role === "subadmin" || (r.role === "admin" && isStaffPushEvent(event))
            ? `/subadmin/orders/${order.id}`
            : r.role === "customer"
            ? `/orders/${order.id}`
            : r.role === "vendor"
              ? `/vendor/orders?focus=${order.id}`
              : r.role === "rider"
                ? `/delivery/assignments/${order.id}`
                : `/admin/orders/${order.id}`;
        const shop = lang === "hi" ? order.shop.nameHi || order.shop.name : order.shop.name;
        return {
          userId: r.id,
          type: `order.${event}`,
          title:
            staff && event === "new"
              ? `${lang === "hi" ? "आपको नया ऑर्डर मिला" : "You received a new order"} #${order.orderNo}`
              : `#${order.orderNo} · ${t(EVENT_STATUS_KEY[event])}`,
          body: extra ?? `${shop} · ${formatPaise(order.totalPaise)}`,
          link,
          data: { orderId: order.id, event },
        };
      });
    if (rows.length) await db.notification.createMany({ data: rows });

    if (rows.length) {
      void sendFcmToUsers(
        rows.map((r) => ({
          userId: r.userId,
          payload: { title: r.title, body: r.body, link: r.link, tag: order.id },
        })),
      );
    }

    await Promise.all(
      rows.map((r) =>
        publish({
          type: `order.${event}`,
          userIds: [r.userId],
          orderId: order.id,
          title: r.title,
          body: r.body,
          link: r.link,
          sound: event === "new" || event === "unaccepted_alert" || event === "rider_assigned" || event === "cancel_requested",
        }),
      ),
    );

    // Reaches admins and subadmins whose app is closed. Tapping opens the order for processing.
    if (isStaffPushEvent(event)) {
      const staff = recipients.filter((r) => r.role === "admin" || r.role === "subadmin");
      void pushToStaff(
        staff.map((r) => {
          const lang: Lang = r.lang === "hi" ? "hi" : "en";
          return {
            userId: r.id,
            payload: {
              title: `${PUSH_TITLE[event][lang]} #${order.orderNo}`,
              body: `${lang === "hi" ? order.shop.nameHi || order.shop.name : order.shop.name} · ${formatPaise(order.totalPaise)} · ${order.paymentMethod === "COD" ? "COD" : lang === "hi" ? "ऑनलाइन" : "Online"}`,
              link: `/subadmin/orders/${order.id}`,
              tag: order.id,
              action: lang === "hi" ? "ऑर्डर खोलें" : "Open order",
            },
          };
        }),
      );
    }

    // Out-of-band alerts: critical events must not depend on an open browser tab.
    const settings = await getSettings();
    if (event === "new" && settings.notifications.smsVendorNewOrder && env.msg91AlertTemplateId) {
      const phones = subadmins.length ? subadmins.map((a) => a.phone) : settings.notifications.adminAlertPhones;
      for (const phone of new Set(phones)) void sendSms(phone, env.msg91AlertTemplateId, { var1: `New order #${order.orderNo}` });
    }
    if (event === "unaccepted_alert" && env.msg91AlertTemplateId) {
      for (const p of new Set([...settings.notifications.adminAlertPhones, ...subadmins.map((a) => a.phone)]))
        void sendSms(p, env.msg91AlertTemplateId, { var1: `Order #${order.orderNo} awaiting acceptance for ${order.shop.name}` });
    }
    if (settings.notifications.whatsappCustomerUpdates && order.customer.whatsappOptIn && m.customer) {
      const t = makeT((order.customer.lang as Lang) ?? "en");
      void sendWhatsAppTemplate(order.customer.phone, "order_update", [order.orderNo, t(EVENT_STATUS_KEY[event])]);
    }
  } catch (e) {
    console.error("[notify] failed", event, orderId, e);
  }
}

export async function notifyUser(userId: string, type: string, title: string, body: string, link?: string, orderId?: string) {
  try {
    await db.notification.create({ data: { userId, type, title, body, link } });
    void sendFcmToUsers([{ userId, payload: { title, body, link, tag: orderId } }]);
    await publish({ type, userIds: [userId], orderId, title, body, link });
  } catch (e) {
    console.error("[notify] user notification failed", e);
  }
}

export async function notifyAdmins(type: string, title: string, body: string, link?: string) {
  for (const a of await admins()) await notifyUser(a.id, type, title, body, link);
}
