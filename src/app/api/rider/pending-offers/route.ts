import { handle } from "@/server/http";
import { riderPendingOffers } from "@/server/rider-alerts";

export const dynamic = "force-dynamic";

/** Delivery requests waiting for this rider. Used by the open-app popup. */
export async function GET() {
  return handle(async () => riderPendingOffers());
}
