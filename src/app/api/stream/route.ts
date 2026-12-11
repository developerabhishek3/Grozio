import { getCurrentUser } from "@/lib/auth/session";
import { subscribe } from "@/server/realtime";

export const dynamic = "force-dynamic";

/** Server-Sent Events: pushes order/assignment/notification events for the logged-in user. */
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });

  const encoder = new TextEncoder();
  let unsubscribe: (() => void) | null = null;
  let heartbeat: ReturnType<typeof setInterval> | null = null;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: string) => {
        try {
          controller.enqueue(encoder.encode(data));
        } catch {
          /* stream closed */
        }
      };
      send(`retry: 5000\n: connected\n\n`);
      unsubscribe = await subscribe(user.id, (ev) => send(`data: ${JSON.stringify(ev)}\n\n`));
      heartbeat = setInterval(() => send(`: ping\n\n`), 25_000);
      req.signal.addEventListener("abort", () => {
        unsubscribe?.();
        if (heartbeat) clearInterval(heartbeat);
        try {
          controller.close();
        } catch {}
      });
    },
    cancel() {
      unsubscribe?.();
      if (heartbeat) clearInterval(heartbeat);
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
