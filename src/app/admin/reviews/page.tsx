import Link from "next/link";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/time";
import { ActionForm } from "@/components/action-form";
import { Badge, PageHeader, Table, Td } from "@/components/ui";
import { adminToggleReview } from "@/app/actions/admin";

export const metadata = { title: "Reviews" };

export default async function AdminReviews() {
  const reviews = await db.review.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { shop: { select: { name: true } }, rider: { select: { fullName: true } }, user: { select: { name: true, phone: true } }, order: { select: { id: true, orderNo: true } } },
  });
  return (
    <div>
      <PageHeader title="Ratings & reviews" subtitle="Hidden reviews are excluded from shop ratings." />
      <Table head={["When", "Order", "Customer", "Shop", "Rider", "Comment", ""]}>
        {reviews.map((r) => (
          <tr key={r.id} className={r.hidden ? "opacity-50" : ""}>
            <Td className="whitespace-nowrap text-xs">{formatDateTime(r.createdAt)}</Td>
            <Td>
              <Link href={`/admin/orders/${r.order.id}`} className="font-mono text-brand-green">
                {r.order.orderNo}
              </Link>
            </Td>
            <Td>{r.user.name ?? r.user.phone}</Td>
            <Td>
              {r.shop.name} {"★".repeat(r.shopRating)}
            </Td>
            <Td>{r.rider ? `${r.rider.fullName} ${"★".repeat(r.deliveryRating ?? 0)}` : "—"}</Td>
            <Td className="max-w-xs">{r.comment}</Td>
            <Td>
              {r.hidden && <Badge>Hidden</Badge>}
              <ActionForm action={adminToggleReview}>
                <input type="hidden" name="id" value={r.id} />
                <button className="text-xs text-brand-green underline">{r.hidden ? "Unhide" : "Hide"}</button>
              </ActionForm>
            </Td>
          </tr>
        ))}
      </Table>
    </div>
  );
}
