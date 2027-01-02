import "server-only";
import { Client } from "pg";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { realtimeClientConfig } from "@/lib/realtime-db";

export const CHANNEL = "dwaartak_events";

export type RealtimeEvent = {
  type: string; // e.g. order.updated, order.new, assignment.offered, notification
  userIds: string[]; // recipients
  orderId?: string;
  title?: string;
  body?: string;
  link?: string;
  sound?: boolean;
};

/** Fan-out via Postgres NOTIFY so every app instance's SSE listeners receive it. */
export async function publish(event: RealtimeEvent) {
  if (event.userIds.length === 0) return;
  const payload = JSON.stringify(event);
  // NOTIFY payloads are limited to 8000 bytes; keep events small (ids + short text).
  await db.$executeRaw`SELECT pg_notify(${CHANNEL}, ${payload.slice(0, 7900)})`;
}

type Subscriber = { userId: string; send: (e: RealtimeEvent) => void };

type ListenerState = {
  client: Client | null;
  connecting: Promise<void> | null;
  subscribers: Set<Subscriber>;
};

const g = globalThis as unknown as { __gzRealtime?: ListenerState };
const state: ListenerState = (g.__gzRealtime ??= { client: null, connecting: null, subscribers: new Set() });

async function ensureListener() {
  if (state.client) return;
  if (state.connecting) return state.connecting;
  state.connecting = (async () => {
    const client = new Client(realtimeClientConfig(env.databaseUrl));
    client.on("notification", (msg) => {
      if (msg.channel !== CHANNEL || !msg.payload) return;
      let ev: RealtimeEvent;
      try {
        ev = JSON.parse(msg.payload);
      } catch {
        return;
      }
      const targets = new Set(ev.userIds);
      for (const s of state.subscribers) if (targets.has(s.userId)) s.send(ev);
    });
    const reset = () => {
      state.client = null;
      setTimeout(() => state.subscribers.size > 0 && ensureListener().catch(() => {}), 2000);
    };
    client.on("error", (e) => {
      console.error("[realtime] listener error", e.message);
      reset();
    });
    client.on("end", reset);
    await client.connect();
    await client.query(`LISTEN ${CHANNEL}`);
    state.client = client;
  })().finally(() => {
    state.connecting = null;
  });
  return state.connecting;
}

export async function subscribe(userId: string, send: (e: RealtimeEvent) => void): Promise<() => void> {
  await ensureListener();
  const sub: Subscriber = { userId, send };
  state.subscribers.add(sub);
  return () => state.subscribers.delete(sub);
}
