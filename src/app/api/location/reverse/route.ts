import { z } from "zod";
import { cookies } from "next/headers";
import { LANG_COOKIE } from "@/lib/i18n";
import { handle, limitByIp } from "@/server/http";
import { reverseGeocode } from "@/server/reverse-geocode";

const schema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
});

/** Look up the street address for a GPS pin so the store and account can show it. */
export async function GET(req: Request) {
  return handle(async () => {
    await limitByIp("loc-reverse", 40, 60_000);
    const url = new URL(req.url);
    const { lat, lng } = schema.parse({ lat: url.searchParams.get("lat"), lng: url.searchParams.get("lng") });
    const headerLang = req.headers.get("x-lang");
    const cookieLang = (await cookies()).get(LANG_COOKIE)?.value;
    const lang = headerLang === "hi" || cookieLang === "hi" ? "hi" : "en";
    const place = await reverseGeocode(lat, lng, lang);
    if (!place) return { ok: true, lat, lng, label: lang === "hi" ? "वर्तमान लोकेशन" : "Current location" };
    return { ok: true, lat, lng, ...place };
  });
}
