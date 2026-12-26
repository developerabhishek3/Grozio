import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { ActionForm } from "@/components/action-form";
import { LangToggle } from "@/components/store/client-bits";
import { Alert, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { registerRider } from "@/app/actions/delivery";

export const metadata = { title: "Become a delivery partner" };

export default async function RiderRegisterPage() {
  const user = await requireUser("/delivery/register");
  const { t, lang } = await getT();
  if (await db.deliveryProfile.count({ where: { userId: user.id } })) redirect("/delivery");
  const blocked = user.role === "VENDOR" || user.role === "ADMIN" || user.role === "SUBADMIN";
  return (
    <div className="mx-auto max-w-2xl p-4">
      <div className="mb-4 flex items-center justify-between">
        <Link href="/" className="text-xl font-black">
          <span className="text-brand-yellow-dark">Dwaar</span>
          <span className="text-brand-green">Tak</span> <span className="text-sm font-semibold text-gray-500">· {t("rider.portal")}</span>
        </Link>
        <LangToggle />
      </div>
      <h1 className="mb-1 text-2xl font-bold">{t("rreg.title")}</h1>
      <p className="mb-4 text-sm text-gray-600">{pick(lang, "Earn per delivery in Niwari. You can start after verification.", "निवाड़ी में हर डिलीवरी पर कमाएँ। सत्यापन के बाद शुरू करें।")}</p>
      {blocked ? (
        <Alert tone="red">{pick(lang, "This account is a shop/admin account. Use a different mobile number.", "यह दुकान/एडमिन खाता है। दूसरा मोबाइल नंबर इस्तेमाल करें।")}</Alert>
      ) : (
        <ActionForm action={registerRider} submitLabel={t("rreg.submit")} submitClassName="w-full h-12" className="space-y-4">
          <Card className="grid gap-3 p-4 sm:grid-cols-2">
            <Field label={t("rreg.fullName")} required>
              <Input name="fullName" required defaultValue={user.name ?? ""} maxLength={80} />
            </Field>
            <Field label={t("rreg.emergency")} required>
              <Input name="emergency" required inputMode="tel" maxLength={14} />
            </Field>
            <Field label={t("rreg.address")} required className="sm:col-span-2">
              <Textarea name="address" required minLength={5} maxLength={250} />
            </Field>
            <Field label={t("rreg.photo")}>
              <Input type="file" name="photo" accept="image/jpeg,image/png,image/webp" />
            </Field>
            <Field label={t("rreg.vehicleType")} required>
              <Select name="vehicleType" defaultValue="MOTORCYCLE">
                <option value="MOTORCYCLE">🏍️ {pick(lang, "Motorcycle", "मोटरसाइकिल")}</option>
                <option value="SCOOTER">🛵 {pick(lang, "Scooter", "स्कूटर")}</option>
                <option value="BICYCLE">🚲 {pick(lang, "Bicycle", "साइकिल")}</option>
                <option value="ON_FOOT">🚶 {pick(lang, "On foot", "पैदल")}</option>
              </Select>
            </Field>
            <Field label={t("rreg.vehicleNumber")}>
              <Input name="vehicleNumber" maxLength={20} className="uppercase" />
            </Field>
            <Field label={t("rreg.licence")}>
              <Input name="licence" maxLength={30} />
            </Field>
          </Card>
          <Card className="grid gap-3 p-4 sm:grid-cols-2">
            <Field label={t("rreg.idType")} required>
              <Select name="idType" defaultValue="AADHAAR">
                <option value="AADHAAR">Aadhaar</option>
                <option value="VOTER_ID">Voter ID</option>
                <option value="PAN">PAN</option>
                <option value="DL">Driving licence</option>
              </Select>
            </Field>
            <Field label={t("rreg.idNumber")} required hint={t("rreg.idNote")}>
              <Input name="idNumber" required maxLength={20} autoComplete="off" />
            </Field>
            <Field label={t("rreg.idDoc")} required hint="JPG/PNG/PDF ≤ 5 MB">
              <Input type="file" name="idDoc" required accept="image/jpeg,image/png,image/webp,application/pdf" />
            </Field>
            <Field label={t("rreg.upi")}>
              <Input name="upi" maxLength={60} />
            </Field>
          </Card>
        </ActionForm>
      )}
    </div>
  );
}
