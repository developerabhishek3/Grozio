import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { getRiderContext } from "@/server/rider";
import { PortalShell } from "@/components/portal-shell";
import { Alert } from "@/components/ui";
import { LocationHeartbeat } from "./rider-client";

export default async function DeliveryLayout({ children }: { children: React.ReactNode }) {
  const { rider } = await getRiderContext();
  const { t } = await getT();
  const offers = await db.deliveryAssignment.count({ where: { riderId: rider.id, status: "OFFERED" } });
  const nav = [
    { href: "/delivery", label: t("rider.dashboard"), icon: "🛵", badge: offers },
    { href: "/delivery/history", label: t("rider.history"), icon: "📜" },
    { href: "/delivery/earnings", label: t("rider.earnings"), icon: "💰" },
  ];
  return (
    <PortalShell title={t("rider.portal")} nav={nav}>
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
      <LocationHeartbeat active={rider.isOnline} />
      {children}
    </PortalShell>
  );
}
