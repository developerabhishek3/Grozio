import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { getDefaultTown } from "@/server/store";
import { ActionForm } from "@/components/action-form";
import { HoursFields } from "@/components/hours-fields";
import { MapPicker } from "@/components/map-picker";
import { LangToggle } from "@/components/store/client-bits";
import { Alert, Card, Field, Input, Select } from "@/components/ui";
import { registerVendor } from "@/app/actions/vendor";

export const metadata = { title: "Register your shop" };

const TYPES: [string, string, string][] = [
  ["GROCERY", "Grocery / Kirana", "किराना"],
  ["GENERAL", "General store", "जनरल स्टोर"],
  ["SWEETS", "Sweets", "मिठाई"],
  ["BAKERY", "Bakery", "बेकरी"],
  ["RESTAURANT", "Restaurant / food", "रेस्टोरेंट"],
  ["FRUITS_VEGETABLES", "Fruits & vegetables", "फल-सब्ज़ी"],
  ["PHARMACY", "Pharmacy", "फ़ार्मेसी"],
  ["STATIONERY", "Stationery", "स्टेशनरी"],
  ["OTHER", "Other", "अन्य"],
];

export default async function VendorRegisterPage() {
  const user = await requireUser("/vendor/register");
  const { t, lang } = await getT();
  if (user.role === "VENDOR") {
    const p = await db.vendorProfile.findUnique({ where: { userId: user.id }, include: { shops: { take: 1 } } });
    if (p?.shops.length) redirect("/vendor");
  }
  // ADMIN may still open a test shop; role stays ADMIN (see registerVendor). Delivery partners cannot.
  const blocked = user.role === "DELIVERY" || user.role === "SUBADMIN";
  const [town, categories] = await Promise.all([getDefaultTown(), db.category.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } })]);

  return (
    <div className="mx-auto max-w-3xl p-4">
      <div className="mb-4 flex items-center justify-between">
        <Link href="/" className="text-xl font-black">
          <span className="text-brand-yellow-dark">Dwaar</span>
          <span className="text-brand-green">Tak</span> <span className="text-sm font-semibold text-gray-500">· {t("vendor.portal")}</span>
        </Link>
        <LangToggle />
      </div>
      <h1 className="mb-1 text-2xl font-bold">{t("vreg.title")}</h1>
      <p className="mb-4 text-sm text-gray-600">
        {pick(lang, "Sell to customers in Niwari. Your shop goes live after our team verifies your details.", "निवाड़ी के ग्राहकों को बेचें। सत्यापन के बाद आपकी दुकान लाइव होगी।")}
      </p>
      {blocked ? (
        <Alert tone="red">{pick(lang, "This account is a delivery partner/admin account. Use a different mobile number to register a shop.", "यह डिलीवरी/एडमिन खाता है। दुकान के लिए दूसरा मोबाइल नंबर इस्तेमाल करें।")}</Alert>
      ) : (
        <ActionForm action={registerVendor} submitLabel={t("vreg.submit")} submitClassName="w-full h-12" className="space-y-4">
          <Card className="grid gap-3 p-4 sm:grid-cols-2">
            <Field label={t("vreg.ownerName")} required>
              <Input name="ownerName" required defaultValue={user.name ?? ""} maxLength={80} />
            </Field>
            <Field label={t("vreg.category")} required>
              <Select name="type" required defaultValue="GROCERY">
                {TYPES.map(([v, en, hi]) => (
                  <option key={v} value={v}>
                    {pick(lang, en, hi)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t("vreg.shopName")} required>
              <Input name="shopName" required maxLength={80} />
            </Field>
            <Field label={t("vreg.shopNameHi")}>
              <Input name="shopNameHi" maxLength={80} />
            </Field>
            <Field label={t("vreg.address")} required className="sm:col-span-2">
              <Input name="addressLine" required minLength={5} maxLength={200} />
            </Field>
            <Field label={t("addr.landmark")}>
              <Input name="landmark" maxLength={120} />
            </Field>
            <Field label={t("addr.pin")} required>
              <Input name="pinCode" required pattern="\d{6}" defaultValue="472442" inputMode="numeric" />
            </Field>
            <div className="sm:col-span-2">
              <div className="mb-1 text-sm font-medium text-gray-700">
                {t("vreg.pinOnMap")} <span className="text-red-600">*</span>
              </div>
              <MapPicker name="pin" initial={town ? { lat: town.centerLat, lng: town.centerLng } : undefined} height={260} />
            </div>
            <Field label={t("vreg.photo")}>
              <Input type="file" name="photo" accept="image/jpeg,image/png,image/webp" />
            </Field>
            <Field label={t("vreg.radius")}>
              <Input type="number" name="radius" step="0.5" min="0.5" max="15" defaultValue="3" />
            </Field>
          </Card>

          <Card className="p-4">
            <h2 className="mb-2 font-bold">{pick(lang, "What do you sell?", "आप क्या बेचते हैं?")}</h2>
            <div className="flex flex-wrap gap-2">
              {categories.map((c) => (
                <label key={c.id} className="flex items-center gap-1 rounded-full border px-3 py-1 text-sm">
                  <input type="checkbox" name="cat" value={c.id} /> {c.icon} {pick(lang, c.name, c.nameHi)}
                </label>
              ))}
            </div>
          </Card>

          <Card className="grid gap-3 p-4 sm:grid-cols-2">
            <h2 className="font-bold sm:col-span-2">{pick(lang, "Licences & documents", "लाइसेंस और दस्तावेज़")}</h2>
            <Field label={t("vreg.regNo")}>
              <Input name="regNo" maxLength={40} />
            </Field>
            <Field label={t("vreg.gstin")} hint={pick(lang, "Optional — if filled, must be exactly 15 characters", "वैकल्पिक — भरें तो ठीक 15 अक्षर")}>
              <Input name="gstin" maxLength={15} minLength={15} className="uppercase" placeholder="22AAAAA0000A1Z5" />
            </Field>
            <Field label={t("vreg.fssai")} hint={pick(lang, "Required for food, sweets, bakery", "खाद्य/मिठाई/बेकरी के लिए ज़रूरी")}>
              <Input name="fssai" maxLength={14} inputMode="numeric" />
            </Field>
            <Field label={t("vreg.drugLicence")} hint={pick(lang, "Required for pharmacy", "फ़ार्मेसी के लिए ज़रूरी")}>
              <Input name="drugLicence" maxLength={60} />
            </Field>
            {(
              [
                ["docGst", "GST certificate", "GST प्रमाणपत्र"],
                ["docFssai", "FSSAI licence", "FSSAI लाइसेंस"],
                ["docDrug", "Drug licence", "ड्रग लाइसेंस"],
                ["docId", "Owner ID proof", "मालिक का पहचान पत्र"],
              ] as const
            ).map(([n, en, hi]) => (
              <Field key={n} label={pick(lang, en, hi)} hint="JPG/PNG/PDF ≤ 5 MB">
                <Input type="file" name={n} accept="image/jpeg,image/png,image/webp,application/pdf" />
              </Field>
            ))}
          </Card>

          <Card className="grid gap-3 p-4 sm:grid-cols-2">
            <h2 className="font-bold sm:col-span-2">{pick(lang, "Payout details", "भुगतान विवरण")}</h2>
            <Field label={t("vreg.bankName")}>
              <Input name="bankName" maxLength={80} />
            </Field>
            <Field label={t("vreg.bankAccount")}>
              <Input name="bankAccount" inputMode="numeric" maxLength={18} autoComplete="off" />
            </Field>
            <Field label={t("vreg.ifsc")}>
              <Input name="ifsc" maxLength={11} className="uppercase" />
            </Field>
            <Field label={t("vreg.upi")}>
              <Input name="upi" maxLength={60} />
            </Field>
            <p className="text-xs text-gray-500 sm:col-span-2">🔒 {t("vreg.bankNote")}</p>
          </Card>

          <Card className="p-4">
            <h2 className="mb-2 font-bold">{t("vreg.hours")}</h2>
            <HoursFields lang={lang} />
          </Card>
        </ActionForm>
      )}
    </div>
  );
}
