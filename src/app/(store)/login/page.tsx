import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { getT } from "@/lib/i18n/server";
import { env } from "@/lib/env";
import { localDevOtpEnabled } from "@/lib/local-otp";
import { firebaseClientConfig } from "@/server/firebase-auth";
import { LoginForm } from "./login-form";

export async function generateMetadata() {
  const { t } = await getT();
  return { title: t("common.login") };
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; ref?: string }> }) {
  const sp = await searchParams;
  const user = await getCurrentUser();
  if (user) redirect(sp.next && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "/");
  return (
    <div className="py-6">
      <LoginForm
        next={sp.next}
        refCode={sp.ref}
        firebase={!localDevOtpEnabled() && env.smsProvider === "firebase"}
        firebaseConfig={!localDevOtpEnabled() ? (firebaseClientConfig() ?? undefined) : undefined}
        localOtp={localDevOtpEnabled()}
      />
    </div>
  );
}
