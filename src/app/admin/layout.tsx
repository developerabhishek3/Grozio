import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { requireAdmin } from "@/server/admin";
import { PortalShell } from "@/components/portal-shell";

export const metadata = { title: { default: "Super Admin", template: "%s · DwaarTak Admin" }, robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  const { t } = await getT();
  const [shops, riders, refunds, tickets, overdue, unread] = await Promise.all([
    db.shop.count({ where: { status: "PENDING" } }),
    db.deliveryProfile.count({ where: { verificationStatus: "PENDING" } }),
    db.refund.count({ where: { status: { in: ["REQUESTED", "FAILED"] } } }),
    db.supportTicket.count({ where: { status: "OPEN" } }),
    db.order.count({ where: { status: { in: ["PLACED", "CANCELLATION_REQUESTED"] }, OR: [{ acceptDeadline: { lt: new Date() } }, { status: "CANCELLATION_REQUESTED" }] } }),
    db.notification.count({ where: { userId: admin.id, readAt: null } }),
  ]);
  const nav = [
    { href: "/admin", label: t("admin.dashboard"), icon: "📊" },
    { href: "/admin/orders", label: t("admin.orders"), icon: "📦", badge: overdue },
    { href: "/admin/subadmins", label: "Subadmins", icon: "🧑‍💼" },
    { href: "/subadmin", label: "Order processing", icon: "📞" },
    { href: "/account/notifications", label: t("common.notifications"), icon: "🔔", badge: unread },
    { href: "/admin/shops", label: t("admin.shops"), icon: "🏪", badge: shops },
    { href: "/admin/delivery", label: t("admin.delivery"), icon: "🛵", badge: riders },
    { href: "/admin/customers", label: t("admin.customers"), icon: "👥" },
    { href: "/admin/finance", label: t("admin.finance"), icon: "💰" },
    { href: "/admin/refunds", label: t("admin.refunds"), icon: "↩️", badge: refunds },
    { href: "/admin/promotions", label: t("admin.promotions"), icon: "🏷️" },
    { href: "/admin/categories", label: t("admin.categories"), icon: "🗂️" },
    { href: "/admin/zones", label: t("admin.zones"), icon: "🗺️" },
    { href: "/admin/support", label: t("admin.support"), icon: "💬", badge: tickets },
    { href: "/admin/reviews", label: t("admin.reviews"), icon: "⭐" },
    { href: "/admin/reports", label: t("admin.reports"), icon: "📈" },
    { href: "/admin/audit", label: t("admin.audit"), icon: "🧾" },
    { href: "/admin/settings", label: t("admin.settings"), icon: "⚙️" },
  ];
  return (
    <PortalShell title={t("admin.panel")} nav={nav} orderAlerts>
      {children}
    </PortalShell>
  );
}
