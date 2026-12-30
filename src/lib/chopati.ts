import { istParts } from "./time";

export const CHOPATI_SLUG = "niwari-chopati";

export const CHOPATI_CATEGORIES = [
  { id: "chaat", en: "Pani Puri", hi: "पानी पूरी", icon: "🥣" },
  { id: "momos", en: "Momos", hi: "मोमोज़", icon: "🥟" },
  { id: "fried-rice", en: "Chowmein", hi: "चाउमीन", icon: "🍜" },
  { id: "fingers", en: "French Fries", hi: "फ्रेंच फ्राइज़", icon: "🍟" },
  { id: "dosa", en: "Dosa", hi: "डोसा", icon: "🥞" },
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
