import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { AuthError, getCurrentUser } from "@/lib/auth/session";
import { handle } from "@/server/http";
import { showRiderContact } from "@/lib/order-contact";

/** Latest shop / drop / rider pins for live order tracking (customer, rider, or admin). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const { id } = await ctx.params;
    const u = await getCurrentUser();
    if (!u) throw new AuthError("Please log in", 401);

    const order = await db.order.findUnique({
      where: { id },
      select: {
        id: true,
        orderNo: true,
        status: true,
        customerId: true,
        dropLat: true,
        dropLng: true,
        etaMinutes: true,
        shop: { select: { name: true, nameHi: true, lat: true, lng: true } },
        rider: {
          select: {
            id: true,
            userId: true,
            fullName: true,
            lastLat: true,
            lastLng: true,
            lastSeenAt: true,
          },
        },
      },
    });
    if (!order) return NextResponse.json({ ok: false, error: "Not found" }, { status: 404 });

    const isCustomer = u.role === "CUSTOMER" && order.customerId === u.id;
    const isRider = u.role === "DELIVERY" && order.rider?.userId === u.id;
    const isAdmin = u.role === "ADMIN" || u.role === "SUBADMIN";
    if (!isCustomer && !isRider && !isAdmin) return NextResponse.json({ ok: false, error: "Forbidden" }, { status: 403 });

    const phase =
      order.status === "OUT_FOR_DELIVERY" || order.status === "PICKED_UP"
        ? ("to_customer" as const)
        : ["RIDER_ASSIGNED", "READY_FOR_PICKUP", "PREPARING", "ACCEPTED", "PLACED"].includes(order.status) && order.rider
          ? ("to_shop" as const)
          : ("idle" as const);

    return {
      ok: true as const,
      orderId: order.id,
      orderNo: order.orderNo,
      status: order.status,
      phase,
      etaMinutes: order.etaMinutes,
      shop: { lat: order.shop.lat, lng: order.shop.lng, name: order.shop.name, nameHi: order.shop.nameHi },
      drop: { lat: order.dropLat, lng: order.dropLng },
      rider:
        order.rider && (!isCustomer || showRiderContact(order.status, true))
          ? {
              name: order.rider.fullName,
              lat: order.rider.lastLat,
              lng: order.rider.lastLng,
              lastSeenAt: order.rider.lastSeenAt?.toISOString() ?? null,
            }
          : null,
      updatedAt: new Date().toISOString(),
    };
  });
}
