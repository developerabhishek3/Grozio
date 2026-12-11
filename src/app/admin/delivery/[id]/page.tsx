import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { formatPaise } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { riderBalance } from "@/server/services/ledger";
import { getSettings } from "@/server/settings";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, Field, Input, PageHeader, Stat, Table, Td } from "@/components/ui";
import { adminCodDeposit, adminRecordPayout, adminRiderIncentive, adminRiderUpdate } from "@/app/actions/admin";

export const metadata = { title: "Delivery partner" };

function Op({ riderId, op, label, variant = "secondary" }: { riderId: string; op: string; label: string; variant?: "primary" | "secondary" | "danger" }) {
  return (
    <ActionForm action={adminRiderUpdate} submitLabel={label} submitVariant={variant}>
      <input type="hidden" name="id" value={riderId} />
      <input type="hidden" name="op" value={op} />
    </ActionForm>
  );
}

export default async function AdminRider({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await db.deliveryProfile.findUnique({ where: { id }, include: { user: true } });
  if (!r) notFound();
  const [bal, settings, recent, payouts] = await Promise.all([
    riderBalance(r.id),
    getSettings(),
    db.deliveryAssignment.findMany({ where: { riderId: r.id }, orderBy: { offeredAt: "desc" }, take: 30, include: { order: { select: { orderNo: true, id: true, paymentMethod: true, totalPaise: true, riderEarningPaise: true } } } }),
    db.payout.findMany({ where: { riderId: r.id }, orderBy: { createdAt: "desc" }, take: 10 }),
  ]);
  return (
    <div className="max-w-5xl space-y-4">
      <PageHeader
        title={r.fullName}
        subtitle={
          <>
            <Link href={`/admin/customers/${r.userId}`} className="text-brand-green">
              {r.user.phone}
            </Link>{" "}
            · <Badge tone={r.verificationStatus === "VERIFIED" ? "green" : r.verificationStatus === "PENDING" ? "yellow" : "red"}>{r.verificationStatus}</Badge> · {r.active ? "active" : "inactive"} · {r.isOnline ? "🟢 online" : "offline"} · last seen{" "}
            {formatDateTime(r.lastSeenAt)}
          </>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Total earnings" value={formatPaise(bal.earnings)} />
        <Stat label="Paid out" value={formatPaise(bal.paidOut)} />
        <Stat label="COD cash held" value={formatPaise(bal.codHeld)} tone={bal.codHeld > 0 ? "yellow" : undefined} />
        <Stat label="Net payable" value={formatPaise(bal.balance)} tone={bal.balance >= 0 ? "green" : "red"} hint={bal.balance < 0 ? "Rider owes cash" : undefined} />
      </div>
      <Card className="grid gap-2 p-4 text-sm sm:grid-cols-2">
        <div>Address: {r.address}</div>
        <div>Emergency: {r.emergencyContact}</div>
        <div>
          ID: {r.idType} {r.idNumberMasked}{" "}
          {r.idDocKey && (
            <a href={`/api/files/${r.idDocKey}`} target="_blank" rel="noreferrer" className="text-brand-green">
              view document
            </a>
          )}
        </div>
        <div>
          Photo:{" "}
          {r.photoKey ? (
            <a href={`/api/files/${r.photoKey}`} target="_blank" rel="noreferrer" className="text-brand-green">
              view
            </a>
          ) : (
            "—"
          )}
        </div>
        <div>
          Vehicle: {r.vehicleType} {r.vehicleNumber} · DL {r.drivingLicenceNo ?? "—"}
        </div>
        <div>UPI: {r.upiId ?? "—"}</div>
      </Card>
      <Card className="flex flex-wrap gap-2 p-4">
        {r.verificationStatus !== "VERIFIED" && <Op riderId={r.id} op="verify" label="Verify rider" variant="primary" />}
        {r.verificationStatus !== "REJECTED" && <Op riderId={r.id} op="reject" label="Reject" variant="danger" />}
        {r.active ? <Op riderId={r.id} op="deactivate" label="Deactivate" variant="danger" /> : <Op riderId={r.id} op="activate" label="Reactivate" variant="primary" />}
        {r.isOnline && <Op riderId={r.id} op="offline" label="Force offline" />}
        <ActionForm action={adminRiderUpdate} submitLabel="Set pay" className="flex items-end gap-2">
          <input type="hidden" name="id" value={r.id} />
          <input type="hidden" name="op" value="rate" />
          <Field label={`Per-delivery override ₹ (default ₹${settings.delivery.riderBasePayPaise / 100} + ₹${settings.delivery.riderPerKmPaise / 100}/km)`}>
            <Input name="perDelivery" type="number" min={0} step="1" defaultValue={r.perDeliveryPaise != null ? r.perDeliveryPaise / 100 : ""} className="w-28" />
          </Field>
        </ActionForm>
      </Card>
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="p-4">
          <h2 className="mb-2 font-bold">COD deposit</h2>
          <ActionForm action={adminCodDeposit} submitLabel="Record deposit" className="space-y-2">
            <input type="hidden" name="id" value={r.id} />
            <Input name="amount" type="number" step="0.01" min="1" max={bal.codHeld / 100} defaultValue={bal.codHeld > 0 ? bal.codHeld / 100 : ""} required />
            <Input name="memo" placeholder="Memo (receipt no.)" />
          </ActionForm>
        </Card>
        <Card className="p-4">
          <h2 className="mb-2 font-bold">Incentive</h2>
          <ActionForm action={adminRiderIncentive} submitLabel="Add incentive" className="space-y-2">
            <input type="hidden" name="id" value={r.id} />
            <Input name="amount" type="number" step="1" min="1" required placeholder="₹" />
            <Input name="memo" required placeholder="Reason" />
          </ActionForm>
        </Card>
        <Card className="p-4">
          <h2 className="mb-2 font-bold">Payout</h2>
          <ActionForm action={adminRecordPayout} submitLabel="Record payout" confirm="Record this payout as paid?" className="space-y-2">
            <input type="hidden" name="party" value="RIDER" />
            <input type="hidden" name="targetId" value={r.id} />
            <Input name="amount" type="number" step="0.01" min="1" max={Math.max(0, bal.balance) / 100} required placeholder={`≤ ₹${Math.max(0, bal.balance) / 100}`} />
            <Input name="reference" required placeholder="UPI / UTR reference" />
          </ActionForm>
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Table head={["Order", "Offered", "Status", "Earning"]}>
          {recent.map((a) => (
            <tr key={a.id}>
              <Td>
                <Link href={`/admin/orders/${a.order.id}`} className="font-mono text-brand-green">
                  {a.order.orderNo}
                </Link>{" "}
                <span className="text-xs">{a.order.paymentMethod}</span>
              </Td>
              <Td>{formatDateTime(a.offeredAt)}</Td>
              <Td>{a.status}</Td>
              <Td>{a.status === "COMPLETED" ? formatPaise(a.order.riderEarningPaise) : "—"}</Td>
            </tr>
          ))}
        </Table>
        <Table head={["Payout", "Amount", "Ref"]}>
          {payouts.map((p) => (
            <tr key={p.id}>
              <Td>{formatDateTime(p.paidAt ?? p.createdAt)}</Td>
              <Td>{formatPaise(p.amountPaise)}</Td>
              <Td className="font-mono text-xs">{p.reference}</Td>
            </tr>
          ))}
        </Table>
      </div>
    </div>
  );
}
