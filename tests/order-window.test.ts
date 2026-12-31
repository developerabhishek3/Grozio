import { describe, expect, it } from "vitest";
import { ORDERS_OPEN_AT_MS, ordersAreOpen } from "@/lib/order-window";

describe("ordersAreOpen", () => {
  it("stays closed until 4 PM IST on 1 January 2027", () => {
    expect(ordersAreOpen(ORDERS_OPEN_AT_MS - 1)).toBe(false);
    expect(ordersAreOpen(Date.parse("2027-01-01T15:59:59+05:30"))).toBe(false);
  });

  it("opens at 4 PM IST on 1 January 2027", () => {
    expect(ordersAreOpen(ORDERS_OPEN_AT_MS)).toBe(true);
    expect(ordersAreOpen(Date.parse("2027-01-01T16:00:00+05:30"))).toBe(true);
  });
});
