/** Customer ordering opens at midnight India time on 1 January 2027. */
export const ORDERS_OPEN_AT_MS = Date.parse("2027-01-01T00:00:00+05:30");

export function ordersAreOpen(now = Date.now()): boolean {
  if (process.env.NODE_ENV !== "production" && process.env.ALLOW_TEST_PROVIDERS === "true") return true;
  return now >= ORDERS_OPEN_AT_MS;
}
