import { createOrderRequest } from "@/features/orders/order.contract";
import { handle, parseBody } from "@/server/lib/http";
import { orderService } from "@/server/orders";
import { isSimulationEnabled, simulatePayment } from "@/server/orders/payment-simulator";

export const POST = handle(async (request: Request) => {
  const input = await parseBody(request, createOrderRequest);
  const idempotencyKey = request.headers.get("Idempotency-Key") ?? undefined;
  const { order, created } = await orderService.create(input, idempotencyKey);

  if (created && isSimulationEnabled()) simulatePayment(orderService, order);
  return Response.json({ ref: order.ref }, { status: created ? 201 : 200 });
});
