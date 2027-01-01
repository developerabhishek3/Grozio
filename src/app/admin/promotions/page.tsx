import type { Banner, Coupon } from "@prisma/client";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { formatDate, formatDateTime } from "@/lib/time";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, Field, Input, PageHeader, Select, Stat, Table, Td } from "@/components/ui";
import { adminSaveBanner, adminSaveCoupon, adminToggleLaunchOffer } from "@/app/actions/admin";
import { getAdminLaunchOffer } from "@/server/launch-offer";

export const metadata = { title: "Promotions" };

const dateInput = (d: Date) => new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 16);

function CouponForm({ c, shops, cats }: { c?: Coupon; shops: { id: string; name: string }[]; cats: { id: string; name: string }[] }) {
  const now = new Date();
  return (
    <ActionForm action={adminSaveCoupon} submitLabel={c ? "Save" : "Create coupon"} className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
      {c && <input type="hidden" name="id" value={c.id} />}
      <Field label="Code">
        <Input name="code" required defaultValue={c?.code} className="uppercase" />
      </Field>
      <Field label="Type">
        <Select name="type" defaultValue={c?.type ?? "FLAT"}>
          <option value="FLAT">FLAT ₹</option>
          <option value="PERCENT">PERCENT %</option>
          <option value="FREE_DELIVERY">FREE DELIVERY</option>
        </Select>
      </Field>
      <Field label="Value (₹ or %)">
        <Input name="value" type="number" step="0.01" defaultValue={c ? (c.type === "FLAT" ? c.value / 100 : c.value) : ""} />
      </Field>
      <Field label="Max discount ₹">
        <Input name="maxDiscount" type="number" defaultValue={c?.maxDiscountPaise != null ? c.maxDiscountPaise / 100 : ""} />
      </Field>
      <Field label="Min order ₹">
        <Input name="minOrder" type="number" defaultValue={c ? c.minOrderPaise / 100 : 0} />
      </Field>
      <Field label="Per-user limit">
        <Input name="perUserLimit" type="number" min={1} defaultValue={c?.perUserLimit ?? 1} />
      </Field>
      <Field label="Description" className="sm:col-span-2">
        <Input name="description" required defaultValue={c?.description} />
      </Field>
      <Field label="Description (Hindi)" className="sm:col-span-2">
        <Input name="descriptionHi" defaultValue={c?.descriptionHi ?? ""} />
      </Field>
      <Field label="Total usage limit">
        <Input name="usageLimit" type="number" defaultValue={c?.usageLimit ?? ""} />
      </Field>
      <Field label="Shop (optional)">
        <Select name="shopId" defaultValue={c?.shopId ?? ""}>
          <option value="">All shops</option>
          {shops.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Category (optional)">
        <Select name="categoryId" defaultValue={c?.categoryId ?? ""}>
          <option value="">All categories</option>
          {cats.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Starts (IST)">
        <Input name="startsAt" type="datetime-local" required defaultValue={dateInput(c?.startsAt ?? now)} />
      </Field>
      <Field label="Ends (IST)">
        <Input name="endsAt" type="datetime-local" required defaultValue={dateInput(c?.endsAt ?? new Date(now.getTime() + 30 * 86400_000))} />
      </Field>
      <div className="flex flex-col justify-end gap-1 text-sm">
        <label>
          <input type="checkbox" name="firstOrderOnly" defaultChecked={c?.firstOrderOnly} /> First order only
        </label>
        <label>
          <input type="checkbox" name="active" defaultChecked={c?.active ?? true} /> Active
        </label>
      </div>
    </ActionForm>
  );
}

function BannerForm({ b }: { b?: Banner }) {
  return (
    <ActionForm action={adminSaveBanner} submitLabel={b ? "Save" : "Create banner"} className="grid gap-2 sm:grid-cols-4">
      {b && <input type="hidden" name="id" value={b.id} />}
      <Field label="Title">
        <Input name="title" required defaultValue={b?.title} />
      </Field>
      <Field label="Title (Hindi)">
        <Input name="titleHi" defaultValue={b?.titleHi ?? ""} />
      </Field>
      <Field label="Subtitle">
        <Input name="subtitle" defaultValue={b?.subtitle ?? ""} />
      </Field>
      <Field label="Subtitle (Hindi)">
        <Input name="subtitleHi" defaultValue={b?.subtitleHi ?? ""} />
      </Field>
      <Field label="Link (internal)">
        <Input name="link" placeholder="/offers" defaultValue={b?.link ?? ""} />
      </Field>
      <Field label="Background">
        <Input name="bgColor" type="color" defaultValue={b?.bgColor ?? "#F8CB46"} className="h-10 p-1" />
      </Field>
      <Field label="Sort">
        <Input name="sortOrder" type="number" defaultValue={b?.sortOrder ?? 0} />
      </Field>
      <Field label="Image">
        <Input name="image" type="file" accept="image/jpeg,image/png,image/webp" />
      </Field>
      <label className="text-sm">
        <input type="checkbox" name="active" defaultChecked={b?.active ?? true} /> Active
      </label>
    </ActionForm>
  );
}

export default async function AdminPromotions() {
  const [coupons, banners, shops, cats, featured, launch] = await Promise.all([
    db.coupon.findMany({ orderBy: { createdAt: "desc" } }),
    db.banner.findMany({ orderBy: { sortOrder: "asc" } }),
    db.shop.findMany({ where: { status: "ACTIVE" }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.category.findMany({ select: { id: true, name: true }, orderBy: { sortOrder: "asc" } }),
    db.shop.findMany({ where: { featured: true }, select: { name: true } }),
    getAdminLaunchOffer(),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title="Promotions" subtitle={`Featured shops: ${featured.map((f) => f.name).join(", ") || "none"} (toggle on each shop's page)`} />
      {launch && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold">FIRST100 launch campaign</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Successfully redeemed" value={launch.redeemed} />
            <Stat label="Remaining availability" value={launch.remaining ?? "—"} />
            <Stat label="Discount expenditure" value={formatPaise(launch.expenditurePaise)} />
            <Stat
              label="Campaign status"
              value={launch.campaignExpired ? "Expired" : launch.coupon.active ? "Live" : "Disabled"}
              hint={launch.coupon.autoExpired ? "Automatically expired after the redemption cap" : undefined}
            />
          </div>
          <Card className="flex flex-wrap items-center gap-3 p-4">
            <p className="text-sm text-gray-600">
              Valid {formatDate(launch.coupon.startsAt)} – {formatDate(launch.coupon.endsAt)}. Per customer: {launch.coupon.perUserLimit} use.
              Duplicate redemptions are blocked per account.
            </p>
            <ActionForm
              action={adminToggleLaunchOffer}
              submitLabel={launch.coupon.active ? "Disable campaign" : "Enable campaign"}
              submitVariant={launch.coupon.active ? "danger" : "primary"}
            >
              <input type="hidden" name="enable" value={launch.coupon.active ? "0" : "1"} />
            </ActionForm>
          </Card>
          <Table head={["Order", "Customer", "Status", "Discount", "Total", "Placed"]}>
            {launch.orders.map((o) => (
              <tr key={o.id}>
                <Td className="font-mono">{o.orderNo}</Td>
                <Td>
                  {o.customer.name ?? "—"}
                  <div className="text-xs text-gray-500">{o.customer.phone}</div>
                </Td>
                <Td>{o.status}</Td>
                <Td>− {formatPaise(o.discountPaise)}</Td>
                <Td>{formatPaise(o.totalPaise)}</Td>
                <Td className="text-xs">{formatDateTime(o.createdAt)}</Td>
              </tr>
            ))}
          </Table>
        </section>
      )}
      <section className="space-y-3">
        <h2 className="text-lg font-bold">Coupons</h2>
        <Card className="p-4">
          <CouponForm shops={shops} cats={cats} />
        </Card>
        <Table head={["Code", "Offer", "Valid", "Used", "Status", ""]}>
          {coupons.map((c) => (
            <tr key={c.id}>
              <Td className="font-mono font-bold">{c.code}</Td>
              <Td>
                {c.type === "FLAT" ? formatPaise(c.value) : c.type === "PERCENT" ? `${c.value}%` : "Free delivery"} · min {formatPaise(c.minOrderPaise)}
                <div className="text-xs text-gray-500">{c.description}</div>
              </Td>
              <Td className="text-xs">
                {formatDate(c.startsAt)} – {formatDate(c.endsAt)}
              </Td>
              <Td>
                {c.usedCount}
                {c.usageLimit ? ` / ${c.usageLimit}` : ""}
              </Td>
              <Td>{c.active && c.endsAt > new Date() ? <Badge tone="green">Live</Badge> : <Badge>Off</Badge>}</Td>
              <Td>
                <details>
                  <summary className="cursor-pointer text-sm text-brand-green">Edit</summary>
                  <div className="mt-2 w-[900px] max-w-[80vw]">
                    <CouponForm c={c} shops={shops} cats={cats} />
                  </div>
                </details>
              </Td>
            </tr>
          ))}
        </Table>
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-bold">Home banners</h2>
        <Card className="p-4">
          <BannerForm />
        </Card>
        {banners.map((b) => (
          <Card key={b.id} className="p-3">
            <div className="mb-2 flex items-center gap-2 rounded p-2" style={{ background: b.bgColor }}>
              <b>{b.title}</b> <span className="text-sm">{b.subtitle}</span> {!b.active && <Badge>Off</Badge>}
            </div>
            <details>
              <summary className="cursor-pointer text-sm text-brand-green">Edit</summary>
              <div className="mt-2">
                <BannerForm b={b} />
              </div>
            </details>
          </Card>
        ))}
      </section>
    </div>
  );
}
