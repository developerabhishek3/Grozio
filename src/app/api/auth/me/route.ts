import { getCurrentUser } from "@/lib/auth/session";
import { handle } from "@/server/http";

export async function GET() {
  return handle(async () => {
    const user = await getCurrentUser();
    if (!user) return { ok: false, user: null };
    return {
      ok: true,
      user: { id: user.id, phone: user.phone, name: user.name, email: user.email, role: user.role },
    };
  });
}
