import { displayPhone } from "@/lib/phone";

export function phoneHref(phone: string) {
  const digits = phone.replace(/[^\d+]/g, "");
  if (/^\d{12}$/.test(digits) && digits.startsWith("91")) return `tel:+${digits}`;
  if (/^\d{10}$/.test(digits)) return `tel:+91${digits}`;
  return `tel:${digits}`;
}

export function CallLink({ phone, label }: { phone: string; label?: string }) {
  return (
    <a
      href={phoneHref(phone)}
      className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-green-200 bg-green-50 px-3 py-1.5 text-sm font-semibold text-brand-green hover:bg-green-100"
    >
      <span aria-hidden>📞</span>
      {label ? `${label}: ` : ""}
      {displayPhone(phone)}
    </a>
  );
}

export type VendorShopContact = {
  name: string;
  nameHi?: string | null;
  addressLine: string;
  landmark?: string | null;
  contactPhone: string | null;
  vendor: { ownerName: string; user: { phone: string; name: string | null } } | null;
};

export function VendorContact({ shop, lang = "en" }: { shop: VendorShopContact; lang?: string }) {
  const hi = lang === "hi";
  const ownerPhone = shop.vendor?.user.phone;
  return (
    <div className="space-y-1 text-sm">
      <div className="font-bold">{hi && shop.nameHi ? shop.nameHi : shop.name}</div>
      {shop.vendor && <div className="text-gray-700">{shop.vendor.ownerName}</div>}
      <div className="text-gray-600">{[shop.addressLine, shop.landmark].filter(Boolean).join(", ")}</div>
      <div className="flex flex-wrap gap-2 pt-1">
        {shop.contactPhone && <CallLink phone={shop.contactPhone} label={hi ? "दुकान" : "Shop"} />}
        {ownerPhone && ownerPhone !== shop.contactPhone && <CallLink phone={ownerPhone} label={hi ? "वेंडर" : "Vendor"} />}
        {!shop.contactPhone && !ownerPhone && (
          <span className="font-medium text-red-600">{hi ? "संपर्क नंबर उपलब्ध नहीं है" : "No contact number available"}</span>
        )}
      </div>
    </div>
  );
}
