import { describe, expect, it } from "vitest";
import { realtimeClientConfig } from "@/lib/realtime-db";

describe("realtimeClientConfig", () => {
  it("does not enable SSL for a local database", () => {
    expect(realtimeClientConfig("postgresql://macbook39@localhost:5432/grozio?schema=public")).toEqual({
      connectionString: "postgresql://macbook39@localhost:5432/grozio",
    });
  });

  it("accepts the hosted database certificate used by live order updates", () => {
    expect(realtimeClientConfig("postgresql://dwaartak@dpg-example-a/dwaartak?schema=public")).toEqual({
      connectionString: "postgresql://dwaartak@dpg-example-a/dwaartak",
      ssl: { rejectUnauthorized: false },
    });
  });
});
