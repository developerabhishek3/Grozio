import "server-only";
import { env } from "@/lib/env";

/** True when MSG91 auth + OTP template are set and SMS_PROVIDER=msg91. */
export function smsOtpConfigured() {
  return env.smsProvider === "msg91" && Boolean(env.msg91AuthKey && env.msg91OtpTemplateId);
}

/**
 * Login OTP via MSG91 SendOTP API (DLT template with ##OTP##).
 * Docs: https://docs.msg91.com/otp/sendotp
 *
 * SMS_PROVIDER=console → log only (and may expose OTP on login screen in testMode).
 */
export async function sendOtpSms(phone: string, otp: string): Promise<boolean> {
  if (env.smsProvider === "console" || !env.msg91AuthKey) {
    if (!env.testMode && env.smsProvider === "msg91") {
      console.error("[sms] MSG91 not configured; OTP not sent", { phone });
      return false;
    }
    console.info(`[sms:console] OTP to=${phone} code=${otp}`);
    return true;
  }

  if (!env.msg91OtpTemplateId) {
    console.error("[sms] MSG91_OTP_TEMPLATE_ID is missing");
    return false;
  }

  try {
    const url = new URL("https://control.msg91.com/api/v5/otp");
    url.searchParams.set("template_id", env.msg91OtpTemplateId);
    url.searchParams.set("mobile", phone); // 91XXXXXXXXXX
    url.searchParams.set("otp", otp);
    url.searchParams.set("otp_length", "6");
    url.searchParams.set("otp_expiry", "5");
    url.searchParams.set("realTimeResponse", "1");
    if (env.msg91OtpUnicode) url.searchParams.set("unicode", "1");

    const res = await fetch(url.toString(), {
      method: "POST",
      headers: {
        authkey: env.msg91AuthKey,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({}),
      signal: AbortSignal.timeout(12_000),
    });
    const body = await res.text();
    let parsed: { type?: string; message?: string } = {};
    try {
      parsed = JSON.parse(body) as { type?: string; message?: string };
    } catch {
      /* non-JSON */
    }
    if (!res.ok || (parsed.type && parsed.type !== "success")) {
      console.error("[sms] MSG91 OTP error", res.status, body);
      return false;
    }
    return true;
  } catch (e) {
    console.error("[sms] MSG91 OTP request failed", e);
    return false;
  }
}

/**
 * Alert / transactional SMS via MSG91 Flow API (DLT template).
 * Template should expose one body variable (we send as `var`).
 */
export async function sendSms(phone: string, templateId: string, vars: Record<string, string>): Promise<boolean> {
  if (env.smsProvider === "console" || !env.msg91AuthKey) {
    if (!env.testMode) {
      console.error("[sms] MSG91 not configured; message not sent", { phone, templateId });
      return false;
    }
    console.info(`[sms:console] to=${phone} template=${templateId}`, vars);
    return true;
  }
  if (!templateId) {
    console.error("[sms] template id missing");
    return false;
  }
  try {
    // MSG91 Flow accepts custom keys matching template variables; also send common aliases.
    const recipient: Record<string, string> = { mobiles: phone, ...vars };
    if (vars.otp && !recipient.VAR1) recipient.VAR1 = vars.otp;
    if (vars.var && !recipient.VAR1) recipient.VAR1 = vars.var;
    if (vars.var1 && !recipient.VAR1) recipient.VAR1 = vars.var1;

    const res = await fetch("https://control.msg91.com/api/v5/flow", {
      method: "POST",
      headers: { authkey: env.msg91AuthKey, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ template_id: templateId, short_url: "0", recipients: [recipient] }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.error("[sms] MSG91 Flow error", res.status, await res.text());
      return false;
    }
    return true;
  } catch (e) {
    console.error("[sms] MSG91 Flow request failed", e);
    return false;
  }
}

/**
 * WhatsApp Business Cloud API template message. Only sent to users who opted in.
 * Template names must be pre-approved in Meta Business Manager.
 */
export async function sendWhatsAppTemplate(phone: string, template: string, params: string[]): Promise<boolean> {
  if (!env.waPhoneNumberId || !env.waAccessToken) {
    if (env.testMode) console.info(`[whatsapp:console] to=${phone} template=${template}`, params);
    return false;
  }
  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${env.waPhoneNumberId}/messages`, {
      method: "POST",
      headers: { authorization: `Bearer ${env.waAccessToken}`, "content-type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: phone,
        type: "template",
        template: {
          name: template,
          language: { code: env.waTemplateLang },
          components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }],
        },
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) console.error("[whatsapp] error", res.status, await res.text());
    return res.ok;
  } catch (e) {
    console.error("[whatsapp] request failed", e);
    return false;
  }
}
