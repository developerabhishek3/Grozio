import type { OrderStatus } from "@prisma/client";
import { Badge } from "./ui";

const TONE: Record<OrderStatus, "gray" | "green" | "yellow" | "red" | "blue" | "purple"> = {
  PENDING_PAYMENT: "yellow",
  PAYMENT_FAILED: "red",
  PLACED: "blue",
  ACCEPTED: "blue",
  REJECTED: "red",
  PREPARING: "purple",
  READY_FOR_PICKUP: "purple",
  RIDER_ASSIGNED: "purple",
  PICKED_UP: "yellow",
  OUT_FOR_DELIVERY: "yellow",
  DELIVERED: "green",
  DELIVERY_FAILED: "red",
  CANCELLATION_REQUESTED: "yellow",
  CANCELLED: "gray",
  REFUND_INITIATED: "yellow",
  REFUNDED: "gray",
};

export function StatusBadge({ status, label }: { status: OrderStatus; label: string }) {
  return <Badge tone={TONE[status]}>{label}</Badge>;
}
