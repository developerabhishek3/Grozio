"use client";

import type { Address } from "@prisma/client";
import { ActionForm } from "@/components/action-form";
import { MapPicker } from "@/components/map-picker";
import { useI18n } from "@/components/providers";
import { Field, Input, Select, Textarea } from "@/components/ui";
import { saveAddress } from "@/app/actions/customer";
import type { SavedLocation } from "@/lib/location";

export function AddressForm({ address, defaultName, defaultPhone, returnTo, current }: { address?: Address | null; defaultName?: string; defaultPhone?: string; returnTo?: string; current?: SavedLocation | null }) {
  const { t } = useI18n();
  const pin = address ? { lat: address.lat, lng: address.lng } : current ? { lat: current.lat, lng: current.lng } : null;
  return (
    <ActionForm action={saveAddress} className="space-y-3" submitLabel={t("addr.save")} submitClassName="w-full h-12">
      {address && <input type="hidden" name="id" value={address.id} />}
      {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
      <div>
        <div className="mb-2 text-sm font-semibold text-gray-800">{t("loc.pinHint")}</div>
        <MapPicker name="pin" initial={pin} height={340} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t("addr.house")} required>
          <Input name="house" required defaultValue={address?.house ?? current?.house ?? ""} maxLength={80} />
        </Field>
        <Field label={t("addr.locality")} required>
          <Input name="locality" required defaultValue={address?.locality ?? current?.locality ?? ""} maxLength={120} placeholder="Police Colony / Tulsipuram / Talpura Mohalla…" />
        </Field>
        <Field label={t("addr.landmark")}>
          <Input name="landmark" defaultValue={address?.landmark ?? ""} maxLength={120} />
        </Field>
        <Field label={t("addr.road")}>
          <Input name="road" defaultValue={address?.road ?? current?.road ?? ""} maxLength={120} />
        </Field>
        <Field label={t("addr.ward")}>
          <Input name="ward" defaultValue={address?.ward ?? ""} maxLength={40} />
        </Field>
        <Field label={t("addr.pin")} required>
          <Input name="pinCode" required pattern="\d{6}" defaultValue={address?.pinCode ?? current?.pinCode ?? "472442"} inputMode="numeric" />
        </Field>
        <Field label={t("addr.city")}>
          <Input name="city" defaultValue={address?.city ?? current?.city ?? "Niwari"} />
        </Field>
        <Field label={t("addr.label")}>
          <Select name="label" defaultValue={address?.label ?? "HOME"}>
            <option value="HOME">{t("addr.HOME")}</option>
            <option value="OFFICE">{t("addr.OFFICE")}</option>
            <option value="OTHER">{t("addr.OTHER")}</option>
          </Select>
        </Field>
        <Field label={t("addr.contactName")} required>
          <Input name="contactName" required defaultValue={address?.contactName ?? defaultName} maxLength={80} />
        </Field>
        <Field label={t("addr.contactPhone")} required>
          <Input name="contactPhone" required inputMode="numeric" defaultValue={(address?.contactPhone ?? defaultPhone ?? "").replace(/^91/, "")} maxLength={13} />
        </Field>
      </div>
      <Field label={t("addr.instructions")}>
        <Textarea name="instructions" defaultValue={address?.instructions ?? ""} maxLength={300} />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="isDefault" defaultChecked={address?.isDefault} /> {t("addr.default")}
      </label>
    </ActionForm>
  );
}
