import { env } from "@/lib/env";
import { localDevOtpEnabled } from "@/lib/local-otp";
import { firebaseClientConfig } from "@/server/firebase-auth";
import { handle } from "@/server/http";
import { smsOtpConfigured } from "@/server/messaging";

export const dynamic = "force-dynamic";

/** Public Firebase web config so login can prepare reCAPTCHA before the user asks for an OTP. */
export async function GET() {
  return handle(async () => {
    if (localDevOtpEnabled()) {
      return { ok: true as const, provider: "local", configured: true };
    }
    const firebase = firebaseClientConfig();
    return {
      ok: true as const,
      provider: env.smsProvider,
      configured: smsOtpConfigured(),
      ...(firebase ? { firebase } : {}),
    };
  });
}
