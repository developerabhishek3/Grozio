import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { assertRole, requireRole } from "@/lib/auth/session";
import { OrderError } from "./services/orders";

export const getRiderContext = cache(async (next = "/delivery") => {
  const user = await requireRole(["DELIVERY", "ADMIN"], next);
  const rider = await db.deliveryProfile.findUnique({ where: { userId: user.id } });
  if (!rider) redirect("/delivery/register");
  return { user, rider };
});

export async function assertRider() {
  const user = await assertRole(["DELIVERY"]);
  const rider = await db.deliveryProfile.findUnique({ where: { userId: user.id } });
  if (!rider) throw new OrderError("forbidden");
  return { user, rider };
}
