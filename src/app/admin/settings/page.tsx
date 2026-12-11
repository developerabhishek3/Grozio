import { getSettings, type PlatformSettings } from "@/server/settings";
import { formatFieldValue, SETTINGS_FORM } from "@/server/settings-form";
import { ActionForm } from "@/components/action-form";
import { Card, Field, Input, PageHeader, Select, Textarea } from "@/components/ui";
import { adminSaveSettings } from "@/app/actions/admin";

export const metadata = { title: "Settings" };

export default async function AdminSettings() {
  const settings = await getSettings();
  return (
    <div className="max-w-4xl space-y-4">
      <PageHeader title="Platform settings" subtitle="Changes apply immediately and are recorded in the audit log." />
      {(Object.keys(SETTINGS_FORM) as (keyof PlatformSettings)[]).map((section) => {
        const def = SETTINGS_FORM[section];
        const values = settings[section] as Record<string, unknown>;
        return (
          <Card key={section} className="p-4" id={section}>
            <h2 className="mb-3 text-lg font-bold">{def.title}</h2>
            <ActionForm action={adminSaveSettings} submitLabel={`Save ${def.title.toLowerCase()}`} className="grid gap-3 sm:grid-cols-2">
              <input type="hidden" name="section" value={section} />
              {def.fields.map((f) => {
                const v = formatFieldValue(f.type, values[f.key]);
                if (f.type === "bool")
                  return (
                    <label key={f.key} className="flex items-center gap-2 text-sm sm:col-span-2">
                      <input type="checkbox" name={f.key} defaultChecked={Boolean(values[f.key])} /> {f.label}
                    </label>
                  );
                const wide = f.type === "textarea" || f.type === "slabs";
                return (
                  <Field key={f.key} label={f.label} hint={f.hint} className={wide ? "sm:col-span-2" : ""}>
                    {typeof f.type === "object" ? (
                      <Select name={f.key} defaultValue={v}>
                        {f.type.select.map((o) => (
                          <option key={o}>{o}</option>
                        ))}
                      </Select>
                    ) : wide ? (
                      <Textarea name={f.key} defaultValue={v} className={f.type === "textarea" ? "min-h-28" : "min-h-20 font-mono"} />
                    ) : (
                      <Input
                        name={f.key}
                        defaultValue={v}
                        type={f.type === "time" ? "time" : f.type === "dateOrNull" ? "date" : ["int", "rupees", "rupeesOrNull", "bps"].includes(f.type) ? "number" : "text"}
                        step={f.type === "int" ? 1 : "0.01"}
                      />
                    )}
                  </Field>
                );
              })}
            </ActionForm>
          </Card>
        );
      })}
    </div>
  );
}
