import { describe, expect, it } from "vitest";
import { homeEmptyKind } from "@/lib/home-empty";

const openInRange = { gate: { orderable: true }, delivery: { serviceable: true } };
const closedInRange = { gate: { orderable: false }, delivery: { serviceable: true } };
const openOutside = { gate: { orderable: true }, delivery: { serviceable: false } };

describe("homeEmptyKind", () => {
  it("does not show an empty state before a location is saved", () => {
    expect(homeEmptyKind(false, [closedInRange])).toBeNull();
  });

  it("does not show an empty state when a Niwari shop can take the order", () => {
    expect(homeEmptyKind(true, [openInRange, closedInRange])).toBeNull();
  });

  it("treats closed in-range shops as closed, not as an undeliverable pin", () => {
    expect(homeEmptyKind(true, [closedInRange])).toBe("closed");
  });

  it("keeps the out-of-area message when the pin is outside every shop range", () => {
    expect(homeEmptyKind(true, [openOutside])).toBe("outside");
  });
});
