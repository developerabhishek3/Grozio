import { describe, expect, it } from "vitest";
import { parseLoginName } from "@/lib/login-name";

describe("parseLoginName", () => {
  it("accepts a trimmed name", () => {
    expect(parseLoginName("  Abhishek  ")).toBe("Abhishek");
    expect(parseLoginName("रीना")).toBe("रीना");
  });

  it("rejects a missing, short, or blank name", () => {
    expect(parseLoginName(undefined)).toBeNull();
    expect(parseLoginName("")).toBeNull();
    expect(parseLoginName("   ")).toBeNull();
    expect(parseLoginName("A")).toBeNull();
  });
});
