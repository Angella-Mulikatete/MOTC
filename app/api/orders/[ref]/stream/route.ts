import { isTerminal, type Order } from "@/core/orders";
import { handle, HttpError } from "@/server/lib/http";
import { orderEvents, orderService } from "@/server/orders";
import { toPublicOrder } from "@/server/orders/to-public-order";

const HEARTBEAT_MS = 15_000;
const encoder = new TextEncoder();

/** Server-sent events: the current order, then every status change until it is final. */
export const GET = handle(async (request: Request, ctx: RouteContext<"/api/orders/[ref]/stream">) => {
  const { ref } = await ctx.params;
  const initial = await orderService.get(ref);
  if (!initial) throw new HttpError(404, "Order not found");

  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const write = (chunk: string) => controller.enqueue(encoder.encode(chunk));
      const close = () => {
        cleanup();
        try {
          controller.close();
        } catch {
          // Already closed by the client.
        }
      };
      const send = (order: Order) => {
        write(`data: ${JSON.stringify(toPublicOrder(order))}\n\n`);
        if (isTerminal(order.status)) close();
      };

      const unsubscribe = orderEvents.subscribe(ref, send);
      const heartbeat = setInterval(() => write(": ping\n\n"), HEARTBEAT_MS);
      cleanup = () => {
        unsubscribe();
        clearInterval(heartbeat);
      };
      request.signal.addEventListener("abort", close);
      send(initial);
    },
    cancel: () => cleanup(),
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
});
