import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { requireSubadmin } from "@/server/subadmin";
import { PortalShell } from "@/components/portal-shell";

export const metadata = { title: { default: "Subadmin", template: "%s · DwaarTak Subadmin" }, robots: { index: false } };

export default async function SubadminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSubadmin();
  const { t, lang } = await getT();
  const [pending, unread] = await Promise.all([
    db.order.count({ where: { status: { in: ["PLACED", "CANCELLATION_REQUESTED"] } } }),
    db.notification.count({ where: { userId: user.id, readAt: null } }),
  ]);
  const nav = [
    { href: "/subadmin", label: pick(lang, "Orders", "ऑर्डर"), icon: "📦", badge: pending },
    { href: "/subadmin/vendors", label: pick(lang, "Vendor contacts", "वेंडर संपर्क"), icon: "🏪" },
    { href: "/account/notifications", label: t("common.notifications"), icon: "🔔", badge: unread },
    ...(user.role === "ADMIN" ? [{ href: "/admin", label: "Super Admin", icon: "📊" }] : []),
  ];
  return (
    <PortalShell title="Subadmin" nav={nav} orderAlerts>
      {children}
    </PortalShell>
  );
}
