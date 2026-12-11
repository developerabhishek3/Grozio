import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { getT } from "@/lib/i18n/server";
import { formatDateTime } from "@/lib/time";
import { EmptyState, PageHeader, cn } from "@/components/ui";
import { markNotificationsRead } from "@/app/actions/customer";

export default async function NotificationsPage() {
  const user = await requireUser("/account/notifications");
  const { t, lang } = await getT();
  const items = await db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 100 });
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title={t("common.notifications")}
        actions={
          <form action={markNotificationsRead}>
            <button className="text-sm font-semibold text-brand-green">✓ {t("common.clear")}</button>
          </form>
        }
      />
      {items.length === 0 ? (
        <EmptyState icon="🔔" title={t("common.none")} />
      ) : (
        <ul className="space-y-2">
          {items.map((n) => (
            <li key={n.id}>
              <Link href={n.link ?? "#"} className={cn("block rounded-xl border bg-white p-3 text-sm", !n.readAt && "border-brand-green")}>
                <div className="font-semibold">{n.title}</div>
                <div className="text-gray-600">{n.body}</div>
                <div className="text-xs text-gray-400">{formatDateTime(n.createdAt, lang)}</div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
