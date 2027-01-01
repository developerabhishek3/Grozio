import { pageMetadata } from "@/lib/seo";
import { db } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { formatPaise } from "@/lib/money";
import { formatDate } from "@/lib/time";
import { EmptyState, PageHeader } from "@/components/ui";
import { isRetiredCustomerCoupon } from "@/lib/retired-promos";
import { LAUNCH_OFFER_CODE } from "@/lib/launch-offer";

export async function generateMetadata() {
  const { t } = await getT();
  return pageMetadata({ title: t("nav.offers"), description: "See current offers on food, sweets and groceries delivered by DwaarTak in Niwari.", path: "/offers" });
}

export default async function OffersPage() {
  const { t, lang } = await getT();
  const now = new Date();
  const coupons = await db.coupon.findMany({
    where: { active: true, startsAt: { lte: now }, endsAt: { gte: now } },
    include: { shop: { select: { name: true, nameHi: true, status: true } }, category: { select: { name: true, nameHi: true } } },
    orderBy: { endsAt: "asc" },
  });
  const visible = coupons.filter((c) => (!c.shop || c.shop.status === "ACTIVE") && !isRetiredCustomerCoupon(c.code));
  return (
    <div>
      <PageHeader title={t("nav.offers")} />
      {visible.length === 0 ? (
        <EmptyState icon="🏷️" title={t("common.none")} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {visible.map((c) => (
            <div key={c.id} className="rounded-xl border-2 border-dashed border-brand-green bg-white p-4">
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-green-50 px-3 py-1 font-mono text-lg font-black text-brand-green">{c.code}</span>
                <span className="text-xs text-gray-500">
                  {lang === "hi" ? "वैध" : "Valid till"} {formatDate(c.endsAt, lang)}
                </span>
              </div>
              <p className="mt-2 font-semibold">{pick(lang, c.description, c.descriptionHi)}</p>
              <ul className="mt-1 text-xs text-gray-600">
                {c.minOrderPaise > 0 && (
                  <li>
                    {t("shop.minOrder")}: {formatPaise(c.minOrderPaise)}
                  </li>
                )}
                {c.maxDiscountPaise && <li>Max: {formatPaise(c.maxDiscountPaise)}</li>}
                {c.shop && <li>🏪 {pick(lang, c.shop.name, c.shop.nameHi)}</li>}
                {c.category && <li>🗂️ {pick(lang, c.category.name, c.category.nameHi)}</li>}
                {c.firstOrderOnly && <li>{lang === "hi" ? "केवल पहला ऑर्डर" : "First order only"}</li>}
                {c.code === LAUNCH_OFFER_CODE && <li>{t("launchOffer.liveHint")}</li>}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
