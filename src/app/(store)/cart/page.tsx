import { getCurrentUser } from "@/lib/auth/session";
import { getT } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui";
import { CartClient } from "./cart-client";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("cart.title") };
}

export default async function CartPage() {
  const [{ t }, user] = await Promise.all([getT(), getCurrentUser()]);
  return (
    <div>
      <PageHeader title={t("cart.title")} />
      <CartClient loggedIn={Boolean(user)} />
    </div>
  );
}
