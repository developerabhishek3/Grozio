import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { getT } from "@/lib/i18n/server";
import { displayPhone } from "@/lib/phone";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { deleteAddress } from "@/app/actions/customer";
import { CurrentLocationCard } from "@/components/store/current-location-card";

export default async function AddressesPage() {
  const user = await requireUser("/account/addresses");
  const { t } = await getT();
  const addresses = await db.address.findMany({ where: { userId: user.id, deletedAt: null }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }] });
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("account.addresses")} actions={<LinkButton href="/account/addresses/new">+ {t("addr.new")}</LinkButton>} />
      <div className="mb-4">
        <CurrentLocationCard />
      </div>
      {addresses.length === 0 ? (
        <EmptyState icon="📍" title={t("common.none")} />
      ) : (
        <div className="space-y-3">
          {addresses.map((a) => (
            <Card key={a.id} className="p-4 text-sm">
              <div className="flex items-center gap-2 font-bold">
                {t(`addr.${a.label}`)} {a.isDefault && <Badge tone="green">✓</Badge>}
              </div>
              <div className="mt-1">{[a.house, a.locality, a.road, a.landmark, a.ward && `Ward ${a.ward}`, a.city, a.pinCode].filter(Boolean).join(", ")}</div>
              <div className="text-gray-600">
                {a.contactName} · {displayPhone(a.contactPhone)}
              </div>
              {a.instructions && <div className="text-gray-600">📝 {a.instructions}</div>}
              <div className="mt-2 flex gap-3">
                <Link href={`/account/addresses/${a.id}`} className="font-semibold text-brand-green">
                  {t("common.edit")}
                </Link>
                <ActionForm action={deleteAddress} confirm={`${t("common.delete")}?`}>
                  <input type="hidden" name="id" value={a.id} />
                  <button className="font-semibold text-red-600">{t("common.delete")}</button>
                </ActionForm>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
