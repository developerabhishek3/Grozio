import "server-only";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { env } from "@/lib/env";

const googleKeys = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"),
  { timeoutDuration: 10_000 },
);

/** Firebase web configuration is public; the server verifies every ID token. */
export function firebaseClientConfig() {
  if (env.smsProvider !== "firebase" || !env.firebaseApiKey || !env.firebaseProjectId) return null;
  return {
    apiKey: env.firebaseApiKey,
    projectId: env.firebaseProjectId,
    authDomain: env.firebaseAuthDomain || `${env.firebaseProjectId}.firebaseapp.com`,
    ...(env.firebaseAppId ? { appId: env.firebaseAppId } : {}),
  };
}

export type FirebasePhoneToken = { uid: string; phone: string; authTime: number };

export class FirebaseUnavailableError extends Error {}

export async function verifyFirebasePhoneToken(token: string): Promise<FirebasePhoneToken | null> {
  const config = firebaseClientConfig();
  if (!config) return null;

  let keyUnavailable = false;
  try {
    const { payload, protectedHeader } = await jwtVerify(
      token,
      async (header, jws) => {
        try {
          return await googleKeys(header, jws);
        } catch (e) {
          const code = (e as { code?: string }).code;
          if (code !== "ERR_JWKS_NO_MATCHING_KEY") keyUnavailable = true;
          throw e;
        }
      },
      {
        algorithms: ["RS256"],
        audience: config.projectId,
        issuer: `https://securetoken.google.com/${config.projectId}`,
        requiredClaims: ["exp", "iat", "sub", "auth_time"],
      },
    );
    const now = Math.floor(Date.now() / 1000);
    const firebase = payload.firebase as { sign_in_provider?: string } | undefined;
    if (
      !protectedHeader.kid ||
      typeof payload.sub !== "string" || !payload.sub ||
      typeof payload.iat !== "number" || payload.iat > now + 5 ||
      typeof payload.auth_time !== "number" || payload.auth_time > now + 5 ||
      typeof payload.phone_number !== "string" ||
      !/^\+91[6-9]\d{9}$/.test(payload.phone_number) ||
      firebase?.sign_in_provider !== "phone"
    ) return null;

    return { uid: payload.sub, phone: payload.phone_number.slice(1), authTime: payload.auth_time };
  } catch {
    if (keyUnavailable) {
      console.error("[firebase] Could not retrieve token verification keys");
      throw new FirebaseUnavailableError();
    }
    return null;
  }
}
