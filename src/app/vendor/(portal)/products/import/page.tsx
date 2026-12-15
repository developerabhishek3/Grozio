import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { getVendorContext } from "@/server/vendor";
import { ActionForm } from "@/components/action-form";
import { Card, Input, PageHeader } from "@/components/ui";
import { importProductsCsv } from "@/app/actions/vendor";

const SAMPLE = `name,name_hi,category_slug,brand,variant_label,unit,price,mrp,stock,sku,barcode,tax_rate,description
Aashirvaad Atta,आशीर्वाद आटा,grocery-staples,Aashirvaad,5 kg,pack,265,290,20,,,5,Whole wheat atta
Aashirvaad Atta,आशीर्वाद आटा,grocery-staples,Aashirvaad,10 kg,pack,520,560,10,,,5,Whole wheat atta`;

export default async function ImportPage() {
  await getVendorContext("/vendor/products/import");
  const { t, lang } = await getT();
  const cats = await db.category.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } });
  return (
    <div className="max-w-3xl space-y-4">
      <PageHeader title={t("vendor.bulkImport")} />
      <Card className="space-y-3 p-4 text-sm">
        <p>{t("vendor.csvHelp")}</p>
        <p className="text-gray-600">
          {pick(lang, "One row per variant. Rows with the same product name are grouped. Existing variants (same product + label) are updated.", "हर वैरिएंट के लिए एक पंक्ति। एक ही नाम वाली पंक्तियाँ एक उत्पाद में जुड़ेंगी। मौजूदा वैरिएंट अपडेट होंगे।")}
        </p>
        <pre className="overflow-x-auto rounded bg-gray-100 p-2 text-xs">{SAMPLE}</pre>
        <a href={`data:text/csv;charset=utf-8,${encodeURIComponent("\uFEFF" + SAMPLE)}`} download="dwaartak-products-sample.csv" className="font-semibold text-brand-green">
          ⬇ {pick(lang, "Download sample CSV", "नमूना CSV डाउनलोड करें")}
        </a>
        <details>
          <summary className="cursor-pointer font-semibold">category_slug</summary>
          <ul className="mt-1 grid grid-cols-2 gap-1 text-xs">
            {cats.map((c) => (
              <li key={c.id}>
                <code>{c.slug}</code> — {pick(lang, c.name, c.nameHi)}
              </li>
            ))}
          </ul>
        </details>
      </Card>
      <Card className="p-4">
        <ActionForm action={importProductsCsv} submitLabel={t("vendor.import")} className="flex flex-wrap items-center gap-3">
          <Input type="file" name="csv" accept=".csv,text/csv" required className="w-auto" />
        </ActionForm>
      </Card>
    </div>
  );
}
