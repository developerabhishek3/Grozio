import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { formatDate } from "@/lib/time";
import { vendorBalance } from "@/server/services/ledger";
import { getSettings } from "@/server/settings";
import { shopGate } from "@/server/shop-availability";
import { ActionForm } from "@/components/action-form";
import { Alert, Badge, Card, Field, Input, PageHeader, Stat, Table, Td } from "@/components/ui";
import { adminAttachVendor, adminReviewDocument, adminShopStatus, adminToggleProduct } from "@/app/actions/admin";
import { ShopOpenControls } from "@/components/staff/shop-open-controls";
import { AdminShopForm } from "../shop-form";
import { SHOP_TONE } from "../shared";

export const metadata = { title: "Shop" };

function Op({ shopId, op, label, variant = "secondary", confirm }: { shopId: string; op: string; label: string; variant?: "primary" | "secondary" | "danger"; confirm?: string }) {
  return (
    <ActionForm action={adminShopStatus} submitLabel={label} submitVariant={variant} confirm={confirm}>
      <input type="hidden" name="id" value={shopId} />
      <input type="hidden" name="op" value={op} />
    </ActionForm>
  );
}

export default async function AdminShop({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const shop = await db.shop.findUnique({
    where: { id },
    include: {
      vendor: { include: { user: { select: { phone: true, name: true, status: true } } } },
      documents: { orderBy: { createdAt: "desc" } },
      products: { include: { variants: { where: { active: true } } }, orderBy: { name: "asc" }, take: 200 },
    },
  });
  if (!shop) notFound();
  const [zones, settings, bal, orderStats] = await Promise.all([
    db.serviceZone.findMany({ orderBy: { name: "asc" } }),
    getSettings(),
    vendorBalance(shop.id),
    db.order.groupBy({ by: ["status"], where: { shopId: shop.id }, _count: true }),
  ]);
  const gate = shopGate(shop, settings);
  const delivered = orderStats.find((s) => s.status === "DELIVERED")?._count ?? 0;
  const total = orderStats.reduce((s, x) => s + x._count, 0);

  return (
    <div className="max-w-6xl space-y-4">
      <PageHeader
        title={shop.name}
        subtitle={
          <>
            <Badge tone={SHOP_TONE[shop.status]}>{shop.status}</Badge> {shop.type} · {gate.orderable ? "✅ Orderable now" : `⛔ Not orderable: ${gate.reason}`} ·{" "}
            <Link href={`/shops/${shop.slug}`} className="text-brand-green">
              public page
            </Link>
          </>
        }
      />
      {shop.status === "LEAD" && <Alert tone="blue">This is a lead from a public listing — not shown to customers. Contact the owner, attach their vendor login, verify, then activate. Do not publish the private phone number.</Alert>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Orders" value={total} hint={`${delivered} delivered`} />
        <Stat label="Rating" value={shop.ratingCount ? `★ ${shop.ratingAvg.toFixed(1)}` : "—"} hint={`${shop.ratingCount} reviews`} />
        <Stat label="Balance due to vendor" value={formatPaise(bal.balance)} />
        <Stat label="Paid out" value={formatPaise(bal.paidOut)} />
      </div>

      <Card className="space-y-3 p-4">
        <h2 className="font-bold">Open or close shop</h2>
        <p className="text-sm text-gray-600">Customers can order only while this shop is open. Closing it stops new orders immediately.</p>
        <ShopOpenControls
          shopId={shop.id}
          status={shop.status}
          gate={gate}
          override={shop.openOverride}
          labels={{
            openNow: "Open now",
            closedNow: "Closed now",
            openShop: "Open shop",
            closeShop: "Close shop",
            useHours: "Use daily hours",
            confirmOpen: "Open this shop now so customers can order?",
            confirmClose: "Close this shop now and stop new orders?",
            activateFirst: "Activate the shop before opening it.",
          }}
        />
      </Card>

      <Card className="space-y-3 p-4">
        <h2 className="font-bold">Verification & status</h2>
        <div className="flex flex-wrap gap-2">
          {shop.ownerVerified ? <Op shopId={shop.id} op="unverifyOwner" label="✅ Owner verified (undo)" /> : <Op shopId={shop.id} op="verifyOwner" label="Verify owner" variant="primary" />}
          {shop.complianceVerified ? (
            <Op shopId={shop.id} op="unverifyCompliance" label="✅ Compliance verified (undo)" />
          ) : (
            <Op shopId={shop.id} op="verifyCompliance" label="Verify FSSAI / drug licence" variant="primary" confirm="Confirm you have checked the licence document and number?" />
          )}
          {shop.status !== "ACTIVE" && <Op shopId={shop.id} op="activate" label="Activate shop" variant="primary" confirm="Make this shop live for customers?" />}
          {shop.status === "ACTIVE" && <Op shopId={shop.id} op="suspend" label="Suspend" variant="danger" confirm="Suspend this shop?" />}
          {shop.status !== "DEACTIVATED" && <Op shopId={shop.id} op="deactivate" label="Deactivate" variant="danger" confirm="Deactivate this shop?" />}
          {(shop.status === "SUSPENDED" || shop.status === "DEACTIVATED") && <Op shopId={shop.id} op="pending" label="Move to pending" />}
        </div>
        {shop.vendor ? (
          <p className="text-sm">
            Vendor: <b>{shop.vendor.ownerName}</b> · {shop.vendor.user.phone} · user {shop.vendor.user.status} · payout{" "}
            {shop.vendor.bankAccountLast4 ? `A/c ••••${shop.vendor.bankAccountLast4} ${shop.vendor.bankIfsc ?? ""}` : ""} {shop.vendor.upiId ?? ""} {shop.vendor.bankVerified ? "✅" : "(unverified)"}
          </p>
        ) : (
          <ActionForm action={adminAttachVendor} submitLabel="Attach vendor login" className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="id" value={shop.id} />
            <Field label="Owner name">
              <Input name="ownerName" required />
            </Field>
            <Field label="Owner mobile">
              <Input name="phone" required defaultValue={shop.contactPhone ?? ""} />
            </Field>
          </ActionForm>
        )}
      </Card>

      <Card className="p-4">
        <h2 className="mb-2 font-bold">Documents</h2>
        {shop.documents.length === 0 && <p className="text-sm text-gray-500">No documents uploaded.</p>}
        <ul className="space-y-2 text-sm">
          {shop.documents.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-2">
              <a href={`/api/files/${d.fileKey}`} target="_blank" rel="noreferrer" className="font-semibold text-brand-green">
                {d.type}
              </a>
              <span className="text-xs text-gray-500">{formatDate(d.createdAt)}</span>
              <Badge tone={d.status === "VERIFIED" ? "green" : d.status === "REJECTED" ? "red" : "yellow"}>{d.status}</Badge>
              {d.status === "PENDING" && (
                <>
                  <ActionForm action={adminReviewDocument} submitLabel="Verify">
                    <input type="hidden" name="id" value={d.id} />
                    <input type="hidden" name="status" value="VERIFIED" />
                  </ActionForm>
                  <ActionForm action={adminReviewDocument} submitLabel="Reject" submitVariant="danger" className="flex gap-1">
                    <input type="hidden" name="id" value={d.id} />
                    <input type="hidden" name="status" value="REJECTED" />
                    <Input name="notes" placeholder="Reason" className="w-40 py-1" />
                  </ActionForm>
                </>
              )}
            </li>
          ))}
        </ul>
      </Card>

      <div>
        <h2 className="mb-2 font-bold">Edit shop</h2>
        <AdminShopForm shop={shop} zones={zones} center={{ lat: shop.lat, lng: shop.lng }} />
      </div>

      <div>
        <h2 className="mb-2 font-bold">Products ({shop.products.length})</h2>
        <Table head={["Product", "Variants", "Vendor status", "Admin"]}>
          {shop.products.map((p) => (
            <tr key={p.id}>
              <Td>
                <Link href={`/admin/products/${p.id}`} className="font-semibold text-brand-green hover:underline">
                  {p.name}
                </Link>
              </Td>
              <Td className="text-xs">{p.variants.map((v) => `${v.label} ${formatPaise(v.pricePaise)} (${v.stock})`).join(" · ")}</Td>
              <Td>{p.active ? <Badge tone="green">Active</Badge> : <Badge>Hidden</Badge>}</Td>
              <Td className="space-y-1">
                <Link href={`/admin/products/${p.id}`} className="block text-sm font-semibold text-brand-green hover:underline">
                  Edit price
                </Link>
                <ActionForm action={adminToggleProduct} submitLabel={p.adminDisabled ? "Enable" : "Disable"} submitVariant={p.adminDisabled ? "primary" : "danger"}>
                  <input type="hidden" name="id" value={p.id} />
                </ActionForm>
              </Td>
            </tr>
          ))}
        </Table>
      </div>
    </div>
  );
}
