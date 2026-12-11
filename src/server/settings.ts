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
  return merged as PlatformSettings;
}

export async function saveSettings<K extends SettingsKey>(key: K, value: PlatformSettings[K], userId: string) {
  await db.setting.upsert({
    where: { key },
    create: { key, value: value as object, updatedBy: userId },
    update: { value: value as object, updatedBy: userId },
  });
}
