import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { AdminShopForm } from "../shop-form";

export const metadata = { title: "New shop lead" };

export default async function NewShop() {
  const [zones, town] = await Promise.all([db.serviceZone.findMany({ orderBy: { name: "asc" } }), db.town.findFirst({ where: { active: true } })]);
  return (
    <div className="max-w-5xl">
      <PageHeader title="Add shop lead" subtitle="Leads are never shown to customers. Attach a vendor, verify the owner, then activate." />
      <AdminShopForm zones={zones} center={{ lat: town?.centerLat ?? 25.3505, lng: town?.centerLng ?? 78.8005 }} />
    </div>
  );
}
