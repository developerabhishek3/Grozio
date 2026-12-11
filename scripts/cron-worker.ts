/**
 * Calls the scheduled-jobs endpoint every minute. Use it in local development or on any always-on
 * host (Render worker, Railway, a VPS with systemd). On Vercel use Vercel Cron instead.
 *
 *   APP_URL=https://grozio.store CRON_SECRET=... npm run worker
 */
const base = process.env.APP_URL ?? "http://localhost:3000";
const secret = process.env.CRON_SECRET ?? "dev-cron";
const intervalMs = Number(process.env.CRON_INTERVAL_MS ?? 60_000);

async function tick() {
  try {
    const res = await fetch(`${base}/api/cron/tick`, { method: "POST", headers: { authorization: `Bearer ${secret}` } });
    const body = await res.text();
    console.log(new Date().toISOString(), res.status, body.slice(0, 300));
  } catch (e) {
    console.error(new Date().toISOString(), "tick failed:", (e as Error).message);
  }
}

console.log(`[cron-worker] ${base}/api/cron/tick every ${intervalMs / 1000}s`);
void tick();
setInterval(tick, intervalMs);
