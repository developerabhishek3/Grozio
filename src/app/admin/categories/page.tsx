import type { Category } from "@prisma/client";
import { db } from "@/lib/db";
import { ActionForm } from "@/components/action-form";
import { Card, Input, PageHeader } from "@/components/ui";
import { adminSaveCategory } from "@/app/actions/admin";

export const metadata = { title: "Categories" };

function Row({ c, count }: { c?: Category; count?: number }) {
  return (
    <ActionForm action={adminSaveCategory} submitLabel={c ? "Save" : "Add"} className="grid items-center gap-2 sm:grid-cols-[60px_1fr_1fr_1fr_70px_auto_auto_auto]">
      {c && <input type="hidden" name="id" value={c.id} />}
      <Input name="icon" defaultValue={c?.icon ?? "🛒"} aria-label="Icon" />
      <Input name="slug" defaultValue={c?.slug} placeholder="slug" required aria-label="Slug" />
      <Input name="name" defaultValue={c?.name} placeholder="Name" required aria-label="Name" />
      <Input name="nameHi" defaultValue={c?.nameHi} placeholder="नाम" required aria-label="Hindi name" />
      <Input name="sortOrder" type="number" defaultValue={c?.sortOrder ?? 0} aria-label="Sort" />
      <label className="text-xs">
        <input type="checkbox" name="restricted" defaultChecked={c?.restricted} /> Restricted
      </label>
      <label className="text-xs">
        <input type="checkbox" name="active" defaultChecked={c?.active ?? true} /> Active {count != null && <span className="text-gray-500">({count})</span>}
      </label>
    </ActionForm>
  );
}

export default async function AdminCategories() {
  const cats = await db.category.findMany({ orderBy: { sortOrder: "asc" }, include: { _count: { select: { products: true } } } });
  return (
    <div className="space-y-3">
      <PageHeader title="Categories" subtitle="Inactive categories stay hidden from the store. Restricted categories can only be listed by verified pharmacies." />
      <Card className="space-y-2 p-4">
        {cats.map((c) => (
          <Row key={c.id} c={c} count={c._count.products} />
        ))}
        <div className="border-t pt-3">
          <Row />
        </div>
      </Card>
    </div>
  );
}
