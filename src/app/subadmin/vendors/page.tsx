import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { requireSubadmin } from "@/server/subadmin";
import { ACTIVE_STATUSES } from "@/server/order-state";
import { subadminToggleShop, updateVendorContact } from "@/app/actions/subadmin";
import { ActionForm } from "@/components/action-form";
import { CallLink, VendorContact } from "@/components/vendor-contact";
import { Badge, Card, EmptyState, Field, Input, PageHeader } from "@/components/ui";

export const metadata = { title: "Vendor contacts" };

export default async function SubadminVendors({ searchParams }: { searchParams: Promise<{ q?: string; shop?: string }> }) {
  await requireSubadmin("/subadmin/vendors");
  const sp = await searchParams;
  const { lang } = await getT();
  const l = (en: string, hi: string) => pick(lang, en, hi);
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 100) : "";
  const shopId = typeof sp.shop === "string" ? sp.shop : "";
  const where: Prisma.ShopWhereInput = {
    ...(shopId ? { id: shopId } : {}),
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { nameHi: { contains: q, mode: "insensitive" } },
            { addressLine: { contains: q, mode: "insensitive" } },
            { contactPhone: { contains: q } },
            { vendor: { ownerName: { contains: q, mode: "insensitive" } } },
            { vendor: { user: { phone: { contains: q } } } },
          ],
        }
      : {}),
  };
  const [shops, unlinked] = await Promise.all([
    db.shop.findMany({
      where,
      orderBy: { name: "asc" },
      select: {
        id: true, name: true, nameHi: true, addressLine: true, landmark: true, contactPhone: true,
        status: true, isAcceptingOrders: true,
        zone: { select: { name: true } },
        vendor: { select: { ownerName: true, user: { select: { phone: true, name: true } } } },
        _count: { select: { orders: { where: { status: { in: ACTIVE_STATUSES } } } } },
      },
    }),
    shopId
      ? Promise.resolve([])
      : db.vendorProfile.findMany({
          where: {
            shops: { none: {} },
            ...(q ? { OR: [{ ownerName: { contains: q, mode: "insensitive" } }, { user: { phone: { contains: q } } }] } : {}),
          },
          select: { id: true, ownerName: true, user: { select: { phone: true } } },
          orderBy: { ownerName: "asc" },
        }),
  ]);

  return (
    <div>
      <PageHeader
        title={l("Vendor contacts", "वेंडर संपर्क")}
        subtitle={`${shops.length + unlinked.length} ${l("contacts", "संपर्क")}`}
      />
      <form action="/subadmin/vendors" className="mb-4 flex flex-wrap gap-2">
        <Input name="q" defaultValue={q} className="min-w-0 flex-1 basis-48" placeholder={l("Search shop, vendor, phone, or area", "दुकान, वेंडर, फ़ोन या क्षेत्र खोजें")} aria-label={l("Search vendors", "वेंडर खोजें")} />
        <button className="min-h-11 rounded-lg bg-gray-900 px-4 text-sm font-semibold text-white">{l("Search", "खोजें")}</button>
        {(q || shopId) && <Link href="/subadmin/vendors" className="inline-flex items-center px-2 text-sm text-brand-green">{l("Show all", "सभी दिखाएँ")}</Link>}
      </form>
      {shops.length + unlinked.length === 0 && <EmptyState icon="🏪" title={l("No vendors found", "कोई वेंडर नहीं मिला")} />}
      <div className="grid gap-3 lg:grid-cols-2">
        {shops.map((s) => (
          <Card key={s.id} className="min-w-0 space-y-3 p-4">
            <div className="flex flex-wrap gap-2">
              <Badge tone={s.status === "ACTIVE" ? "green" : "gray"}>{s.status}</Badge>
              {s.zone && <Badge>{s.zone.name}</Badge>}
              <Badge tone={s.isAcceptingOrders ? "blue" : "red"}>
                {s.isAcceptingOrders ? l("Accepting orders", "ऑर्डर ले रहे हैं") : l("Orders paused", "ऑर्डर रुके हैं")}
              </Badge>
            </div>
            <VendorContact shop={s} lang={lang} />
            <Link href={`/subadmin?tab=all&shop=${s.id}`} className="inline-block text-sm font-semibold text-brand-green">
              {l("View orders", "ऑर्डर देखें")} · {s._count.orders} {l("active", "सक्रिय")}
            </Link>
            <details className="rounded-lg border p-3" open={!!shopId && !s.contactPhone}>
              <summary className="cursor-pointer text-sm font-semibold">{l("Manage shop contact and availability", "दुकान का संपर्क और उपलब्धता बदलें")}</summary>
              <div className="mt-3 space-y-3">
                <ActionForm action={updateVendorContact} submitLabel={l("Save contact", "संपर्क सेव करें")} submitVariant="secondary" className="space-y-2">
                  <input type="hidden" name="shopId" value={s.id} />
                  <Field label={l("Shop mobile number", "दुकान का मोबाइल नंबर")} required>
                    <Input name="phone" type="tel" required defaultValue={s.contactPhone ?? ""} />
                  </Field>
                </ActionForm>
                <ActionForm
                  action={subadminToggleShop}
                  submitLabel={s.isAcceptingOrders ? l("Pause new orders", "नए ऑर्डर रोकें") : l("Resume new orders", "नए ऑर्डर फिर शुरू करें")}
                  submitVariant="secondary"
                  confirm={s.isAcceptingOrders ? l("Pause new orders for this shop?", "इस दुकान के नए ऑर्डर रोकें?") : l("Resume new orders for this shop?", "इस दुकान के नए ऑर्डर फिर शुरू करें?")}
                >
                  <input type="hidden" name="shopId" value={s.id} />
                  <input type="hidden" name="accepting" value={s.isAcceptingOrders ? "false" : "true"} />
                </ActionForm>
              </div>
            </details>
          </Card>
        ))}
        {unlinked.map((v) => (
          <Card key={v.id} className="space-y-2 p-4 text-sm">
            <div className="font-bold">{v.ownerName}</div>
            <div className="text-gray-600">{l("Vendor without a shop", "बिना दुकान वाला वेंडर")}</div>
            <CallLink phone={v.user.phone} label={l("Vendor", "वेंडर")} />
          </Card>
        ))}
      </div>
    </div>
  );
}
