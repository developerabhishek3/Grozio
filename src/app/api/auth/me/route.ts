import { getCurrentUser } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { handle } from "@/server/http";
import { applyProdTestAccount } from "@/server/prod-test-accounts";

export async function GET() {
  return handle(async () => {
    const current = await getCurrentUser();
    if (!current) return { ok: false, user: null };
    const row = await db.user.findUnique({ where: { id: current.id } });
    const user = row ? await applyProdTestAccount(row) : current;
    return {
      ok: true,
      user: { id: user.id, phone: user.phone, name: user.name, email: user.email, role: user.role },
    };
  });
}
