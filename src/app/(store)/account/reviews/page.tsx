import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { formatDate } from "@/lib/time";
import { EmptyState, PageHeader } from "@/components/ui";

export default async function MyReviewsPage() {
  const user = await requireUser("/account/reviews");
  const { t, lang } = await getT();
  const reviews = await db.review.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, include: { shop: true, order: { select: { orderNo: true, id: true } } } });
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("account.reviews")} />
      {reviews.length === 0 ? (
        <EmptyState icon="⭐" title={t("common.none")} />
      ) : (
        <ul className="space-y-2">
          {reviews.map((r) => (
            <li key={r.id} className="rounded-xl border bg-white p-3 text-sm">
              <div className="flex justify-between">
                <b>{pick(lang, r.shop.name, r.shop.nameHi)}</b>
                <Link href={`/orders/${r.order.id}`} className="text-xs text-brand-green">
                  #{r.order.orderNo}
                </Link>
              </div>
              <div>
                🏪 {"★".repeat(r.shopRating)}
                {r.deliveryRating && <> · 🛵 {"★".repeat(r.deliveryRating)}</>}
              </div>
              {r.comment && <p className="mt-1">{r.comment}</p>}
              <div className="text-xs text-gray-400">{formatDate(r.createdAt, lang)}</div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
