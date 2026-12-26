import type { Shop, ServiceZone } from "@prisma/client";
import { ActionForm } from "@/components/action-form";
import { MapPicker } from "@/components/map-picker";
import { Card, Field, Input, Select } from "@/components/ui";
import { adminSaveShop } from "@/app/actions/admin";

const TYPES = ["GROCERY", "GENERAL", "SWEETS", "RESTAURANT", "PHARMACY", "BAKERY", "FRUITS_VEGETABLES", "STATIONERY", "OTHER"];

export function AdminShopForm({ shop, zones, center }: { shop?: Shop; zones: ServiceZone[]; center: { lat: number; lng: number } }) {
  return (
    <ActionForm action={adminSaveShop} submitLabel={shop ? "Save shop" : "Create lead"} className="space-y-3">
      {shop && <input type="hidden" name="id" value={shop.id} />}
      <Card className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Name" required>
          <Input name="name" required defaultValue={shop?.name} />
        </Field>
        <Field label="Name (Hindi)">
          <Input name="nameHi" defaultValue={shop?.nameHi ?? ""} />
        </Field>
        <Field label="Type">
          <Select name="type" defaultValue={shop?.type ?? "GROCERY"}>
            {TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </Select>
        </Field>
        <Field label="Address" required className="sm:col-span-2">
          <Input name="addressLine" required defaultValue={shop?.addressLine} />
        </Field>
        <Field label="Landmark">
          <Input name="landmark" defaultValue={shop?.landmark ?? ""} />
        </Field>
        <Field label="PIN">
          <Input name="pinCode" defaultValue={shop?.pinCode ?? "472442"} />
        </Field>
        <Field label="Zone">
          <Select name="zoneId" defaultValue={shop?.zoneId ?? ""}>
            <option value="">—</option>
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {z.name} {z.active ? "" : "(inactive)"}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Private contact phone" hint="Never shown publicly">
          <Input name="contactPhone" defaultValue={shop?.contactPhone ?? ""} />
        </Field>
        <Field label="Commission %">
          <Input name="commissionPct" type="number" step="0.5" min={0} max={50} defaultValue={(shop?.commissionBps ?? 800) / 100} />
        </Field>
        <Field label="Min order ₹">
          <Input name="minOrder" type="number" min={0} defaultValue={(shop?.minOrderPaise ?? 9900) / 100} />
        </Field>
        <Field label="Delivery radius km">
          <Input name="deliveryRadiusKm" type="number" step="0.5" defaultValue={shop?.deliveryRadiusKm ?? 3} />
        </Field>
        <Field label="Prep time (min)">
          <Input name="prepTimeMinutes" type="number" defaultValue={shop?.prepTimeMinutes ?? 15} />
        </Field>
        <Field label="Unaccepted order alert (sec)">
          <Input name="acceptanceTimeoutSec" type="number" defaultValue={shop?.acceptanceTimeoutSec ?? 180} />
        </Field>
        <Field label="GSTIN">
          <Input name="gstin" defaultValue={shop?.gstin ?? ""} />
        </Field>
        <Field label="FSSAI no.">
          <Input name="fssaiNo" defaultValue={shop?.fssaiNo ?? ""} />
        </Field>
        <Field label="Drug licence no.">
          <Input name="drugLicenceNo" defaultValue={shop?.drugLicenceNo ?? ""} />
        </Field>
        <Field label="Lead source note" className="sm:col-span-2">
          <Input name="publicListingNote" defaultValue={shop?.publicListingNote ?? ""} />
        </Field>
        <Field label="Shop photo">
          <Input type="file" name="image" accept="image/jpeg,image/png,image/webp" />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="featured" defaultChecked={shop?.featured} /> Featured on home page
        </label>
      </Card>
      <Card className="p-2">
        <p className="px-2 pb-1 text-xs text-gray-500">Drag the pin to the shop&apos;s exact location (used for distance, fees and rider navigation).</p>
        <MapPicker name="pin" initial={shop ? { lat: shop.lat, lng: shop.lng } : center} height={260} />
      </Card>
    </ActionForm>
  );
}
