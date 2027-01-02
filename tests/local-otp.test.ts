import { afterEach, describe, expect, it, vi } from "vitest";
import { isLocalDevOtp, localDevOtpEnabled, LOCAL_DEV_OTP } from "@/lib/local-otp";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("local development OTP", () => {
  it("allows 123456 only when NODE_ENV is not production", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(localDevOtpEnabled()).toBe(true);
    expect(isLocalDevOtp(LOCAL_DEV_OTP)).toBe(true);
    expect(isLocalDevOtp("000000")).toBe(false);
  });

  it("never accepts the local OTP in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(localDevOtpEnabled()).toBe(false);
    expect(isLocalDevOtp(LOCAL_DEV_OTP)).toBe(false);
  });
});
