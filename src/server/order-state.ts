import type { OrderStatus } from "@prisma/client";

export type Actor = "CUSTOMER" | "VENDOR" | "DELIVERY" | "SUBADMIN" | "ADMIN" | "SYSTEM";

/**
 * Explicit order state machine. Each entry lists the allowed next states and which actors may trigger them.
 * Anything not listed here is rejected — e.g. PLACED -> DELIVERED is impossible.
 */
const TRANSITIONS: Partial<Record<OrderStatus, Partial<Record<OrderStatus, Actor[]>>>> = {
  PENDING_PAYMENT: {
    PLACED: ["SYSTEM"],
    PAYMENT_FAILED: ["SYSTEM"],
    CANCELLED: ["CUSTOMER", "ADMIN", "SYSTEM"],
  },
  PAYMENT_FAILED: {
    PLACED: ["SYSTEM"], // late successful capture after a failure event
    CANCELLED: ["SYSTEM", "ADMIN", "CUSTOMER"],
  },
  PLACED: {
    ACCEPTED: ["SUBADMIN", "ADMIN"],
    REJECTED: ["SUBADMIN", "ADMIN"],
    CANCELLED: ["CUSTOMER", "ADMIN", "SUBADMIN", "SYSTEM"],
  },
  ACCEPTED: {
    PREPARING: ["SUBADMIN", "ADMIN"],
    CANCELLATION_REQUESTED: ["CUSTOMER"],
    CANCELLED: ["ADMIN", "SUBADMIN"],
  },
  PREPARING: {
    READY_FOR_PICKUP: ["SUBADMIN", "ADMIN"],
    CANCELLATION_REQUESTED: ["CUSTOMER"],
    CANCELLED: ["ADMIN", "SUBADMIN"],
  },
  READY_FOR_PICKUP: {
    RIDER_ASSIGNED: ["SYSTEM", "ADMIN", "SUBADMIN", "DELIVERY"],
    CANCELLED: ["ADMIN", "SUBADMIN"],
  },
  RIDER_ASSIGNED: {
    PICKED_UP: ["DELIVERY", "ADMIN", "SUBADMIN"],
    READY_FOR_PICKUP: ["ADMIN", "SUBADMIN", "SYSTEM"], // rider unassigned
    CANCELLED: ["ADMIN", "SUBADMIN"],
  },
  PICKED_UP: {
    OUT_FOR_DELIVERY: ["DELIVERY", "ADMIN", "SUBADMIN"],
    DELIVERY_FAILED: ["DELIVERY", "ADMIN", "SUBADMIN"],
  },
  OUT_FOR_DELIVERY: {
    DELIVERED: ["DELIVERY", "ADMIN", "SUBADMIN"],
    DELIVERY_FAILED: ["DELIVERY", "ADMIN", "SUBADMIN"],
  },
  CANCELLATION_REQUESTED: {
    CANCELLED: ["ADMIN", "SUBADMIN"],
    ACCEPTED: ["ADMIN", "SUBADMIN"], // request declined
    PREPARING: ["ADMIN", "SUBADMIN"],
  },
  REJECTED: { REFUND_INITIATED: ["ADMIN", "SYSTEM"] },
  CANCELLED: { REFUND_INITIATED: ["ADMIN", "SYSTEM"] },
  DELIVERY_FAILED: { REFUND_INITIATED: ["ADMIN", "SYSTEM"], CANCELLED: ["ADMIN", "SUBADMIN"] },
  DELIVERED: { REFUND_INITIATED: ["ADMIN", "SYSTEM"] },
  REFUND_INITIATED: { REFUNDED: ["SYSTEM", "ADMIN"] },
};

export function canTransition(from: OrderStatus, to: OrderStatus, actor: Actor): boolean {
  return TRANSITIONS[from]?.[to]?.includes(actor) ?? false;
}

export function allowedNext(from: OrderStatus, actor: Actor): OrderStatus[] {
  const t = TRANSITIONS[from] ?? {};
  return (Object.keys(t) as OrderStatus[]).filter((s) => t[s]?.includes(actor));
}

export const ACTIVE_STATUSES: OrderStatus[] = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "READY_FOR_PICKUP",
  "RIDER_ASSIGNED",
  "PICKED_UP",
  "OUT_FOR_DELIVERY",
  "CANCELLATION_REQUESTED",
];

export const TERMINAL_STATUSES: OrderStatus[] = ["DELIVERED", "CANCELLED", "REJECTED", "REFUNDED", "PAYMENT_FAILED"];

/** Customer-facing tracking steps (PRD §Role 2). */
export const TRACKING_STEPS: OrderStatus[] = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "READY_FOR_PICKUP",
  "RIDER_ASSIGNED",
  "PICKED_UP",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
];

/** Stage at which a customer may cancel without review (PRD §7.3). */
export function customerCancelMode(status: OrderStatus): "direct" | "request" | "none" {
  if (status === "PENDING_PAYMENT" || status === "PLACED" || status === "PAYMENT_FAILED") return "direct";
  if (status === "ACCEPTED" || status === "PREPARING") return "request";
  return "none";
}
