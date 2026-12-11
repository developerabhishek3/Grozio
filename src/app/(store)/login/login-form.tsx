"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/components/providers";
import { Button, Field, Input } from "@/components/ui";

export function LoginForm({ next, refCode }: { next?: string; refCode?: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  async function send() {
    setErr(null);
    setBusy(true);
    const res = await fetch("/api/auth/otp/send", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ phone }) });
    const j = await res.json();
    setBusy(false);
    if (!res.ok) {
      setErr(j.error ?? t("common.error"));
      if (j.retryAfterSec && j.retryAfterSec < 120) setCooldown(j.retryAfterSec);
      return;
    }
    setDevCode(j.devCode ?? null);
    setStep("otp");
    setCooldown(30);
  }

  async function verify() {
    setErr(null);
    setBusy(true);
    const res = await fetch("/api/auth/otp/verify", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ phone, code, name: name || undefined, next, ref: refCode }) });
    const j = await res.json();
    setBusy(false);
    if (!res.ok) return setErr(j.error ?? t("common.error"));
    router.push(j.redirect);
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-sm rounded-2xl bg-white p-6 shadow-sm">
      <h1 className="text-xl font-black">{t("auth.title")}</h1>
      {step === "phone" ? (
        <form
          className="mt-4 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <p className="text-sm text-gray-600">{t("auth.subtitle")}</p>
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
          <p className="text-sm text-gray-600">{t("auth.enterOtp", { phone: `+91 ${phone}` })}</p>
          {devCode && <p className="rounded-lg bg-yellow-50 px-3 py-2 font-mono text-sm">{t("auth.devOtp", { code: devCode })}</p>}
          <Field label="OTP">
            <Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="\d{6}" required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} autoFocus className="text-center text-2xl tracking-[0.5em]" />
          </Field>
          <Field label={t("auth.yourName")} hint={t("common.optional")}>
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" />
          </Field>
          <Button type="submit" className="w-full" size="lg" disabled={busy || code.length !== 6}>
            {t("auth.verify")}
          </Button>
          <div className="flex justify-between text-sm">
            <button type="button" className="font-semibold text-brand-green" onClick={() => setStep("phone")}>
              {t("auth.changeNumber")}
            </button>
            <button type="button" className="font-semibold text-brand-green disabled:text-gray-400" disabled={cooldown > 0 || busy} onClick={send}>
              {cooldown > 0 ? t("auth.resendIn", { s: cooldown }) : t("auth.resend")}
            </button>
          </div>
        </form>
      )}
      {err && (
        <p className="mt-3 text-sm font-medium text-red-600" role="alert">
          {err}
        </p>
      )}
    </div>
  );
}
