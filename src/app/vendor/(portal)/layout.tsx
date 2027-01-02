import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { getVendorContext } from "@/server/vendor";
import { ActionForm } from "@/components/action-form";
import { PortalShell } from "@/components/portal-shell";
import { Alert, cn } from "@/components/ui";
import { toggleAccepting } from "@/app/actions/vendor";

export default async function VendorLayout({ children }: { children: React.ReactNode }) {
  const { shop, user } = await getVendorContext();
  const { t, lang } = await getT();
  const [pending, unread] = await Promise.all([
    db.order.count({ where: { shopId: shop.id, status: { in: ["PLACED", "CANCELLATION_REQUESTED"] } } }),
    db.notification.count({ where: { userId: user.id, readAt: null } }),
  ]);
  const nav = [
    { href: "/vendor", label: t("vendor.dashboard"), icon: "📊" },
    { href: "/vendor/orders", label: t("vendor.orders"), icon: "📦", badge: pending },
    { href: "/account/notifications", label: t("common.notifications"), icon: "🔔", badge: unread },
    { href: "/vendor/products", label: t("vendor.products"), icon: "🏷️" },
    { href: "/vendor/inventory", label: t("vendor.inventory"), icon: "📋" },
    { href: "/vendor/finance", label: t("vendor.finance"), icon: "💰" },
    { href: "/vendor/settings", label: t("vendor.shopSettings"), icon: "⚙️" },
  ];
  return (
    <PortalShell
      title={pick(lang, shop.name, shop.nameHi)}
      nav={nav}
      headerExtra={
        shop.status === "ACTIVE" ? (
          <ActionForm action={toggleAccepting}>
            <button className={cn("inline-flex h-11 items-center rounded-full px-3 text-xs font-bold", shop.isAcceptingOrders ? "bg-green-100 text-green-800" : "bg-red-100 text-red-700")}>
              {shop.isAcceptingOrders ? `● ${t("vendor.acceptingOrders")}` : `○ ${t("vendor.pausedOrders")}`}
            </button>
          </ActionForm>
        ) : null
      }
    >
      {shop.status === "PENDING" && (
        <div className="mb-4">
          <Alert tone="yellow">⏳ {t("vendor.pendingApproval")}</Alert>
        </div>
      )}
      {(shop.status === "SUSPENDED" || shop.status === "DEACTIVATED") && (
        <div className="mb-4">
          <Alert tone="red">⛔ {t("vendor.suspended")}</Alert>
        </div>
      )}
      {shop.status === "ACTIVE" && !shop.complianceVerified && (shop.type === "PHARMACY" || ["SWEETS", "RESTAURANT", "BAKERY"].includes(shop.type)) && (
        <div className="mb-4">
          <Alert tone="yellow">{pick(lang, "Your licence is awaiting verification. Customers can't order until it is verified.", "आपके लाइसेंस का सत्यापन बाकी है। सत्यापन तक ग्राहक ऑर्डर नहीं कर सकते।")}</Alert>
        </div>
      )}
      {children}
    </PortalShell>
  );
}
