import "server-only";
import { ZodError } from "zod";
import { AuthError } from "@/lib/auth/session";
import { getLang } from "@/lib/i18n/server";
import type { ActionResult } from "@/components/action-form";
import { OrderError } from "./services/orders";
import { UploadError } from "./storage";

const MESSAGES: Record<string, [string, string]> = {
  not_found: ["Not found", "नहीं मिला"],
  forbidden: ["You are not allowed to do this", "आपको इसकी अनुमति नहीं है"],
  invalid_transition: ["This action isn't allowed at the order's current stage", "ऑर्डर की इस स्थिति में यह संभव नहीं है"],
  concurrent_update: ["The order was just updated by someone else — please refresh", "ऑर्डर अभी किसी और ने बदला है — कृपया रीफ़्रेश करें"],
  out_of_stock: ["Some items just went out of stock", "कुछ सामान अभी स्टॉक से बाहर हो गया"],
  cart_changed: ["Prices or stock changed — please review your cart", "कीमत या स्टॉक बदल गया — कृपया कार्ट देखें"],
  empty_cart: ["Your cart is empty", "आपका कार्ट खाली है"],
  below_min_order: ["Below the shop's minimum order", "दुकान के न्यूनतम ऑर्डर से कम"],
  not_serviceable: ["We don't deliver to this address from this shop", "इस दुकान से इस पते पर डिलीवरी नहीं होती"],
  invalid_address: ["Please choose a valid address", "कृपया सही पता चुनें"],
  shop_closed: ["The shop is closed right now", "दुकान अभी बंद है"],
  shop_paused: ["The shop isn't accepting orders right now", "दुकान अभी ऑर्डर नहीं ले रही"],
  shop_inactive: ["This shop is not active", "यह दुकान सक्रिय नहीं है"],
  shop_compliance: ["This shop is awaiting licence verification", "इस दुकान का लाइसेंस सत्यापन बाकी है"],
  coupon_invalid: ["Invalid coupon", "अमान्य कूपन"],
  coupon_expired: ["Coupon expired", "कूपन की अवधि खत्म"],
  coupon_min_order: ["Order total is below the coupon minimum", "कूपन के लिए ऑर्डर राशि कम है"],
  coupon_limit: ["Coupon usage limit reached", "कूपन उपयोग सीमा पूरी"],
  coupon_already_used: ["You have already used FIRST100. This launch offer can be applied only once per customer.", "आप FIRST100 पहले ही इस्तेमाल कर चुके हैं। यह लॉन्च ऑफ़र प्रत्येक ग्राहक के लिए केवल एक बार लागू होता है।"],
  coupon_first_order: ["Coupon valid on first order only", "कूपन केवल पहले ऑर्डर पर मान्य"],
  coupon_not_applicable: ["Coupon not applicable to these items", "कूपन इन सामानों पर लागू नहीं"],
  coupon_login: ["Log in to use a coupon", "कूपन के लिए लॉग इन करें"],
  launch_offer_ended: ["Today's 100 orders are completed. If you want to order, you have to pay the real amount.", "आज के 100 ऑर्डर पूरे हो गए हैं। अगर आप ऑर्डर करना चाहते हैं तो आपको असली राशि देनी होगी।"],
  gateway_unavailable: ["Payment gateway unavailable — please try again or choose COD", "पेमेंट गेटवे उपलब्ध नहीं — दोबारा कोशिश करें या COD चुनें"],
  cod_only: ["Only cash on delivery is available right now", "अभी केवल कैश ऑन डिलीवरी उपलब्ध है"],
  orders_not_open: ["Orders will be taken from today. Stay tuned and follow Instagram @dwaartak for free order processing.", "आज से ऑर्डर लिए जाएंगे। स्टे ट्यून्ड रहें और फ्री ऑर्डर प्रोसेसिंग के लिए Instagram पर @dwaartak को फॉलो करें।"],
  otp_invalid: ["Incorrect delivery OTP", "गलत डिलीवरी OTP"],
  otp_locked: ["Too many wrong OTP attempts — contact support", "बहुत ज़्यादा गलत OTP — सहायता से संपर्क करें"],
  cod_not_confirmed: ["Please confirm the cash collected", "कृपया नकद मिलने की पुष्टि करें"],
  cannot_cancel: ["This order can no longer be cancelled", "यह ऑर्डर अब रद्द नहीं हो सकता"],
  rider_not_verified: ["Rider is not verified", "राइडर सत्यापित नहीं है"],
  not_assignable: ["Order can't be assigned at this stage", "इस स्थिति में ऑर्डर असाइन नहीं हो सकता"],
  already_assigned: ["Order already has a rider", "ऑर्डर पर पहले से राइडर है"],
  offer_closed: ["This request is no longer available", "यह अनुरोध अब उपलब्ध नहीं है"],
  invalid_amount: ["Invalid amount", "अमान्य राशि"],
  already_decided: ["Already decided", "पहले ही तय हो चुका"],
  already_dispatched: ["Order already dispatched — can't edit", "ऑर्डर निकल चुका — बदलाव संभव नहीं"],
  not_manual: ["This refund isn't awaiting a manual transfer", "यह रिफ़ंड मैनुअल ट्रांसफ़र के लिए लंबित नहीं है"],
};

export async function errorMessage(code: string): Promise<string> {
  const lang = await getLang();
  const m = MESSAGES[code];
  return m ? m[lang === "hi" ? 1 : 0] : lang === "hi" ? "कुछ गलत हो गया" : "Something went wrong";
}

/** Converts thrown errors into a form-friendly result. Unknown errors are logged, not leaked. */
export async function runAction(fn: () => Promise<ActionResult | void>): Promise<ActionResult> {
  try {
    return (await fn()) ?? { ok: true, message: (await getLang()) === "hi" ? "सेव हो गया" : "Saved" };
  } catch (e) {
    if (e instanceof AuthError) return { ok: false, error: e.message };
    if (e instanceof OrderError) return { ok: false, error: await errorMessage(e.code) };
    if (e instanceof UploadError) return { ok: false, error: e.message };
    if (e instanceof ZodError) {
      const i = e.issues[0];
      // Prefer the Zod message alone when it already names the field (e.g. "GSTIN must be…").
      const path = i.path.join(".");
      const msg = i.message;
      const alreadyNamed = !path || /gstin|fssai|ifsc|upi|account|phone|email|pin|name|address/i.test(msg);
      return { ok: false, error: alreadyNamed ? msg : `${path}: ${msg}` };
    }
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: string }).digest).startsWith("NEXT_REDIRECT")) throw e;
    console.error("[action]", e);
    return { ok: false, error: await errorMessage("unknown") };
  }
}

export function fdString(fd: FormData, k: string): string | undefined {
  const v = fd.get(k);
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  return t === "" ? undefined : t;
}

export function fdFile(fd: FormData, k: string): File | null {
  const v = fd.get(k);
  return v instanceof File && v.size > 0 ? v : null;
}
