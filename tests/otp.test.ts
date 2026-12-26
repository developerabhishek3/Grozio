/* eslint-disable @typescript-eslint/no-explicit-any -- in-memory database mock */
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => {
  type Row = {
    id: string; phone: string; ip: string | null; purpose: string; codeHash: string;
    expiresAt: Date; consumedAt: Date | null; attempts: number; createdAt: Date;
  };
  const rows: Row[] = [];
  const matches = (r: Row, w: Record<string, any> = {}): boolean =>
    Object.entries(w).every(([k, v]) => {
      const value = (r as any)[k];
      if (v && typeof v === "object" && !(v instanceof Date)) {
        if ("gt" in v && !(value > v.gt)) return false;
        if ("lt" in v && !(value < v.lt)) return false;
        if ("not" in v && value === v.not) return false;
        return true;
      }
      return value === v;
    });
  const otpCode = {
    count: async ({ where }: any) => rows.filter((r) => matches(r, where)).length,
    findFirst: async ({ where }: any) => [...rows].reverse().find((r) => matches(r, where)) ?? null,
    findUnique: async ({ where }: any) => rows.find((r) => matches(r, where)) ?? null,
    create: async ({ data }: any) => {
      const r: Row = { id: String(rows.length + 1), attempts: 0, consumedAt: null, createdAt: new Date(), purpose: "login", ...data };
      rows.push(r);
      return r;
    },
    update: async ({ where, data }: any) => Object.assign(rows.find((r) => matches(r, where))!, data),
    updateMany: async ({ where, data }: any) => {
      const found = rows.filter((r) => matches(r, where));
      for (const r of found) {
        for (const [k, v] of Object.entries(data)) {
          if (v && typeof v === "object" && "increment" in v) (r as any)[k] += (v as any).increment;
          else (r as any)[k] = v;
        }
      }
      return { count: found.length };
    },
  };
  const db: any = { otpCode, $executeRaw: async () => 0 };
  db.$transaction = async (fn: any) => fn(db);
  const env = {
    sessionSecret: "test-secret",
    smsProvider: "msg91",
    msg91AuthKey: "test-key",
    msg91OtpTemplateId: "test-template",
    msg91OtpUnicode: false,
    testMode: true,
  };
  return { rows, db, env };
});

vi.mock("@/lib/db", () => ({ db: state.db }));
vi.mock("@/lib/env", () => ({ env: state.env }));

import { sendLoginOtp, verifyLoginOtp } from "@/server/otp";

const phone = "919876543210";
let sentCode = "";
const fetchMock = vi.fn();

beforeEach(() => {
  state.rows.length = 0;
  Object.assign(state.env, { smsProvider: "msg91", msg91AuthKey: "test-key", msg91OtpTemplateId: "test-template" });
  sentCode = "";
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string) => {
    sentCode = new URL(url).searchParams.get("otp") ?? "";
    return new Response(JSON.stringify({ type: "success", message: "request-id" }), { status: 200 });
  });
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("real SMS login OTP", () => {
  it("sends an OTP through MSG91 and accepts it only once", async () => {
    expect(await sendLoginOtp(phone, "ip")).toEqual({ ok: true });
    const url = new URL(fetchMock.mock.calls[0]![0]);
    expect(url.origin + url.pathname).toBe("https://control.msg91.com/api/v5/otp");
    expect(url.searchParams.get("mobile")).toBe(phone);
    expect(sentCode).toMatch(/^\d{6}$/);
    expect(await verifyLoginOtp(phone, sentCode)).toBe("ok");
    expect(await verifyLoginOtp(phone, sentCode)).toBe("expired");
  });

  it.each(["console", "msg91"])("fails closed without credentials in %s mode", async (provider) => {
    state.env.smsProvider = provider;
    state.env.msg91AuthKey = "";
    expect(await sendLoginOtp(phone, "ip")).toEqual({ ok: false, error: "not_configured" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(state.rows).toHaveLength(0);
  });

  it.each([
    [200, JSON.stringify({ type: "error", message: "invalid template" })],
    [500, "server error"],
    [200, "<html>unexpected</html>"],
  ])("does not activate an OTP when MSG91 fails (%s)", async (status, body) => {
    fetchMock.mockImplementation(async (url: string) => {
      sentCode = new URL(url).searchParams.get("otp") ?? "";
      return new Response(body, { status });
    });
    expect(await sendLoginOtp(phone, "ip")).toEqual({ ok: false, error: "sms_failed" });
    expect(await verifyLoginOtp(phone, sentCode)).toBe("expired");
    expect(state.rows).toHaveLength(1);
  });

  it("invalidates the previous OTP after resending", async () => {
    await sendLoginOtp(phone, "ip");
    const first = state.rows[0]!;
    first.createdAt = new Date(Date.now() - 31_000);
    await sendLoginOtp(phone, "ip");
    expect(first.consumedAt).toBeInstanceOf(Date);
    expect(await verifyLoginOtp(phone, sentCode)).toBe("ok");
  });

  it("rejects legacy test codes and expired codes", async () => {
    await sendLoginOtp(phone, "ip");
    state.rows[0]!.purpose = "login";
    expect(await verifyLoginOtp(phone, sentCode)).toBe("expired");
    state.rows[0]!.purpose = "login-sms";
    state.rows[0]!.expiresAt = new Date(Date.now() - 1);
    expect(await verifyLoginOtp(phone, sentCode)).toBe("expired");
  });

  it("locks the OTP after five incorrect attempts", async () => {
    await sendLoginOtp(phone, "ip");
    const wrong = sentCode === "111111" ? "222222" : "111111";
    for (let i = 0; i < 4; i++) expect(await verifyLoginOtp(phone, wrong)).toBe("invalid");
    expect(await verifyLoginOtp(phone, wrong)).toBe("locked");
    expect(await verifyLoginOtp(phone, sentCode)).toBe("locked");
  });
});
