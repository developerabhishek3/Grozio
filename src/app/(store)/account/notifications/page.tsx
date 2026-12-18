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
              <Link
                href={n.link ?? "#"}
                className={cn("block rounded-xl border bg-white p-3 text-sm", !n.readAt && "border-brand-green bg-green-50/40")}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className={cn("font-semibold", !n.readAt && "text-brand-green")}>{n.title}</div>
                  {!n.readAt && <span className="shrink-0 rounded-full bg-brand-green px-1.5 text-[10px] font-bold text-white">NEW</span>}
                </div>
                <div className="mt-0.5 text-gray-600">{n.body}</div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <div className="text-xs text-gray-400">{formatDateTime(n.createdAt, lang)}</div>
                  {n.link && (
                    <span className="text-xs font-bold text-brand-green">{lang === "hi" ? "ऑर्डर खोलें →" : "Open order →"}</span>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
