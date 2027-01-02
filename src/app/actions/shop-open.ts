"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertRole } from "@/lib/auth/session";
import type { ActionResult } from "@/components/action-form";
import { fdString, runAction } from "@/server/action-utils";
import { applyStaffShopOpen, type StaffShopOpenMode } from "@/server/shop-open";

export async function staffSetShopOpen(_: ActionResult, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    const user = await assertRole(["ADMIN", "SUBADMIN"]);
    const shopId = z.string().min(1).max(100).parse(fdString(fd, "shopId"));
    const mode = z.enum(["open", "close", "hours"]).parse(fdString(fd, "mode")) as StaffShopOpenMode;
    const shop = await applyStaffShopOpen({ shopId, mode, actorId: user.id, actorRole: user.role });
    revalidatePath("/admin/shops");
    revalidatePath(`/admin/shops/${shop.id}`);
    revalidatePath("/subadmin", "layout");
    revalidatePath("/vendor", "layout");
    revalidatePath("/");
    revalidatePath(`/shops/${shop.slug}`);
    revalidatePath("/cart");
    revalidatePath("/checkout");
    return {
      ok: true,
      message: mode === "open" ? "Shop is open. Orders can be taken now." : mode === "close" ? "Shop is closed. New orders are stopped." : "Shop is using its daily hours again.",
    };
  });
}
