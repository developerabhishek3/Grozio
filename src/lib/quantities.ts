export const STANDARD_QUANTITIES = [250, 500, 750, 1000, 2000, 3000, 4000, 5000] as const;

export function parseMeasure(label: string): { amount: number; kind: "weight" | "volume" } | null {
  const match = /^(\d+(?:\.\d+)?)\s*(kg|g|gm|gms|gram|grams|ml|l|lt|ltr|litre|liter)$/i.exec(label.trim());
  if (!match) return null;
  const unit = match[2]!.toLowerCase();
  const large = ["kg", "l", "lt", "ltr", "litre", "liter"].includes(unit);
  const amount = Number(match[1]) * (large ? 1000 : 1);
  if (amount <= 0) return null;
  return { amount, kind: ["ml", "l", "lt", "ltr", "litre", "liter"].includes(unit) ? "volume" : "weight" };
}
