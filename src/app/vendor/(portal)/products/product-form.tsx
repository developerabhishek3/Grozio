import type { Category, Product, ProductVariant, ShopType } from "@prisma/client";
import { pick, type Lang, type TFn } from "@/lib/i18n";
import { ActionForm, type ActionResult } from "@/components/action-form";
import { Card, Field, Input, Select, Textarea } from "@/components/ui";
import { saveProduct } from "@/app/actions/vendor";

type Props = {
  product?: Product & { variants: ProductVariant[] };
  categories: Category[];
  shopType: ShopType;
  lang: Lang;
  t: TFn;
  /** Defaults to vendor `saveProduct`. Pass `adminSaveProduct` for Super Admin edits. */
  action?: (prev: ActionResult, fd: FormData) => Promise<ActionResult>;
  submitLabel?: string;
};

const rupees = (p: number | null | undefined) => (p == null ? "" : (p / 100).toFixed(2).replace(/\.00$/, ""));

export function ProductForm({ product, categories, shopType, lang, t, action = saveProduct, submitLabel }: Props) {
  const variants = product?.variants.filter((v) => v.active) ?? [];
  const blankRows = Math.max(1, 3 - variants.length);
  const cats = categories.filter((c) => !c.restricted || shopType === "PHARMACY");
  return (
    <ActionForm action={action} submitLabel={submitLabel ?? t("common.save")} submitClassName="w-full sm:w-auto" className="space-y-4">
      {product && <input type="hidden" name="id" value={product.id} />}
      <Card className="grid gap-3 p-4 sm:grid-cols-2">
        <Field label={`${t("common.name")} (English)`} required>
          <Input name="name" required maxLength={120} defaultValue={product?.name} />
        </Field>
        <Field label={`${t("common.name")} (हिंदी)`}>
          <Input name="nameHi" maxLength={120} defaultValue={product?.nameHi ?? ""} />
        </Field>
        <Field label={t("vreg.category")} required>
          <Select name="categoryId" required defaultValue={product?.categoryId}>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {pick(lang, c.name, c.nameHi)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={pick(lang, "Brand", "ब्रांड")}>
          <Input name="brand" maxLength={60} defaultValue={product?.brand ?? ""} />
        </Field>
        <Field label={pick(lang, "GST rate (%)", "GST दर (%)")} hint={pick(lang, "Selling prices include GST", "बिक्री मूल्य में GST शामिल है")}>
          <Select name="taxRate" defaultValue={String((product?.taxRateBps ?? 0) / 100)}>
            {[0, 5, 12, 18, 28].map((r) => (
              <option key={r} value={r}>
                {r}%
              </option>
            ))}
          </Select>
        </Field>
        <Field label="HSN">
          <Input name="hsnCode" maxLength={10} defaultValue={product?.hsnCode ?? ""} />
        </Field>
        <Field label={pick(lang, "Veg / non-veg", "शाकाहारी / मांसाहारी")}>
          <Select name="isVeg" defaultValue={product?.isVeg == null ? "" : product.isVeg ? "veg" : "nonveg"}>
            <option value="">—</option>
            <option value="veg">🟢 Veg</option>
            <option value="nonveg">🔴 Non-veg</option>
          </Select>
        </Field>
        <Field label={pick(lang, "Search keywords (comma separated)", "खोज शब्द (कॉमा से अलग)")} hint="aata, atta, आटा">
          <Input name="tags" maxLength={300} defaultValue={product?.tags.join(", ")} />
        </Field>
        <Field label={`${pick(lang, "Description", "विवरण")} (English)`}>
          <Textarea name="description" maxLength={1000} defaultValue={product?.description ?? ""} />
        </Field>
        <Field label={`${pick(lang, "Description", "विवरण")} (हिंदी)`}>
          <Textarea name="descriptionHi" maxLength={1000} defaultValue={product?.descriptionHi ?? ""} />
        </Field>
        <Field label={pick(lang, "Product photo", "उत्पाद फ़ोटो")} hint="JPG/PNG/WebP ≤ 5 MB">
          <Input type="file" name="image" accept="image/jpeg,image/png,image/webp" />
        </Field>
        <div className="flex flex-col justify-end gap-2 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" name="active" defaultChecked={product?.active ?? true} /> {pick(lang, "Visible to customers", "ग्राहकों को दिखे")}
          </label>
          {shopType === "PHARMACY" && (
            <label className="flex items-center gap-2">
              <input type="checkbox" name="requiresPrescription" defaultChecked={product?.requiresPrescription} /> {pick(lang, "Requires prescription", "पर्चा आवश्यक")}
            </label>
          )}
        </div>
      </Card>

      <Card className="p-4">
        <h2 className="font-bold">{pick(lang, "Variants, price & stock", "वैरिएंट, कीमत और स्टॉक")}</h2>
        <p className="mb-2 text-xs text-gray-500">{pick(lang, "Clear the label of an existing variant to remove it. Loose products (brand left empty) sold by weight or volume automatically include 250 g, 500 g, 750 g, and 1–5 kg (or the equivalent volume). Changing the price of one size updates the other sizes proportionally. Products with a brand keep only the pack sizes you enter.", "किसी वैरिएंट को हटाने के लिए उसका लेबल खाली करें। वजन या मात्रा के अनुसार बिकने वाले खुले उत्पादों (ब्रांड खाली) में 250 ग्राम, 500 ग्राम, 750 ग्राम और 1–5 किलो (या समान मात्रा) अपने आप जुड़ जाते हैं। एक आकार की कीमत बदलने पर अन्य आकारों की कीमत भी उसी अनुपात में बदल जाती है। ब्रांड वाले उत्पादों में केवल आपके दर्ज किए पैक आकार रहते हैं।")}</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-xs text-gray-500">
              <tr>
                <th>{pick(lang, "Label (e.g. 1 kg)", "लेबल (जैसे 1 किलो)")}</th>
                <th>{pick(lang, "Unit", "इकाई")}</th>
                <th>{t("vendor.price")} ₹</th>
                <th>MRP ₹</th>
                <th>{t("vendor.stock")}</th>
                <th>{t("vendor.lowStock")} ≤</th>
                <th>SKU</th>
              </tr>
            </thead>
            <tbody>
              {[...variants, ...Array.from({ length: blankRows }, () => null)].map((v, i) => (
                <tr key={v?.id ?? `new-${i}`}>
                  <td className="pr-1">
                    <input type="hidden" name="v_id" value={v?.id ?? ""} />
                    <Input name="v_label" defaultValue={v?.label} maxLength={40} required={i === 0} />
                  </td>
                  <td className="w-20 pr-1">
                    <Input name="v_unit" defaultValue={v?.unit ?? "pc"} maxLength={10} />
                  </td>
                  <td className="w-24 pr-1">
                    <Input name="v_price" type="number" step="0.01" min="0" defaultValue={rupees(v?.pricePaise)} />
                  </td>
                  <td className="w-24 pr-1">
                    <Input name="v_mrp" type="number" step="0.01" min="0" defaultValue={rupees(v?.mrpPaise)} />
                  </td>
                  <td className="w-20 pr-1">
                    <Input name="v_stock" type="number" min="0" defaultValue={v?.stock ?? 0} />
                  </td>
                  <td className="w-20 pr-1">
                    <Input name="v_low" type="number" min="0" defaultValue={v?.lowStockThreshold ?? 5} />
                  </td>
                  <td className="w-28">
                    <Input name="v_sku" defaultValue={v?.sku ?? ""} maxLength={40} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </ActionForm>
  );
}
