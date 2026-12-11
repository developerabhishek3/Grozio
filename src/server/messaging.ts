import "server-only";
import { env } from "@/lib/env";

/**
 * SMS via MSG91 Flow API (DLT-registered templates are mandatory in India).
 * In development with SMS_PROVIDER=console, messages are logged instead of sent.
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
  try {
    const res = await fetch("https://control.msg91.com/api/v5/flow", {
      method: "POST",
      headers: { authkey: env.msg91AuthKey, "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ template_id: templateId, short_url: "0", recipients: [{ mobiles: phone, ...vars }] }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.error("[sms] MSG91 error", res.status, await res.text());
      return false;
    }
    return true;
  } catch (e) {
    console.error("[sms] MSG91 request failed", e);
    return false;
  }
}

export async function sendOtpSms(phone: string, otp: string) {
  return sendSms(phone, env.msg91OtpTemplateId || "otp", { otp });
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
