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
    update: async ({ where, data }: any) => {
      const row = rows.find((r) => matches(r, where))!;
      for (const [k, v] of Object.entries(data)) {
        if (v && typeof v === "object" && "increment" in v) (row as any)[k] += (v as any).increment;
        else (row as any)[k] = v;
      }
      return row;
    },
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
    smsProvider: "firebase",
    firebaseApiKey: "test-api-key",
    firebaseProjectId: "dwaartak-test",
    firebaseAppId: "",
    firebaseAuthDomain: "",
    msg91AuthKey: "test-key",
    msg91OtpTemplateId: "test-template",
    msg91OtpUnicode: false,
    testMode: true,
  };
  return { rows, db, env };
});

vi.mock("@/lib/db", () => ({ db: state.db }));
vi.mock("@/lib/env", () => ({ env: state.env }));

import { SignJWT, exportJWK, generateKeyPair } from "jose";
import { startFirebaseLogin, verifyFirebaseLogin } from "@/server/firebase-otp";

const phone = "919876543210";
let keys: Awaited<ReturnType<typeof generateKeyPair>>;
let otherKeys: Awaited<ReturnType<typeof generateKeyPair>>;
let jwk: Record<string, unknown>;
let keysDown = false;

beforeEach(async () => {
  state.rows.length = 0;
  Object.assign(state.env, { smsProvider: "firebase", firebaseApiKey: "test-api-key", firebaseProjectId: "dwaartak-test" });
  if (!keys) {
    keys = await generateKeyPair("RS256");
    otherKeys = await generateKeyPair("RS256");
    jwk = { ...(await exportJWK(keys.publicKey)), kid: "key1", alg: "RS256", use: "sig" };
  }
  keysDown = false;
  vi.stubGlobal("fetch", vi.fn(async () => keysDown ? new Response("unavailable", { status: 500 }) : Response.json({ keys: [jwk] })));
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function token(overrides: Record<string, unknown> = {}, forged = false) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({
    sub: "firebase-user",
    aud: "dwaartak-test",
    iss: "https://securetoken.google.com/dwaartak-test",
    iat: now,
    exp: now + 3600,
    auth_time: now,
    phone_number: `+${phone}`,
    firebase: { sign_in_provider: "phone" },
    ...overrides,
  }).setProtectedHeader({ alg: "RS256", kid: "key1" }).sign(forged ? otherKeys.privateKey : keys.privateKey);
}

async function start() {
  const r = await startFirebaseLogin(phone, "ip");
  if (!r.ok || !r.challengeId) throw new Error("challenge not created");
  return r.challengeId;
}

describe("Firebase phone login", () => {
  it("accepts a verified Firebase phone token only once", async () => {
    const id = await start();
    const t = await token();
    expect(await verifyFirebaseLogin(phone, id, t)).toBe("ok");
    expect(await verifyFirebaseLogin(phone, id, t)).toBe("expired");
  });

  it("prevents reusing a previous authentication for a new challenge", async () => {
    const first = await start();
    const t = await token();
    expect(await verifyFirebaseLogin(phone, first, t)).toBe("ok");
    state.rows[0]!.createdAt = new Date(Date.now() - 31_000);
    const second = await start();
    expect(await verifyFirebaseLogin(phone, second, t)).toBe("invalid");
  });

  it("fails closed when Firebase is not configured", async () => {
    state.env.firebaseApiKey = "";
    expect(await startFirebaseLogin(phone, "ip")).toEqual({ ok: false, error: "not_configured" });
    expect(state.rows).toHaveLength(0);
  });

  it.each([
    ["wrong audience", { aud: "another-project" }],
    ["wrong issuer", { iss: "https://securetoken.google.com/another-project" }],
    ["wrong phone", { phone_number: "+919876543211" }],
    ["non-phone provider", { firebase: { sign_in_provider: "password" } }],
    ["expired token", { exp: Math.floor(Date.now() / 1000) - 10 }],
    ["old authentication", { auth_time: Math.floor(Date.now() / 1000) - 600 }],
  ])("rejects %s", async (_name, overrides) => {
    const id = await start();
    expect(await verifyFirebaseLogin(phone, id, await token(overrides))).toBe("invalid");
  });

  it("rejects forged tokens and locks after five invalid attempts", async () => {
    const id = await start();
    const forged = await token({}, true);
    for (let i = 0; i < 4; i++) expect(await verifyFirebaseLogin(phone, id, forged)).toBe("invalid");
    expect(await verifyFirebaseLogin(phone, id, forged)).toBe("locked");
    expect(await verifyFirebaseLogin(phone, id, await token())).toBe("locked");
  });

  it("enforces cooldown and invalidates previous and expired challenges", async () => {
    const first = await start();
    expect(await startFirebaseLogin(phone, "ip")).toMatchObject({ ok: false, error: "cooldown" });
    state.rows[0]!.createdAt = new Date(Date.now() - 31_000);
    const second = await start();
    const t = await token();
    expect(await verifyFirebaseLogin(phone, first, t)).toBe("expired");
    state.rows[1]!.expiresAt = new Date(Date.now() - 1);
    expect(await verifyFirebaseLogin(phone, second, t)).toBe("expired");
  });

  it("limits sending to five requests per phone per hour", async () => {
    for (let i = 0; i < 5; i++) {
      await start();
      for (const row of state.rows) row.createdAt = new Date(row.createdAt.getTime() - 31_000);
    }
    expect(await startFirebaseLogin(phone, "ip")).toMatchObject({ ok: false, error: "rate_limited" });
  });
});
