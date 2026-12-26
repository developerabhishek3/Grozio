import { describe, expect, it } from "vitest";
import { allowedNext, canTransition, customerCancelMode } from "@/server/order-state";

describe("order state machine", () => {
  it("follows the happy path with the right actors", () => {
    expect(canTransition("PENDING_PAYMENT", "PLACED", "SYSTEM")).toBe(true);
    expect(canTransition("PLACED", "ACCEPTED", "SUBADMIN")).toBe(true);
    expect(canTransition("ACCEPTED", "PREPARING", "SUBADMIN")).toBe(true);
    expect(canTransition("PREPARING", "READY_FOR_PICKUP", "SUBADMIN")).toBe(true);
    expect(canTransition("READY_FOR_PICKUP", "RIDER_ASSIGNED", "SYSTEM")).toBe(true);
    expect(canTransition("RIDER_ASSIGNED", "PICKED_UP", "DELIVERY")).toBe(true);
    expect(canTransition("PICKED_UP", "OUT_FOR_DELIVERY", "DELIVERY")).toBe(true);
    expect(canTransition("OUT_FOR_DELIVERY", "DELIVERED", "DELIVERY")).toBe(true);
  });

  it("prevents vendors from processing orders", () => {
    for (const status of ["PLACED", "ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "CANCELLATION_REQUESTED"] as const) {
      expect(allowedNext(status, "VENDOR")).toEqual([]);
    }
    expect(canTransition("PLACED", "ACCEPTED", "ADMIN")).toBe(true);
    expect(canTransition("CANCELLED", "REFUND_INITIATED", "SUBADMIN")).toBe(false);
  });

  it("blocks skipped or unauthorised transitions", () => {
    expect(canTransition("PLACED", "DELIVERED", "ADMIN")).toBe(false);
    expect(canTransition("PENDING_PAYMENT", "PLACED", "CUSTOMER")).toBe(false); // browser can't mark paid
    expect(canTransition("PLACED", "ACCEPTED", "CUSTOMER")).toBe(false);
    expect(canTransition("PLACED", "ACCEPTED", "DELIVERY")).toBe(false);
    expect(canTransition("OUT_FOR_DELIVERY", "DELIVERED", "VENDOR")).toBe(false);
    expect(canTransition("DELIVERED", "CANCELLED", "ADMIN")).toBe(false);
    expect(canTransition("PICKED_UP", "CANCELLED", "CUSTOMER")).toBe(false);
  });

  it("only lets the system/admin start refunds", () => {
    expect(allowedNext("CANCELLED", "CUSTOMER")).toEqual([]);
    expect(allowedNext("CANCELLED", "ADMIN")).toContain("REFUND_INITIATED");
    expect(canTransition("REFUND_INITIATED", "REFUNDED", "SYSTEM")).toBe(true);
  });

  it("maps the customer cancellation policy", () => {
    expect(customerCancelMode("PLACED")).toBe("direct");
    expect(customerCancelMode("PENDING_PAYMENT")).toBe("direct");
    expect(customerCancelMode("ACCEPTED")).toBe("request");
    expect(customerCancelMode("PREPARING")).toBe("request");
    expect(customerCancelMode("READY_FOR_PICKUP")).toBe("none");
    expect(customerCancelMode("OUT_FOR_DELIVERY")).toBe("none");
  });
});
