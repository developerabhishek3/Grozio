import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { AuthError, getCurrentUser } from "@/lib/auth/session";
import { handle } from "@/server/http";

/** Recent in-app notifications for the logged-in user (any role). */
export async function GET(req: Request) {
  return handle(async () => {
    const u = await getCurrentUser();
    if (!u) throw new AuthError("Please log in", 401);
    const url = new URL(req.url);
    const limit = Math.min(40, Math.max(5, Number(url.searchParams.get("limit") ?? 20) || 20));
    const [items, unread] = await Promise.all([
      db.notification.findMany({
        where: { userId: u.id },
        orderBy: { createdAt: "desc" },
        take: limit,
        select: { id: true, type: true, title: true, body: true, link: true, readAt: true, createdAt: true },
      }),
      db.notification.count({ where: { userId: u.id, readAt: null } }),
    ]);
    return {
      ok: true as const,
      unread,
      items: items.map((n) => ({
        ...n,
        createdAt: n.createdAt.toISOString(),
        readAt: n.readAt?.toISOString() ?? null,
      })),
    };
  });
}

/** Mark one or all notifications as read. */
export async function POST(req: Request) {
  return handle(async () => {
    const u = await getCurrentUser();
    if (!u) throw new AuthError("Please log in", 401);
    const body = (await req.json().catch(() => ({}))) as { id?: string; all?: boolean };
    if (body.all) {
      await db.notification.updateMany({ where: { userId: u.id, readAt: null }, data: { readAt: new Date() } });
    } else if (body.id) {
      await db.notification.updateMany({ where: { id: body.id, userId: u.id, readAt: null }, data: { readAt: new Date() } });
    } else {
      return NextResponse.json({ ok: false, error: "id or all required" }, { status: 400 });
    }
    const unread = await db.notification.count({ where: { userId: u.id, readAt: null } });
    return { ok: true as const, unread };
  });
}
