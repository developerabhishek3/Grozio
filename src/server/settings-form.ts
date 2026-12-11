import type { DeliverySlab, PlatformSettings } from "./settings-defaults";

export type FieldType = "text" | "textarea" | "int" | "rupees" | "rupeesOrNull" | "bool" | "time" | "dateOrNull" | "phones" | "slabs" | "bps" | { select: string[] };
export type SettingField = { key: string; label: string; type: FieldType; hint?: string };

/** Editable settings, section by section. The same definition renders the form and parses the submission. */
export const SETTINGS_FORM: { [K in keyof PlatformSettings]: { title: string; fields: SettingField[] } } = {
  brand: {
    title: "Brand & support",
    fields: [
      { key: "name", label: "Brand name", type: "text" },
      { key: "nameHi", label: "Brand name (Hindi)", type: "text" },
      { key: "tagline", label: "Tagline", type: "text" },
      { key: "taglineHi", label: "Tagline (Hindi)", type: "text" },
      { key: "supportPhone", label: "Support phone (91XXXXXXXXXX)", type: "text" },
      { key: "whatsappNumber", label: "WhatsApp number (91XXXXXXXXXX)", type: "text" },
      { key: "supportEmail", label: "Support email", type: "text" },
      { key: "grievanceOfficer", label: "Grievance officer (name, contact)", type: "text" },
    ],
  },
  operations: {
    title: "Operations",
    fields: [
      { key: "openTime", label: "Service opens", type: "time" },
      { key: "closeTime", label: "Service closes", type: "time" },
      { key: "deliveryPromiseMin", label: "Delivery promise — min (minutes)", type: "int" },
      { key: "deliveryPromiseMax", label: "Delivery promise — max (minutes)", type: "int" },
      { key: "defaultAcceptanceTimeoutSec", label: "Default vendor acceptance timeout (seconds)", type: "int" },
      { key: "autoCancelAfterSec", label: "Auto-cancel after deadline passes (seconds)", type: "int" },
      { key: "autoAssignRiders", label: "Automatic rider assignment", type: "bool" },
      { key: "riderOfferTimeoutSec", label: "Rider offer timeout (seconds)", type: "int" },
      { key: "pendingPaymentExpiryMin", label: "Unpaid online order expiry (minutes)", type: "int" },
      { key: "foodEnabled", label: "Food/sweets/bakery ordering enabled (requires FSSAI verification per shop)", type: "bool" },
      { key: "pharmacyEnabled", label: "Pharmacy ordering enabled (requires legal review + drug licence verification)", type: "bool" },
    ],
  },
  delivery: {
    title: "Delivery pricing & rider pay",
    fields: [
      { key: "mode", label: "Delivery fee mode", type: { select: ["FLAT", "DISTANCE", "ZONE"] } },
      { key: "flatFeePaise", label: "Flat fee (₹)", type: "rupees" },
      { key: "slabs", label: "Distance slabs — one per line: km=₹ (e.g. 2=15)", type: "slabs" },
      { key: "maxDistanceKm", label: "Max delivery distance (km)", type: "int" },
      { key: "freeDeliveryAbovePaise", label: "Free delivery above (₹, blank = off)", type: "rupeesOrNull" },
      { key: "freeDeliveryCampaignUntil", label: "Free-delivery campaign until (blank = off)", type: "dateOrNull" },
      { key: "riderBasePayPaise", label: "Rider base pay per delivery (₹)", type: "rupees" },
      { key: "riderPerKmPaise", label: "Rider pay per km (₹)", type: "rupees" },
      { key: "avgSpeedKmph", label: "Average rider speed (km/h, for ETA)", type: "int" },
    ],
  },
  orders: {
    title: "Orders",
    fields: [
      { key: "minOrderPaise", label: "Platform minimum order (₹)", type: "rupees" },
      { key: "maxItemQty", label: "Max quantity per item", type: "int" },
      { key: "cancellationPolicy", label: "Cancellation policy", type: "textarea" },
      { key: "cancellationPolicyHi", label: "Cancellation policy (Hindi)", type: "textarea" },
    ],
  },
  tax: {
    title: "Tax & invoices",
    fields: [
      { key: "platformGstin", label: "Platform GSTIN", type: "text" },
      { key: "invoicePrefix", label: "Invoice prefix", type: "text" },
      { key: "deliveryFeeGstBps", label: "GST on delivery fee (%)", type: "bps" },
    ],
  },
  notifications: {
    title: "Notifications",
    fields: [
      { key: "smsVendorNewOrder", label: "SMS vendors on new orders", type: "bool" },
      { key: "whatsappCustomerUpdates", label: "WhatsApp order updates (opted-in customers)", type: "bool" },
      { key: "adminAlertPhones", label: "Admin alert phones (comma separated)", type: "phones" },
    ],
  },
  referral: {
    title: "Referral programme",
    fields: [
      { key: "enabled", label: "Referral credits enabled", type: "bool" },
      { key: "referrerCreditPaise", label: "Referrer credit (₹)", type: "rupees" },
      { key: "refereeCreditPaise", label: "New customer credit (₹)", type: "rupees" },
    ],
  },
  policies: {
    title: "Policies & pages",
    fields: [
      { key: "about", label: "About", type: "textarea" },
      { key: "aboutHi", label: "About (Hindi)", type: "textarea" },
      { key: "terms", label: "Terms", type: "textarea" },
      { key: "termsHi", label: "Terms (Hindi)", type: "textarea" },
      { key: "privacy", label: "Privacy policy", type: "textarea" },
      { key: "privacyHi", label: "Privacy policy (Hindi)", type: "textarea" },
      { key: "refund", label: "Refund policy", type: "textarea" },
      { key: "refundHi", label: "Refund policy (Hindi)", type: "textarea" },
    ],
  },
};

