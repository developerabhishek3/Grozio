import { afterEach, describe, expect, it, vi } from "vitest";
import { fixedOtpAllowed, isLocalDevOtp, localDevOtpEnabled, LOCAL_DEV_OTP, prodTestAccount } from "@/lib/local-otp";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("local development OTP", () => {
  it("allows 123456 only when NODE_ENV is not production", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(localDevOtpEnabled()).toBe(true);
    expect(isLocalDevOtp(LOCAL_DEV_OTP)).toBe(true);
    expect(isLocalDevOtp("000000")).toBe(false);
    expect(fixedOtpAllowed("919876543210")).toBe(true);
  });

  it("never accepts the local OTP for a normal phone in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(localDevOtpEnabled()).toBe(false);
    expect(isLocalDevOtp(LOCAL_DEV_OTP)).toBe(false);
    expect(isLocalDevOtp(LOCAL_DEV_OTP, "919876543210")).toBe(false);
    expect(fixedOtpAllowed("919876543210")).toBe(false);
  });

  it("accepts 123456 on production only for the four test phones", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(prodTestAccount("9000000000")?.role).toBe("ADMIN");
    expect(prodTestAccount("9000000001")?.role).toBe("SUBADMIN");
    expect(prodTestAccount("9000000002")?.role).toBe("DELIVERY");
    expect(prodTestAccount("9000000003")?.role).toBe("CUSTOMER");
    expect(isLocalDevOtp(LOCAL_DEV_OTP, "9000000000")).toBe(true);
    expect(isLocalDevOtp(LOCAL_DEV_OTP, "919000000003")).toBe(true);
    expect(fixedOtpAllowed("9000000002")).toBe(true);
    expect(isLocalDevOtp("000000", "9000000000")).toBe(false);
  });
});
