import Link from "next/link";
import { db } from "@/lib/db";
import { pick, type Lang, type TFn } from "@/lib/i18n";
import { CHOPATI_CATEGORIES, CHOPATI_SLUG, isChopatiLive } from "@/lib/chopati";
import type { ShopView } from "@/server/store";
import { HScroll } from "@/components/h-scroll";
import { ProductCard } from "./cards";
import { ChopatiRefresh } from "./chopati-refresh";

export function ChopatiStatus({ shop, lang }: { shop: ShopView; lang: Lang }) {
  const live = shop.gate.orderable;
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
      <span className={live ? "inline-flex items-center gap-1.5 rounded-full bg-green-700 px-2.5 py-1 text-white" : "inline-flex items-center gap-1.5 rounded-full bg-gray-800 px-2.5 py-1 text-white"}>
        {live && <span className="h-2 w-2 rounded-full bg-green-200" aria-hidden />}
        {live ? pick(lang, "Live now", "अभी लाइव") : pick(lang, "Closed now", "अभी बंद")}
      </span>
      <span className="rounded-full bg-white px-2.5 py-1 text-orange-950">
        {pick(lang, "Daily · 3 PM – 8 PM", "रोज़ · दोपहर 3 – शाम 8 बजे")}
      </span>
    </div>
  );
}

export async function ChopatiSection({ shops, lang, t }: { shops: ShopView[]; lang: Lang; t: TFn }) {
  const shop = shops.find((s) => s.slug === CHOPATI_SLUG);
  if (!shop) return null;
  const products = await db.product.findMany({
    where: {
      shopId: shop.id,
      active: true,
      adminDisabled: false,
      category: { active: true },
      variants: { some: { active: true, stock: { gt: 0 } } },
    },
    include: { variants: { where: { active: true }, orderBy: { sortOrder: "asc" } }, category: true },
    orderBy: { createdAt: "asc" },
  });
  const orderable = shop.gate.orderable && (shop.delivery?.serviceable ?? true);

  return (
    <section aria-labelledby="chopati-heading" className="rounded-2xl border border-orange-200 bg-gradient-to-br from-orange-100 via-amber-50 to-white p-3 md:p-5">
      <ChopatiRefresh initialLive={isChopatiLive()} />
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id="chopati-heading" className="text-lg font-black text-orange-950 md:text-xl">
            <span aria-hidden>🍢 </span>{pick(lang, "Niwari Chopati Live", "निवाड़ी चौपाटी लाइव")}
          </h2>
          <p className="mt-1 text-sm text-gray-700">
            {pick(lang, "Evening street food, all in one place", "शाम का स्ट्रीट फूड, सब एक जगह")}
          </p>
        </div>
        <Link href={`/shops/${shop.slug}`} className="inline-flex min-h-11 items-center rounded-xl bg-orange-700 px-3 text-sm font-bold text-white hover:bg-orange-800">
          {pick(lang, "View menu", "मेनू देखें")} →
        </Link>
      </div>
      <div className="mt-3">
        <ChopatiStatus shop={shop} lang={lang} />
      </div>
      {!shop.gate.orderable && shop.gate.reason === "closed" && shop.openOverride !== "CLOSED" && (
        <p className="mt-2 text-xs text-gray-700">
          {pick(lang, "Browse the menu now. Ordering opens daily at 3 PM.", "अभी मेनू देखें। ऑर्डर रोज़ दोपहर 3 बजे शुरू होंगे।")}
        </p>
      )}
      {!shop.gate.orderable && shop.openOverride === "CLOSED" && (
        <p className="mt-2 text-xs text-gray-700">
          {pick(lang, "This shop is closed now. Ordering will start when it opens again.", "यह दुकान अभी बंद है। खुलने पर ऑर्डर शुरू होंगे।")}
        </p>
      )}
      <HScroll className="mt-3 flex gap-2 pb-1">
        {CHOPATI_CATEGORIES.map((c) => (
          <Link key={c.id} href={`/shops/${shop.slug}?section=${c.id}`} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-orange-200 bg-white px-3 text-xs font-semibold text-gray-800 hover:border-orange-500">
            <span aria-hidden>{c.icon}</span>
            {pick(lang, c.en, c.hi)}
          </Link>
        ))}
      </HScroll>
      {products.length > 0 && (
        <HScroll className="mt-3 flex snap-x gap-2.5 pb-1">
          {products.map((p) => (
            <div key={p.id} className="flex w-40 shrink-0 snap-start md:w-48 [&>div]:w-full">
              <ProductCard product={p} shop={shop} lang={lang} t={t} orderable={orderable} categoryIcon={p.category.icon} />
            </div>
          ))}
        </HScroll>
      )}
    </section>
  );
}
