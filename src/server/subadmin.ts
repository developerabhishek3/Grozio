import "server-only";
import { assertRole, requireRole } from "@/lib/auth/session";

export async function requireSubadmin(next = "/subadmin") {
  const user = await requireRole(["SUBADMIN", "ADMIN"], next);
  return { ...user, role: user.role as "SUBADMIN" | "ADMIN" };
}

export async function assertSubadmin() {
  const user = await assertRole(["SUBADMIN", "ADMIN"]);
  return { ...user, role: user.role as "SUBADMIN" | "ADMIN" };
}
