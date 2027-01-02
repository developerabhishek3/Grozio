import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { getRiderContext } from "@/server/rider";
import { PortalShell } from "@/components/portal-shell";
import { Alert } from "@/components/ui";
import { LocationHeartbeat } from "./rider-client";

export default async function DeliveryLayout({ children }: { children: React.ReactNode }) {
  const { rider, user } = await getRiderContext();
  const { t } = await getT();
  const [offers, delivering, unread] = await Promise.all([
    db.deliveryAssignment.count({ where: { riderId: rider.id, status: "OFFERED" } }),
    db.deliveryAssignment.count({ where: { riderId: rider.id, status: { in: ["ACCEPTED", "PICKED_UP"] } } }),
    db.notification.count({ where: { userId: user.id, readAt: null } }),
  ]);
  const nav = [
    { href: "/delivery", label: t("rider.dashboard"), icon: "🛵", badge: offers },
    { href: "/account/notifications", label: t("common.notifications"), icon: "🔔", badge: unread },
    { href: "/delivery/history", label: t("rider.history"), icon: "📜" },
    { href: "/delivery/earnings", label: t("rider.earnings"), icon: "💰" },
  ];
  return (
    <PortalShell title={t("rider.portal")} nav={nav} orderAlerts>
      {rider.verificationStatus === "PENDING" && (
        <div className="mb-3">
          <Alert tone="yellow">⏳ {t("rider.notVerified")}</Alert>
        </div>
      )}
      {(rider.verificationStatus === "REJECTED" || !rider.active) && (
        <div className="mb-3">
          <Alert tone="red">⛔ {t("vendor.suspended")}</Alert>
        </div>
      )}
      {/* A rider can be given an order while offline; the customer still needs to see them. */}
      <LocationHeartbeat active={rider.isOnline || delivering > 0} delivering={delivering > 0} />
      {children}
    </PortalShell>
  );
}
