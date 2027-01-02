import { normalizeIndianMobile } from "@/lib/phone";

/** Fixed OTP used for local development, and on production only for the allowlisted test phones. */
export const LOCAL_DEV_OTP = "123456";

/** Production test logins. Real customer numbers still use SMS OTP. */
export const PROD_TEST_ACCOUNTS = {
  "919000000000": { role: "ADMIN", name: "Test Admin" },
  "919000000001": { role: "SUBADMIN", name: "Test Subadmin" },
  "919000000002": { role: "DELIVERY", name: "Test Rider" },
  "919000000003": { role: "CUSTOMER", name: "Test Customer" },
} as const;

export function localDevOtpEnabled() {
  return process.env.NODE_ENV !== "production";
}

export function prodTestAccount(phone: string | null | undefined) {
  const normalized = phone ? normalizeIndianMobile(phone) : null;
  if (!normalized) return null;
  return PROD_TEST_ACCOUNTS[normalized as keyof typeof PROD_TEST_ACCOUNTS] ?? null;
}

/** Local servers accept 123456 for any phone. Production accepts it only for the test phones. */
export function fixedOtpAllowed(phone: string) {
  return localDevOtpEnabled() || !!prodTestAccount(phone);
}

export function isLocalDevOtp(code: string | undefined, phone?: string) {
  if (code !== LOCAL_DEV_OTP) return false;
  if (localDevOtpEnabled()) return true;
  return !!phone && !!prodTestAccount(phone);
}
