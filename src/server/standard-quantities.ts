import type { ProductVariant } from "@prisma/client";
import type { Tx } from "@/lib/db";

import { parseMeasure } from "@/lib/quantities";

/** Apply the standard quantity options after a catalogue product is saved. */
export async function syncStandardQuantities(tx: Tx, productId: string, before: ProductVariant[]) {
  const after = await tx.productVariant.findMany({
    where: { productId, active: true },
    orderBy: { sortOrder: "asc" },
  });
  const measured = after.filter((v) => parseMeasure(v.label));
  if (!measured.length) return;

  const previous = new Map(before.map((v) => [v.id, v]));
  const changed = measured.filter((v) => {
    const old = previous.get(v.id);
    return old?.active && (old.pricePaise !== v.pricePaise || old.mrpPaise !== v.mrpPaise || old.label !== v.label);
  });
  const hadMeasured = before.some((v) => v.active && parseMeasure(v.label));

  if (changed.length === 1) {
    await tx.$executeRaw`SELECT dt_ensure_standard_quantities(${productId}, ${changed[0]!.id}, true)`;
    // Respect standard sizes that the editor explicitly removed in this save.
    const removed = before.filter((v) => v.active && !after.some((a) => a.id === v.id)).map((v) => v.id);
    if (removed.length) {
      await tx.productVariant.updateMany({ where: { id: { in: removed }, productId }, data: { active: false } });
    }
    return;
  }

  if (!hadMeasured) {
    const base = measured.find((v) => parseMeasure(v.label)?.amount === 1000) ?? measured[0]!;
    await tx.$executeRaw`SELECT dt_ensure_standard_quantities(${productId}, ${base.id}, false)`;
  }
}
