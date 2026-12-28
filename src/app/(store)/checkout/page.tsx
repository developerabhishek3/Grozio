import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { getT } from "@/lib/i18n/server";
import { pick } from "@/lib/i18n";
import { onlinePaymentsConfigured } from "@/lib/env";
import { getSettings } from "@/server/settings";
import { isMock } from "@/server/payments/gateway";
import { PageHeader } from "@/components/ui";
import { CheckoutClient } from "./checkout-client";
import { ordersAreOpen } from "@/lib/order-window";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("checkout.title") };
}

export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ shop?: string; address?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser(`/checkout?shop=${sp.shop ?? ""}`);
  if (!sp.shop) redirect("/cart");
  const [{ t, lang }, settings, addresses, me] = await Promise.all([
    getT(),
    getSettings(),
    db.address.findMany({ where: { userId: user.id, deletedAt: null }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] }),
    db.user.findUniqueOrThrow({ where: { id: user.id }, select: { promoCreditPaise: true } }),
  ]);
  return (
    <div>
      <PageHeader title={t("checkout.title")} />
      <CheckoutClient
        shopId={sp.shop}
        preselect={sp.address}
        addresses={addresses.map((a) => ({
          id: a.id,
          label: `${t(`addr.${a.label}`)} · ${a.contactName}`,
          text: [a.house, a.locality, a.road, a.landmark && `${lang === "hi" ? "पास" : "Near"} ${a.landmark}`, a.city, a.pinCode].filter(Boolean).join(", "),
          isDefault: a.isDefault,
        }))}
        onlineAvailable={onlinePaymentsConfigured()}
        isMock={isMock()}
        brand={pick(lang, settings.brand.name, settings.brand.nameHi)}
        promoCreditPaise={me.promoCreditPaise}
        ordersOpen={ordersAreOpen()}
      />
    </div>
  );
}
