import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthError, clientIp } from "@/lib/auth/session";
import { rateLimit } from "@/lib/rate-limit";
import { OrderError } from "./services/orders";
import { errorMessage } from "./action-utils";

export async function handle(fn: () => Promise<Response | unknown>): Promise<Response> {
  try {
    const r = await fn();
    return r instanceof Response ? r : NextResponse.json(r ?? { ok: true });
  } catch (e) {
    if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: e.status });
    if (e instanceof OrderError) return NextResponse.json({ error: await errorMessage(e.code), code: e.code }, { status: 409 });
    if (e instanceof ZodError) return NextResponse.json({ error: "Invalid input", issues: e.issues }, { status: 400 });
    console.error("[api]", e);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

export async function limitByIp(bucket: string, limit: number, windowMs: number) {
  const ip = await clientIp();
  const r = rateLimit(`${bucket}:${ip}`, limit, windowMs);
  if (!r.ok) {
    throw new AuthError(`Too many requests — retry in ${r.retryAfterSec}s`, 429);
  }
}
