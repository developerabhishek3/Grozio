import { requireUser } from "@/lib/auth/session";
import { getT } from "@/lib/i18n/server";
import { AddressForm } from "@/components/store/address-form";
import { Card, PageHeader } from "@/components/ui";
import { getStoreLocation } from "@/server/store";

export default async function NewAddressPage({ searchParams }: { searchParams: Promise<{ returnTo?: string }> }) {
  const sp = await searchParams;
  const user = await requireUser("/account/addresses/new");
  const { t } = await getT();
  const returnTo = sp.returnTo && sp.returnTo.startsWith("/") && !sp.returnTo.startsWith("//") ? sp.returnTo : "/account/addresses";
  const loc = await getStoreLocation();
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={t("addr.new")} />
      <Card className="p-4">
        <AddressForm defaultName={user.name ?? ""} defaultPhone={user.phone} returnTo={returnTo} current={loc} />
      </Card>
    </div>
  );
}
