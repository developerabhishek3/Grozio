import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { assertRole, requireRole } from "@/lib/auth/session";
import { OrderError } from "./services/orders";

/** The logged-in vendor's shop for pages. Redirects to registration if they have none. */
export const getVendorContext = cache(async (next = "/vendor") => {
  const user = await requireRole(["VENDOR", "ADMIN"], next);
  const profile = await db.vendorProfile.findUnique({ where: { userId: user.id } });
  const shop = profile ? await db.shop.findFirst({ where: { vendorId: profile.id }, orderBy: { createdAt: "asc" } }) : null;
  if (!profile || !shop) redirect("/vendor/register");
  return { user, profile, shop };
});

/** Same as above for server actions: every mutation is scoped to the caller's own shop. */
export async function assertVendorShop() {
  const user = await assertRole(["VENDOR", "ADMIN"]);
  const profile = await db.vendorProfile.findUnique({ where: { userId: user.id } });
  const shop = profile ? await db.shop.findFirst({ where: { vendorId: profile.id }, orderBy: { createdAt: "asc" } }) : null;
  if (!profile || !shop) throw new OrderError("forbidden");
  return { user, profile, shop };
}

export const WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

export function slugify(s: string) {
  const base = s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
  return `${base || "shop"}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Reads `h_<day>_open`, `h_<day>_close`, `h_<day>_closed` fields into the openingHours JSON shape. */
export function hoursFromForm(fd: FormData): Record<string, [string, string][]> {
  const out: Record<string, [string, string][]> = {};
  const hhmm = /^\d{2}:\d{2}$/;
  for (const d of WEEKDAYS) {
    const open = String(fd.get(`h_${d}_open`) ?? "");
    const close = String(fd.get(`h_${d}_close`) ?? "");
    out[d] = fd.get(`h_${d}_closed`) === "on" || !hhmm.test(open) || !hhmm.test(close) ? [] : [[open, close]];
  }
  return out;
}

/** Minimal RFC-4180 CSV parser (quoted fields, escaped quotes, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((x) => x.trim() !== "")) rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  row.push(field);
  if (row.some((x) => x.trim() !== "")) rows.push(row);
  return rows;
}

export function csvEscape(v: unknown): string {
  const s = v == null ? "" : String(v);
  // Neutralise spreadsheet formula injection.
  const safe = typeof v !== "number" && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(rows: unknown[][]): string {
  return rows.map((r) => r.map(csvEscape).join(",")).join("\r\n");
}
