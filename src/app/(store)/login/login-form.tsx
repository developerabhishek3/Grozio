"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/components/providers";
import { Button, Field, Input } from "@/components/ui";
import { createFirebasePhoneClient, firebaseErrorCode, type FirebaseWebConfig } from "@/lib/firebase-phone";
import { parseLoginName } from "@/lib/login-name";

export function LoginForm({
  next,
  refCode,
  firebase = false,
  firebaseConfig,
  localOtp = false,
}: {
  next?: string;
  refCode?: string;
  firebase?: boolean;
  firebaseConfig?: FirebaseWebConfig;
  localOtp?: boolean;
}) {
  const { t, lang } = useI18n();
  const router = useRouter();
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [otpProvider, setOtpProvider] = useState<"local" | "firebase" | "sms">(firebase ? "firebase" : "local");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const firebaseClient = useRef<ReturnType<typeof createFirebasePhoneClient> | null>(null);
  const recaptchaContainer = useRef<HTMLDivElement>(null);
  const sending = useRef(false);

  useEffect(() => {
    if (!firebase || !firebaseConfig) return;
    const client = firebaseClient.current ?? createFirebasePhoneClient();
    firebaseClient.current = client;
    const start = () => {
      if (recaptchaContainer.current) void client.prepare(firebaseConfig, recaptchaContainer.current, lang).catch(() => {});
    };
    const id = window.setTimeout(start, 0);
    return () => {
      window.clearTimeout(id);
      client.reset();
      firebaseClient.current = null;
    };
  }, [firebase, firebaseConfig, lang]);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  useEffect(() => {
    if (step !== "otp") return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [step]);

  const remaining = expiresAt === null ? 0 : Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const loginName = parseLoginName(name);

  function showFirebaseError(error: unknown, fallback: string) {
    const code = firebaseErrorCode(error);
    const hi = lang === "hi";
    switch (code) {
      case "auth/invalid-verification-code":
      case "auth/missing-verification-code":
        setErr(t("auth.invalidOtp"));
        break;
      case "auth/code-expired":
      case "auth/session-expired":
        setErr(t("auth.expiredOtp"));
        break;
      case "auth/invalid-phone-number":
        setErr(t("auth.invalidPhone"));
        break;
      case "auth/too-many-requests":
        setErr(t("auth.rateLimited"));
        break;
      case "auth/quota-exceeded":
        setErr(t("auth.smsFailed"));
        break;
      case "auth/user-disabled":
        setErr(t("auth.blocked"));
        break;
      case "auth/captcha-check-failed":
        setErr(hi ? "सुरक्षा जाँच पूरी नहीं हुई। कृपया फिर कोशिश करें।" : "Security check failed. Please try again.");
        break;
      case "auth/billing-not-enabled":
        if (process.env.NODE_ENV === "development") {
          console.warn("[firebase] Billing is not enabled.");
          setErr("Firebase billing is not enabled. Upgrade the Firebase project to the Blaze plan, then try again.");
        } else {
          setErr(t("auth.smsNotConfigured"));
        }
        break;
      case "auth/unauthorized-domain":
      case "auth/invalid-app-credential":
      case "auth/operation-not-allowed":
      case "auth/invalid-api-key":
      case "auth/api-key-not-valid.-please-pass-a-valid-api-key.":
        console.error("[firebase] Login configuration error:", code);
        setErr(t("auth.smsNotConfigured"));
        break;
      default:
        if (code) console.error("[firebase] Login error:", code);
        setErr(fallback);
    }
  }

  async function send() {
    if (busy || sending.current) return;
    sending.current = true;
    setErr(null);
    setBusy(true);
    let firebaseStarted = false;
    try {
      if (firebase && firebaseConfig && recaptchaContainer.current) {
        if (!firebaseClient.current) firebaseClient.current = createFirebasePhoneClient();
        void firebaseClient.current.prepare(firebaseConfig, recaptchaContainer.current, lang).catch(() => {});
      }
      const res = await fetch("/api/auth/otp/send", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ phone }) });
      const j = await res.json();
      if (!res.ok) {
        setErr(j.error ?? t("common.error"));
        if (j.retryAfterSec && j.retryAfterSec < 120) setCooldown(j.retryAfterSec);
        return;
      }
      setOtpProvider(j.provider === "firebase" ? "firebase" : j.provider === "local" ? "local" : "sms");
      if (j.provider === "firebase") {
        firebaseStarted = true;
        if (!firebaseClient.current) firebaseClient.current = createFirebasePhoneClient();
        if (!recaptchaContainer.current) throw new Error("Login form is unavailable");
        await firebaseClient.current.prepare(j.firebase, recaptchaContainer.current, lang);
        await firebaseClient.current.send(j.firebase, j.phone, j.challengeId, recaptchaContainer.current, lang);
      }
      const current = Date.now();
      setNow(current);
      setExpiresAt(current + (j.expiresInSec ?? 300) * 1000);
      setCode("");
      setStep("otp");
      setCooldown(30);
    } catch (error) {
      if (firebaseStarted) {
        firebaseClient.current?.reset();
        setStep("phone");
        setCode("");
        setExpiresAt(null);
        setCooldown(30);
        showFirebaseError(error, t("auth.smsFailed"));
      } else {
        setErr(t("common.error"));
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  async function verify() {
    if (busy || sending.current) return;
    if (!loginName) {
      setErr(t("auth.nameRequired"));
      return;
    }
    sending.current = true;
    setErr(null);
    setBusy(true);
    let confirming = false;
    try {
      let proof: { code: string } | { idToken: string; challengeId: string } = { code };
      if (otpProvider === "firebase") {
        confirming = true;
        if (!firebaseClient.current) throw Object.assign(new Error("expired"), { code: "auth/code-expired" });
        proof = await firebaseClient.current.confirm(code);
        confirming = false;
      }
      const res = await fetch("/api/auth/otp/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ phone, ...proof, name: loginName, next, ref: refCode }) });
      const j = await res.json();
      if (!res.ok) {
        setErr(j.error ?? t("common.error"));
        return;
      }
      firebaseClient.current?.reset();
      router.push(j.redirect);
      router.refresh();
    } catch (error) {
      if (confirming) showFirebaseError(error, t("common.error"));
      else setErr(t("common.error"));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-sm rounded-2xl bg-white p-6 shadow-sm">
      <div className="mb-4 flex items-center gap-2.5">
        {/* eslint-disable-next-line @next/next/no-img-element -- local app icon */}
        <img src="/icons/icon-192.png" alt="" width={40} height={40} className="h-10 w-10 rounded-xl" />
        <span className="text-xl font-black tracking-tight">
          <span className="text-brand-yellow-dark">{lang === "hi" ? "द्वार" : "Dwaar"}</span>
          <span className="text-brand-green">{lang === "hi" ? " तक" : "Tak"}</span>
        </span>
      </div>
      <h1 className="text-xl font-black">
        {step === "otp"
          ? lang === "hi" ? "अपना द्वार तक लॉगिन OTP डालें" : "Enter your DwaarTak login OTP"
          : lang === "hi" ? "द्वार तक पर लॉग इन या साइन अप करें" : "Log in or sign up to DwaarTak"}
      </h1>
      {step === "phone" ? (
        <form
          className="mt-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <p className="text-sm text-gray-600">
            {lang === "hi" ? "द्वार तक लॉगिन OTP पाने के लिए अपना मोबाइल नंबर डालें।" : "Enter your mobile number to get your DwaarTak login OTP."}
          </p>
          <Field label={t("common.phone")}>
            <div className="flex">
              <span className="inline-flex items-center rounded-l-lg border border-r-0 border-gray-300 bg-gray-50 px-3 text-sm">+91</span>
              <Input className="rounded-l-none" inputMode="numeric" autoComplete="tel-national" maxLength={10} pattern="[6-9][0-9]{9}" required value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))} autoFocus />
            </div>
          </Field>
          <Button type="submit" className="w-full" size="lg" disabled={busy || phone.length !== 10 || cooldown > 0}>
            {cooldown > 0 ? t("auth.resendIn", { s: cooldown }) : t("auth.sendOtp")}
          </Button>
          <p className="text-xs text-gray-500">
            {t("auth.consent")}{" "}
            <Link href="/terms" className="underline">
              {t("page.terms")}
            </Link>{" "}
            ·{" "}
            <Link href="/privacy" className="underline">
              {t("page.privacy")}
            </Link>
          </p>
        </form>
      ) : (
        <form
          className="mt-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            verify();
          }}
        >
          <p className="text-sm text-gray-600">{t("auth.enterOtp", { phone: `+91\u00a0${phone}` })}</p>
          {(localOtp || otpProvider === "local") && (
            <p className="rounded-xl border border-brand-green/30 bg-green-50 p-3 text-sm font-semibold text-brand-green">
              {t("auth.devOtp", { code: "123456" })}
            </p>
          )}
          <div className="rounded-xl border border-brand-yellow/50 bg-brand-yellow/15 p-3 text-sm leading-5 text-brand-ink">
            {otpProvider === "firebase" && typeof window !== "undefined" && ["dwaartak.in", "www.dwaartak.in"].includes(window.location.hostname) ? (
              <p>
                {lang === "hi"
                  ? `${window.location.hostname} का नाम वाले SMS में अपना द्वार तक लॉगिन OTP देखें।`
                  : `Look for the SMS mentioning ${window.location.hostname} to find your DwaarTak login OTP.`}
              </p>
            ) : (
              <p>{lang === "hi" ? "यह OTP आपके द्वार तक खाते में लॉग इन करने के लिए है।" : "Use this OTP to log in to your DwaarTak account."}</p>
            )}
            <p className="mt-1 font-semibold">{lang === "hi" ? "यह OTP किसी के साथ साझा न करें।" : "Do not share this OTP with anyone."}</p>
          </div>
          <p className={remaining > 0 ? "text-xs text-gray-500" : "text-sm font-medium text-red-600"}>
            {remaining > 0
              ? `${lang === "hi" ? "OTP की वैधता" : "OTP expires in"} ${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`
              : t("auth.expiredOtp")}
          </p>
          <Field label={lang === "hi" ? "द्वार तक OTP" : "DwaarTak OTP"}>
            <Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="\d{6}" required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} autoFocus className="text-center text-2xl tracking-[0.5em]" />
          </Field>
          <Field label={t("auth.yourName")} required>
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" required minLength={2} />
          </Field>
          <Button type="submit" className="w-full" size="lg" disabled={busy || code.length !== 6 || remaining === 0 || !loginName}>
            {t("auth.verify")}
          </Button>
          <div className="flex justify-between text-sm">
            <button type="button" className="font-semibold text-brand-green" disabled={busy} onClick={() => { firebaseClient.current?.reset(); setStep("phone"); setCode(""); setErr(null); setExpiresAt(null); setOtpProvider(firebase ? "firebase" : "local"); }}>
              {t("auth.changeNumber")}
            </button>
            <button type="button" className="font-semibold text-brand-green disabled:text-gray-400" disabled={cooldown > 0 || busy} onClick={send}>
              {cooldown > 0 ? t("auth.resendIn", { s: cooldown }) : t("auth.resend")}
            </button>
          </div>
        </form>
      )}
      <div ref={recaptchaContainer} />
      {err && (
        <p className="mt-3 text-sm font-medium text-red-600" role="alert">
          {err}
        </p>
      )}
    </div>
  );
}
