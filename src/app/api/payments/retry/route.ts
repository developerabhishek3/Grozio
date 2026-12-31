import { handle } from "@/server/http";
import { OrderError } from "@/server/services/orders";

/** Customer checkout is cash-on-delivery only; online retry is closed. */
export async function POST() {
  return handle(async () => {
    throw new OrderError("cod_only");
  });
}
