import "server-only";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { AuthError, clientIp, getCurrentUser, refreshSessionRole, requireUser, type CurrentUser } from "@/lib/auth/session";
import { audit } from "./audit";

async function promoteIfAdminPhone(u: CurrentUser): Promise<CurrentUser> {
  if (u.role === "ADMIN") return u;
  if (!env.adminPhones.includes(u.phone)) return u;
  await db.user.update({ where: { id: u.id }, data: { role: "ADMIN" } });
  await refreshSessionRole(u.sessionId, u.id, "ADMIN");
  return { ...u, role: "ADMIN" };
}

/** Ensures ADMIN_PHONES always reach the admin panel, even if role was demoted (e.g. shop register). */
export async function requireAdmin(next = "/admin") {
  const u = await promoteIfAdminPhone(await requireUser(next));
  if (u.role !== "ADMIN") redirect("/forbidden");
  return u;
}

/** For admin server actions: asserts the role and returns an audit helper bound to the caller and IP. */
export async function assertAdmin() {
  const raw = await getCurrentUser();
  if (!raw) throw new AuthError("Please log in", 401);
  const user = await promoteIfAdminPhone(raw);
  if (user.role !== "ADMIN") throw new AuthError("Not allowed", 403);
  const ip = await clientIp();
  return {
    user,
    log: (action: string, entity: string, entityId: string | null, before?: unknown, after?: unknown) =>
      audit({ actorId: user.id, actorRole: "ADMIN", action, entity, entityId, before, after, ip }),
  };
}
