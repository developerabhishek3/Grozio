import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";
import { getT } from "@/lib/i18n/server";
import { formatPaise } from "@/lib/money";
import { displayPhone } from "@/lib/phone";
import { ActionForm } from "@/components/action-form";
import { LogoutButton } from "@/components/store/client-bits";
import { Card, Field, Input, PageHeader } from "@/components/ui";
import { updateProfile } from "@/app/actions/customer";
import { CurrentLocationCard } from "@/components/store/current-location-card";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("account.title") };
}

export default async function AccountPage() {
  const u = await requireUser("/account");
  const { t } = await getT();
  const user = await db.user.findUniqueOrThrow({ where: { id: u.id } });
  const unread = await db.notification.count({ where: { userId: u.id, readAt: null } });
  const links = [
    ...(user.role === "ADMIN" ? [{ href: "/admin", label: t("admin.panel"), icon: "📊" }] : []),
    ...(user.role === "SUBADMIN" ? [{ href: "/subadmin", label: "Subadmin", icon: "📞" }] : []),
    ...(user.role === "VENDOR" ? [{ href: "/vendor", label: t("vendor.portal"), icon: "🏪" }] : []),
    ...(user.role === "DELIVERY" ? [{ href: "/delivery", label: t("rider.portal"), icon: "🛵" }] : []),
    { href: "/orders", label: user.role === "DELIVERY" ? t("rider.ordersTitle") : t("orders.title"), icon: "📦" },
    { href: "/account/addresses", label: t("account.addresses"), icon: "📍" },
    { href: "/account/notifications", label: `${t("common.notifications")}${unread ? ` (${unread})` : ""}`, icon: "🔔" },
    { href: "/account/reviews", label: t("account.reviews"), icon: "⭐" },
    { href: "/account/support", label: t("account.support"), icon: "💬" },
    { href: "/offers", label: t("nav.offers"), icon: "🏷️" },
  ];
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title={t("account.title")} subtitle={displayPhone(user.phone)} actions={<LogoutButton />} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="rounded-xl border border-gray-200 bg-white p-4 text-sm font-semibold hover:border-brand-green">
            <span className="mr-1" aria-hidden>
              {l.icon}
            </span>{" "}
            {l.label}
          </Link>
        ))}
      </div>
      <CurrentLocationCard />
      <Card className="p-4">
        <h2 className="mb-3 font-bold">{t("account.profile")}</h2>
        <ActionForm action={updateProfile} submitLabel={t("common.save")} className="space-y-3">
          <Field label={t("common.name")} required>
            <Input name="name" required defaultValue={user.name ?? ""} maxLength={80} />
          </Field>
          <Field label={t("common.email")} hint={t("common.optional")}>
            <Input name="email" type="email" defaultValue={user.email ?? ""} />
          </Field>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="whatsappOptIn" defaultChecked={user.whatsappOptIn} /> {t("account.whatsappOptIn")}
          </label>
        </ActionForm>
      </Card>
      <Card className="grid gap-2 p-4 text-sm sm:grid-cols-2">
        <div>
          <div className="text-xs font-bold uppercase text-gray-500">{t("account.referralCode")}</div>
          <div className="font-mono text-lg font-black">{user.referralCode ?? "—"}</div>
        </div>
        <div>
          <div className="text-xs font-bold uppercase text-gray-500">{t("account.promoCredit")}</div>
          <div className="text-lg font-black text-brand-green">{formatPaise(user.promoCreditPaise)}</div>
        </div>
      </Card>
    </div>
  );
}
