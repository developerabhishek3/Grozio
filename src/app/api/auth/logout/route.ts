import { destroySession } from "@/lib/auth/session";
import { handle } from "@/server/http";

export async function POST() {
  return handle(async () => {
    await destroySession();
    return { ok: true };
  });
}
