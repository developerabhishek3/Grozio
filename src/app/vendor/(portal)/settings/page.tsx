import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { formatDate } from "@/lib/time";
import { getSettings } from "@/server/settings";
import { getVendorContext } from "@/server/vendor";
import { ActionForm } from "@/components/action-form";
import { HoursFields } from "@/components/hours-fields";
import { Badge, Card, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { saveShopSettings, uploadShopDocument } from "@/app/actions/vendor";

export default async function VendorSettings() {
  const { shop } = await getVendorContext("/vendor/settings");
  const [{ t, lang }, settings, docs] = await Promise.all([getT(), getSettings(), db.shopDocument.findMany({ where: { shopId: shop.id }, orderBy: { createdAt: "desc" } })]);
  return (
    <div className="max-w-3xl space-y-4">
      <PageHeader title={t("vendor.shopSettings")} subtitle={`${shop.name} · ${shop.addressLine}`} />
      <ActionForm action={saveShopSettings} submitLabel={t("common.save")} className="space-y-4">
        <Card className="grid gap-3 p-4 sm:grid-cols-2">
          <Field label={t("vreg.shopNameHi")}>
            <Input name="nameHi" defaultValue={shop.nameHi ?? ""} maxLength={80} />
          </Field>
          <Field label={t("addr.landmark")}>
            <Input name="landmark" defaultValue={shop.landmark ?? ""} maxLength={120} />
          </Field>
          <Field label={`${pick(lang, "About the shop", "दुकान के बारे में")} (English)`}>
            <Textarea name="description" defaultValue={shop.description ?? ""} maxLength={500} />
          </Field>
          <Field label={`${pick(lang, "About the shop", "दुकान के बारे में")} (हिंदी)`}>
            <Textarea name="descriptionHi" defaultValue={shop.descriptionHi ?? ""} maxLength={500} />
          </Field>
          <Field label={pick(lang, "Preparation time (minutes)", "तैयारी समय (मिनट)")}>
            <Input type="number" name="prepTimeMinutes" min={5} max={120} defaultValue={shop.prepTimeMinutes} />
          </Field>
          <Field label={t("vreg.radius")} hint={`≤ ${settings.delivery.maxDistanceKm} km`}>
            <Input type="number" name="deliveryRadiusKm" step="0.5" min={0.5} max={settings.delivery.maxDistanceKm} defaultValue={shop.deliveryRadiusKm} />
          </Field>
          <Field label={`${t("shop.minOrder")} (₹)`} hint={`≥ ₹${settings.orders.minOrderPaise / 100}`}>
            <Input type="number" name="minOrder" step="1" min={settings.orders.minOrderPaise / 100} defaultValue={shop.minOrderPaise / 100} />
          </Field>
          <Field label={t("vreg.photo")}>
            <Input type="file" name="image" accept="image/jpeg,image/png,image/webp" />
          </Field>
        </Card>
        <Card className="p-4">
          <h2 className="mb-2 font-bold">{t("vreg.hours")}</h2>
          <HoursFields hours={shop.openingHours} lang={lang} />
        </Card>
      </ActionForm>
      <p className="text-xs text-gray-500">
        {pick(lang, "To change shop name, address, map location or commission, contact DwaarTak support.", "दुकान का नाम, पता, मैप लोकेशन या कमीशन बदलने के लिए द्वार तक सहायता से संपर्क करें।")}
      </p>

      <Card className="p-4">
        <h2 className="mb-2 font-bold">{pick(lang, "Documents & licences", "दस्तावेज़ और लाइसेंस")}</h2>
        <ul className="mb-3 space-y-1 text-sm">
          {docs.map((d) => (
            <li key={d.id} className="flex items-center gap-2">
              <a href={`/api/files/${d.fileKey}`} target="_blank" rel="noreferrer" className="font-semibold text-brand-green">
                {d.type}
              </a>
              <span className="text-xs text-gray-500">{formatDate(d.createdAt, lang)}</span>
              <Badge tone={d.status === "VERIFIED" ? "green" : d.status === "REJECTED" ? "red" : "yellow"}>{d.status}</Badge>
              {d.notes && <span className="text-xs text-gray-600">{d.notes}</span>}
            </li>
          ))}
        </ul>
        <ActionForm action={uploadShopDocument} submitLabel={pick(lang, "Upload", "अपलोड")} resetOnSuccess className="flex flex-wrap items-end gap-2">
          <Select name="type" className="w-auto">
            {["GST", "FSSAI", "DRUG_LICENCE", "ID_PROOF", "BANK_PROOF", "SHOP_PHOTO", "OTHER"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </Select>
          <Input type="file" name="file" required accept="image/jpeg,image/png,image/webp,application/pdf" className="w-auto" />
        </ActionForm>
      </Card>
    </div>
  );
}
