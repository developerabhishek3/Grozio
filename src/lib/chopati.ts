import { istParts } from "./time";

export const CHOPATI_SLUG = "niwari-chopati";

export const CHOPATI_CATEGORIES = [
  { id: "kabab", en: "Kabab", hi: "कबाब", icon: "🍢" },
  { id: "paratha", en: "Paratha", hi: "पराठा", icon: "🫓" },
  { id: "rolls", en: "Rolls", hi: "रोल", icon: "🌯" },
  { id: "momos", en: "Momos", hi: "मोमोज़", icon: "🥟" },
  { id: "fingers", en: "Finger Chips & Snacks", hi: "फिंगर चिप्स और स्नैक्स", icon: "🍟" },
  { id: "fried-rice", en: "Fried Rice & Noodles", hi: "फ्राइड राइस और नूडल्स", icon: "🍚" },
  { id: "dosa", en: "Dosa", hi: "डोसा", icon: "🥞" },
  { id: "chaat", en: "Chaat & Drinks", hi: "चाट और पेय", icon: "🥤" },
] as const;

export type ChopatiCategory = (typeof CHOPATI_CATEGORIES)[number]["id"];

export const CHOPATI_HOURS = Object.fromEntries(
  ["mon", "tue", "wed", "thu", "fri", "sat", "sun"].map((d) => [d, [["15:00", "19:00"]]]),
);

/** Chopati accepts orders every day from 3:00 PM until 7:00 PM IST. */
export function isChopatiLive(now = new Date()) {
  const { hhmm } = istParts(now);
  return hhmm >= "15:00" && hhmm < "19:00";
}

export function chopatiCategory(tags: string[]): string | undefined {
  return tags.find((t) => t.startsWith("chopati:"))?.slice("chopati:".length);
}
