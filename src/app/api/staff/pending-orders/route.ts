import { handle } from "@/server/http";
import { staffPendingOrders } from "@/server/mobile/staff";

export const dynamic = "force-dynamic";

/** New PLACED orders waiting for admin or subadmin. Used by the open-app popup. */
export async function GET() {
  return handle(async () => staffPendingOrders());
}
