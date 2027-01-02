import { describe, expect, it } from "vitest";
import { shopGate } from "@/server/shop-availability";
import { DEFAULT_SETTINGS, type PlatformSettings } from "@/server/settings-defaults";

const settings: PlatformSettings = {
  ...DEFAULT_SETTINGS,
  operations: { ...DEFAULT_SETTINGS.operations, foodEnabled: true, pharmacyEnabled: true },
};

const hours = {
  mon: [["08:00", "23:00"]],
  tue: [["08:00", "23:00"]],
  wed: [["08:00", "23:00"]],
  thu: [["08:00", "23:00"]],
  fri: [["08:00", "23:00"]],
  sat: [["08:00", "23:00"]],
  sun: [["08:00", "23:00"]],
};

const shop = {
  status: "ACTIVE" as const,
  type: "RESTAURANT" as const,
  complianceVerified: true,
  isAcceptingOrders: true,
  openingHours: hours,
  slug: "chaap-darbar",
  openOverride: "AUTO" as const,
};

describe("shopGate", () => {
  it("takes orders only while the shop is open on its daily hours", () => {
    expect(shopGate(shop, settings, new Date("2027-01-02T10:00:00+05:30"))).toEqual({ orderable: true });
    expect(shopGate(shop, settings, new Date("2027-01-02T06:50:00+05:30"))).toEqual({ orderable: false, reason: "closed" });
  });

  it("lets staff open a shop now, even outside daily hours", () => {
    expect(shopGate({ ...shop, openOverride: "OPEN" }, settings, new Date("2027-01-02T06:50:00+05:30"))).toEqual({ orderable: true });
  });

  it("stops orders when staff close a shop, even during daily hours", () => {
    expect(shopGate({ ...shop, isAcceptingOrders: false, openOverride: "CLOSED" }, settings, new Date("2027-01-02T10:00:00+05:30"))).toEqual({
      orderable: false,
      reason: "closed",
    });
  });

  it("lets staff open Chopati outside the 3 PM to 8 PM window", () => {
    const chopati = { ...shop, slug: "niwari-chopati", openingHours: { sat: [["15:00", "20:00"]] } };
    expect(shopGate(chopati, settings, new Date("2027-01-02T06:50:00+05:30"))).toEqual({ orderable: false, reason: "closed" });
    expect(shopGate({ ...chopati, openOverride: "OPEN" }, settings, new Date("2027-01-02T06:50:00+05:30"))).toEqual({ orderable: true });
  });
});
