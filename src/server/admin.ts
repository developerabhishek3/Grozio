import "server-only";
import { assertRole, clientIp, requireRole } from "@/lib/auth/session";
import { audit } from "./audit";

export async function requireAdmin(next = "/admin") {
  return requireRole("ADMIN", next);
}

/** For admin server actions: asserts the role and returns an audit helper bound to the caller and IP. */
export async function assertAdmin() {
  const user = await assertRole("ADMIN");
  const ip = await clientIp();
  return {
    user,
    log: (action: string, entity: string, entityId: string | null, before?: unknown, after?: unknown) =>
      audit({ actorId: user.id, actorRole: "ADMIN", action, entity, entityId, before, after, ip }),
  };
}
