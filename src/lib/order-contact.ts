/** Official DwaarTak support contacts used on customer order pages. */
export const OFFICIAL_SUPPORT = {
  phone: "919183633101",
  whatsapp: "919183633101",
  email: "dwaartak@gmail.com",
} as const;

const RIDER_CONTACT_STATUSES = new Set([
  "RIDER_ASSIGNED",
  "PICKED_UP",
  "OUT_FOR_DELIVERY",
  "DELIVERY_FAILED",
  "CANCELLATION_REQUESTED",
]);

export function showCustomerSupport(status: string): boolean {
  return status !== "DELIVERED";
}

export function showRiderContact(status: string, riderAssigned: boolean): boolean {
  return riderAssigned && RIDER_CONTACT_STATUSES.has(status);
}

export function supportContacts(brand?: {
  supportPhone?: string | null;
  whatsappNumber?: string | null;
  supportEmail?: string | null;
}) {
  return {
    phone: brand?.supportPhone || OFFICIAL_SUPPORT.phone,
    whatsapp: brand?.whatsappNumber || brand?.supportPhone || OFFICIAL_SUPPORT.whatsapp,
    email: brand?.supportEmail || OFFICIAL_SUPPORT.email,
  };
}
