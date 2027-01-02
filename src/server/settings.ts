import "server-only";
import { db } from "@/lib/db";
import { DEFAULT_SETTINGS, type PlatformSettings } from "./settings-defaults";

export { DEFAULT_SETTINGS, type PlatformSettings };
export type { DeliverySlab } from "./settings-defaults";

export type SettingsKey = keyof PlatformSettings;

export async function getSettings(): Promise<PlatformSettings> {
  const rows = await db.setting.findMany();
  const merged = structuredClone(DEFAULT_SETTINGS) as Record<string, unknown>;
  for (const r of rows) {
    if (r.key in merged) {
      merged[r.key] = { ...(merged[r.key] as object), ...(r.value as object) };
    }
  }
  const settings = merged as PlatformSettings;
  // Existing DBs still store the old Grozio brand until seed/admin save.
  if (settings.brand.name === "Grozio" || settings.brand.nameHi === "ग्रोज़ियो" || settings.brand.supportEmail.includes("grozio")) {
    settings.brand = {
      ...settings.brand,
      name: settings.brand.name === "Grozio" ? DEFAULT_SETTINGS.brand.name : settings.brand.name,
      nameHi: settings.brand.nameHi === "ग्रोज़ियो" ? DEFAULT_SETTINGS.brand.nameHi : settings.brand.nameHi,
      supportEmail: settings.brand.supportEmail.includes("grozio")
        ? DEFAULT_SETTINGS.brand.supportEmail
        : settings.brand.supportEmail,
      tagline: settings.brand.tagline.includes("delivered home")
        ? DEFAULT_SETTINGS.brand.tagline
        : settings.brand.tagline,
      taglineHi: settings.brand.taglineHi.includes("अब घर तक")
        ? DEFAULT_SETTINGS.brand.taglineHi
        : settings.brand.taglineHi,
    };
  }
  if (settings.tax.invoicePrefix === "GZ") settings.tax.invoicePrefix = DEFAULT_SETTINGS.tax.invoicePrefix;
  // Checkout is COD-only; rewrite leftover prepaid refund copy stored in older DBs.
  if (settings.policies.refund.includes("Prepaid orders")) {
    settings.policies.refund = DEFAULT_SETTINGS.policies.refund;
    settings.policies.refundHi = DEFAULT_SETTINGS.policies.refundHi;
  }
  // Production DBs may still store the pre-launch draft policy text.
  const draftPolicy = (value: string) => value.includes("[Draft") || value.includes("[मसौदा");
  (["terms", "termsHi", "privacy", "privacyHi", "refund", "refundHi"] as const).forEach((key) => {
    if (draftPolicy(settings.policies[key])) settings.policies[key] = DEFAULT_SETTINGS.policies[key];
  });
  return settings;
}

export async function saveSettings<K extends SettingsKey>(key: K, value: PlatformSettings[K], userId: string) {
  await db.setting.upsert({
    where: { key },
    create: { key, value: value as object, updatedBy: userId },
    update: { value: value as object, updatedBy: userId },
  });
}