export function formatFieldValue(type: FieldType, v: unknown): string {
  if (type === "rupees" || type === "rupeesOrNull") return v == null ? "" : String((v as number) / 100);
  if (type === "bps") return String((v as number) / 100);
  if (type === "phones") return ((v as string[]) ?? []).join(", ");
  if (type === "dateOrNull") return v ? new Date(new Date(v as string).getTime() + 5.5 * 3600_000).toISOString().slice(0, 10) : "";
  if (type === "slabs") return ((v as DeliverySlab[]) ?? []).map((s) => `${s.uptoKm}=${s.feePaise / 100}`).join("\n");
  return v == null ? "" : String(v);
}

export function parseSection(fields: SettingField[], fd: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const raw = String(fd.get(f.key) ?? "").trim();
    const num = (s: string) => {
      const n = Number(s);
      if (!Number.isFinite(n) || n < 0) throw new Error(`${f.label}: invalid number`);
      return n;
    };
    const t = f.type;
    if (t === "bool") out[f.key] = fd.get(f.key) === "on";
    else if (t === "int") out[f.key] = Math.round(num(raw));
    else if (t === "rupees") out[f.key] = Math.round(num(raw) * 100);
    else if (t === "rupeesOrNull") out[f.key] = raw === "" ? null : Math.round(num(raw) * 100);
    else if (t === "bps") out[f.key] = Math.round(num(raw) * 100);
    else if (t === "dateOrNull") {
      if (raw !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw new Error(`${f.label}: invalid date`);
      out[f.key] = raw === "" ? null : new Date(`${raw}T23:59:59+05:30`).toISOString();
    }
    else if (t === "time") {
      if (!/^\d{2}:\d{2}$/.test(raw)) throw new Error(`${f.label}: use HH:MM`);
      out[f.key] = raw;
    } else if (t === "phones")
      out[f.key] = raw
        .split(/[,\s]+/)
        .map((p) => p.replace(/\D/g, ""))
        .filter((p) => /^91\d{10}$/.test(p));
    else if (t === "slabs") {
      const slabs = raw
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => {
          const [km, fee] = l.split("=").map((x) => num(x.trim()));
          return { uptoKm: km, feePaise: Math.round(fee * 100) };
        })
        .sort((a, b) => a.uptoKm - b.uptoKm);
      if (!slabs.length) throw new Error(`${f.label}: add at least one slab`);
      out[f.key] = slabs;
    } else if (typeof t === "object") {
      if (!t.select.includes(raw)) throw new Error(`${f.label}: invalid option`);
      out[f.key] = raw;
    } else out[f.key] = raw.slice(0, t === "textarea" ? 10000 : 300);
  }
  return out;
}
