import "server-only";
import { cookies } from "next/headers";
import { LANG_COOKIE, makeT, type Lang } from "./index";

export async function getLang(): Promise<Lang> {
  const v = (await cookies()).get(LANG_COOKIE)?.value;
  return v === "hi" ? "hi" : "en";
}

export async function getT() {
  const lang = await getLang();
  return { t: makeT(lang), lang };
}
