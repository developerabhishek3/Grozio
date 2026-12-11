import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { getT } from "@/lib/i18n/server";
import { AddressForm } from "@/components/store/address-form";
import { Card, PageHeader } from "@/components/ui";

export default async function EditAddressPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser(`/account/addresses/${id}`);
  const { t } = await getT();
  const address = await db.address.findFirst({ where: { id, userId: user.id, deletedAt: null } });
  if (!address) notFound();
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("addr.edit")} />
      <Card className="p-4">
        <AddressForm address={address} returnTo="/account/addresses" />
      </Card>
    </div>
  );
}
