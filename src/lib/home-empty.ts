type HomeShop = {
  gate: { orderable: boolean };
  delivery: { serviceable: boolean } | null;
};

/** Home empty state: no pin, pin outside coverage, or pin in range with no shop taking orders. */
export function homeEmptyKind(hasLocation: boolean, shops: HomeShop[]): "outside" | "closed" | null {
  if (!hasLocation) return null;
  const live = shops.some((s) => s.gate.orderable && (s.delivery?.serviceable ?? true));
  if (live) return null;
  const inRange = shops.some((s) => s.delivery?.serviceable);
  return inRange ? "closed" : "outside";
}
