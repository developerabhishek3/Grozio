import "server-only";
import { cookies, headers } from "next/headers";
import { LANG_COOKIE, makeT, type Lang } from "./index";

export async function getLang(): Promise<Lang> {
  const h = await headers();
  const fromHeader = h.get("x-lang")?.slice(0, 2).toLowerCase();
  if (fromHeader === "hi" || fromHeader === "en") return fromHeader;
  const accept = h.get("accept-language")?.toLowerCase() ?? "";
  if (accept.startsWith("hi")) return "hi";
  const v = (await cookies()).get(LANG_COOKIE)?.value;
  return v === "hi" ? "hi" : "en";
}

export async function getT() {
  const lang = await getLang();
  return { t: makeT(lang), lang };
}
