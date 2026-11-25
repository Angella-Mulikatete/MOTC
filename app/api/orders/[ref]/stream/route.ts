import { isTerminal } from "@/core/orders";
import type { PublicOrder } from "@/features/orders/order.contract";
import { handle, HttpError } from "@/server/lib/http";
import { orderEvents, orderService } from "@/server/orders";
import { toPublicOrder } from "@/server/orders/to-public-order";

const HEARTBEAT_MS = 15_000;
const encoder = new TextEncoder();

/** Server-sent events: the current order, then every status change until it is final. */
export const GET = handle(async (request: Request, ctx: RouteContext<"/api/orders/[ref]/stream">) => {
  const { ref } = await ctx.params;
  if (!(await orderService.get(ref))) throw new HttpError(404, "Order not found");

  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const write = (chunk: string) => {
        if (!closed) controller.enqueue(encoder.encode(chunk));
      };
      const close = () => {
        if (closed) return;
        closed = true;
        cleanup();
        controller.close();
      };
      const send = (order: PublicOrder) => {
        write(`data: ${JSON.stringify(order)}\n\n`);
        if (isTerminal(order.status)) close();
      };

      const unsubscribe = orderEvents.subscribe(ref, send);
      const heartbeat = setInterval(() => write(": ping\n\n"), HEARTBEAT_MS);
      cleanup = () => {
        unsubscribe();
        clearInterval(heartbeat);
      };
      request.signal.addEventListener("abort", close);

      // Subscribe first, then read: no update can slip in between.
      await orderEvents.ready();
      const current = await orderService.get(ref);
      if (current) send(toPublicOrder(current));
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
