const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

export function formatPaise(paise: number | null | undefined): string {
  const rupees = (paise ?? 0) / 100;
  return inr.format(rupees === 0 ? 0 : rupees);
}

export function rupeesToPaise(rupees: number | string): number {
  const n = typeof rupees === "string" ? Number(rupees) : rupees;
  if (!Number.isFinite(n)) throw new Error("Invalid amount");
  return Math.round(n * 100);
}

export function paiseToRupees(paise: number): number {
  return paise / 100;
}

/** GST contained in a GST-inclusive amount. */
export function inclusiveTax(amountPaise: number, rateBps: number): number {
  if (!rateBps) return 0;
  return Math.round((amountPaise * rateBps) / (10000 + rateBps));
}

export function bpsOf(amountPaise: number, bps: number): number {
  return Math.round((amountPaise * bps) / 10000);
}
