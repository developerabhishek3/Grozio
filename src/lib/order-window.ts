/** Customer ordering opens at 4:00 PM India time on 1 January 2027. */
export const ORDERS_OPEN_AT_MS = Date.parse("2027-01-01T16:00:00+05:30");

export function ordersAreOpen(now = Date.now()): boolean {
  return now >= ORDERS_OPEN_AT_MS;
}
