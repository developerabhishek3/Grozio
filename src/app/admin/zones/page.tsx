import type { ServiceZone } from "@prisma/client";
import { db } from "@/lib/db";
import { ActionForm } from "@/components/action-form";
import { MapPicker } from "@/components/map-picker";
import { Badge, Card, Field, Input, PageHeader } from "@/components/ui";
import { adminSaveZone } from "@/app/actions/admin";

export const metadata = { title: "Zones" };

function ZoneForm({ z }: { z?: ServiceZone }) {
  return (
    <ActionForm action={adminSaveZone} submitLabel={z ? "Save zone" : "Add zone"} className="grid gap-2 sm:grid-cols-4">
      {z && <input type="hidden" name="id" value={z.id} />}
      <Field label="Name">
        <Input name="name" required defaultValue={z?.name} />
      </Field>
      <Field label="Name (Hindi)">
        <Input name="nameHi" defaultValue={z?.nameHi ?? ""} />
      </Field>
      <Field label="Centre lat">
        <Input name="centerLat" type="number" step="0.000001" required defaultValue={z?.centerLat ?? 25.3505} />
      </Field>
      <Field label="Centre lng">
        <Input name="centerLng" type="number" step="0.000001" required defaultValue={z?.centerLng ?? 78.8005} />
      </Field>
      <Field label="Radius km">
        <Input name="radiusKm" type="number" step="0.1" required defaultValue={z?.radiusKm ?? 1.5} />
      </Field>
      <Field label="Zone fee ₹ (ZONE mode)">
        <Input name="fee" type="number" step="1" defaultValue={z?.deliveryFeePaise != null ? z.deliveryFeePaise / 100 : ""} />
      </Field>
      <Field label="Anchor / notes" className="sm:col-span-2">
        <Input name="anchorNote" defaultValue={z?.anchorNote ?? ""} />
      </Field>
      <label className="text-sm">
        <input type="checkbox" name="active" defaultChecked={z?.active} /> Active (live for customers)
      </label>
    </ActionForm>
  );
}

export default async function AdminZones() {
  const zones = await db.serviceZone.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { shops: true } } } });
  const town = await db.town.findFirst({ where: { active: true } });
  return (
    <div className="space-y-4">
      <PageHeader title="Service zones" subtitle="Customers can order only inside active zones. Activate a zone after validating routes and rider coverage." />
      <Card className="p-2">
        <MapPicker
          readOnly
          height={320}
          initial={town ? { lat: town.centerLat, lng: town.centerLng } : undefined}
          markers={zones.map((z) => ({ lat: z.centerLat, lng: z.centerLng, label: `${z.active ? "🟢" : "⚪"} ${z.name} (${z.radiusKm} km)`, color: z.active ? "green" : undefined }))}
        />
        <p className="px-2 pt-1 text-xs text-gray-500">Tip: find a centre point on the map (right-click in Google Maps → copy coordinates) and paste it below.</p>
      </Card>
      {zones.map((z) => (
        <Card key={z.id} className="p-4">
          <div className="mb-2 flex items-center gap-2">
            <b>{z.name}</b> {z.active ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>} <span className="text-xs text-gray-500">{z._count.shops} shops</span>
          </div>
          <ZoneForm z={z} />
        </Card>
      ))}
      <Card className="p-4">
        <h2 className="mb-2 font-bold">New zone</h2>
        <ZoneForm />
      </Card>
    </div>
  );
}
