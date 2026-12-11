import { en, type DictKey } from "./en";
import { hi } from "./hi";

export type Lang = "en" | "hi";
export const LANG_COOKIE = "gz_lang";
export const dictionaries = { en, hi } as const;

export type TFn = (key: DictKey, vars?: Record<string, string | number>) => string;

export function makeT(lang: Lang): TFn {
  const dict = dictionaries[lang] ?? en;
  return (key, vars) => {
    let s: string = dict[key] ?? en[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
    return s;
  };
}

/** Picks the Hindi field when available and the UI is in Hindi. */
export function pick(lang: Lang, enValue: string, hiValue?: string | null): string {
  return lang === "hi" && hiValue ? hiValue : enValue;
}

export type { DictKey };
