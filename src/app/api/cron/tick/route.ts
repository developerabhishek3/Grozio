import { timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { runScheduledJobs } from "@/server/jobs";

export const dynamic = "force-dynamic";

function authorized(req: Request) {
  if (!env.cronSecret) return false;
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${env.cronSecret}`);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Hit every minute by the hosting scheduler (Vercel Cron, Render cron, GitHub Actions, etc.). */
async function run(req: Request) {
  if (!authorized(req)) return new Response("Unauthorized", { status: 401 });
  const report = await runScheduledJobs();
  return Response.json({ ok: true, at: new Date().toISOString(), report });
}

export const GET = run;
export const POST = run;
