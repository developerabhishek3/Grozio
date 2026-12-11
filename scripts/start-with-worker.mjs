/**
 * Staging start: Next.js + inline cron tick (no separate worker process).
 * Used by Render free/test deploys. For real production, run `npm start` and
 * a separate `npm run worker` (or host cron hitting POST /api/cron/tick).
 */
import { spawn } from "node:child_process";

const port = process.env.PORT || "3000";
const secret = process.env.CRON_SECRET || "dev-cron";
const intervalMs = Number(process.env.CRON_INTERVAL_MS || 60_000);

const next = spawn("npx", ["next", "start", "-p", port], {
  stdio: "inherit",
  env: process.env,
  shell: true,
});

next.on("exit", (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 1);
});

for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => next.kill(sig));
}

async function tick() {
  const base =
    process.env.APP_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    `http://127.0.0.1:${port}`;
  try {
    const res = await fetch(`${base}/api/cron/tick`, {
      method: "POST",
      headers: { authorization: `Bearer ${secret}` },
    });
    const body = await res.text();
    console.log(new Date().toISOString(), "[cron]", res.status, body.slice(0, 200));
  } catch (e) {
    console.error(new Date().toISOString(), "[cron] tick failed:", e.message);
  }
}

// Wait for Next to listen, then tick every minute.
setTimeout(() => {
  void tick();
  setInterval(tick, intervalMs);
}, 15_000);

console.log(`[start-with-worker] next on :${port}; cron every ${intervalMs / 1000}s`);
