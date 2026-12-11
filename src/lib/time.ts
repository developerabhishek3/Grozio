export const TZ = "Asia/Kolkata";

export function formatDateTime(d: Date | string | null | undefined, lang = "en") {
  if (!d) return "—";
  return new Intl.DateTimeFormat(lang === "hi" ? "hi-IN" : "en-IN", {
    timeZone: TZ,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(d));
}

export function formatDate(d: Date | string | null | undefined, lang = "en") {
  if (!d) return "—";
  return new Intl.DateTimeFormat(lang === "hi" ? "hi-IN" : "en-IN", { timeZone: TZ, dateStyle: "medium" }).format(
    new Date(d),
  );
}

/** Parts of "now" in Asia/Kolkata. */
export function istParts(d = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    year: "2-digit",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    weekday: "short",
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return {
    yy: get("year"),
    mm: get("month"),
    dd: get("day"),
    hhmm: `${get("hour") === "24" ? "00" : get("hour")}:${get("minute")}`,
    weekday: get("weekday").toLowerCase().slice(0, 3),
  };
}

/** Start of the current day in IST, as a UTC Date. */
export function startOfIstDay(d = new Date()): Date {
  const ist = new Date(d.getTime() + 5.5 * 3600_000);
  ist.setUTCHours(0, 0, 0, 0);
  return new Date(ist.getTime() - 5.5 * 3600_000);
}

export function startOfIstMonth(d = new Date()): Date {
  const ist = new Date(d.getTime() + 5.5 * 3600_000);
  ist.setUTCDate(1);
  ist.setUTCHours(0, 0, 0, 0);
  return new Date(ist.getTime() - 5.5 * 3600_000);
}

export function istDayKey(d: Date): string {
  const p = istParts(d);
  return `20${p.yy}-${p.mm}-${p.dd}`;
}

/** Minutes from now until `d` (negative if in the past). */
export function minutesUntil(d: Date): number {
  return (d.getTime() - Date.now()) / 60_000;
}
