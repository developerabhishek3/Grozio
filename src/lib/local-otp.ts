/** Fixed OTP used only on a local development server. Never enable this in production. */
export const LOCAL_DEV_OTP = "123456";

export function localDevOtpEnabled() {
  return process.env.NODE_ENV !== "production";
}

export function isLocalDevOtp(code: string | undefined) {
  return localDevOtpEnabled() && code === LOCAL_DEV_OTP;
}
