import { displayPhone } from "@/lib/phone";
import type { TFn } from "@/lib/i18n";
import { Card } from "@/components/ui";

export function OrderSupportCard({
  orderNo,
  phone,
  whatsapp,
  email,
  t,
}: {
  orderNo: string;
  phone: string;
  whatsapp: string;
  email: string;
  t: TFn;
}) {
  const waText = encodeURIComponent(`Order #${orderNo}`);
  return (
    <Card className="p-4 text-sm">
      <p className="font-semibold text-brand-ink">{t("orders.supportHelp")}</p>
      <dl className="mt-3 space-y-2">
        <div>
          <dt className="text-xs font-bold uppercase text-gray-500">{t("orders.supportPhone")}</dt>
          <dd className="mt-1 flex flex-wrap items-center gap-2">
            <a href={`tel:+${phone}`} className="font-semibold text-brand-green underline-offset-2 hover:underline">
              {displayPhone(phone)}
            </a>
            <a
              href={`tel:+${phone}`}
              className="inline-flex min-h-11 items-center rounded-lg border border-gray-300 bg-white px-3 text-sm font-semibold"
            >
              {t("support.callUs")}
            </a>
            <a
              href={`https://wa.me/${whatsapp}?text=${waText}`}
              className="inline-flex min-h-11 items-center rounded-lg border border-gray-300 bg-white px-3 text-sm font-semibold"
            >
              {t("support.whatsappUs")}
            </a>
          </dd>
        </div>
        <div>
          <dt className="text-xs font-bold uppercase text-gray-500">{t("orders.supportEmail")}</dt>
          <dd className="mt-1">
            <a href={`mailto:${email}?subject=${encodeURIComponent(`Order #${orderNo}`)}`} className="font-semibold text-brand-green underline-offset-2 hover:underline">
              {email}
            </a>
          </dd>
        </div>
      </dl>
    </Card>
  );
}

export function OrderRiderCard({
  name,
  phone,
  t,
}: {
  name: string;
  phone: string;
  t: TFn;
}) {
  return (
    <Card className="p-4 text-sm">
      <div className="text-xs font-bold uppercase text-gray-500">{t("orders.riderDetails")}</div>
      <div className="mt-1 font-bold">🛵 {name}</div>
      <a href={`tel:+${phone}`} className="mt-1 inline-block font-semibold text-brand-green underline-offset-2 hover:underline">
        {displayPhone(phone)}
      </a>
      <div className="mt-3">
        <a
          href={`tel:+${phone}`}
          className="inline-flex min-h-11 items-center rounded-lg bg-brand-green px-4 text-sm font-semibold text-white"
        >
          {t("orders.callRider")}
        </a>
      </div>
    </Card>
  );
}
