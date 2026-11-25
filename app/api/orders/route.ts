import { isOrderRef } from "@/core/orders";
import { createOrderRequest } from "@/features/orders/order.contract";
import { handle, HttpError, parseBody } from "@/server/lib/http";
import { orderService } from "@/server/orders";
import { isSimulationEnabled, simulatePayment } from "@/server/orders/payment-simulator";
import { toPublicOrder } from "@/server/orders/to-public-order";

const MAX_REFS = 50;

/** Batch lookup for the device's saved orders: ?refs=MOTC-AAA222,MOTC-BBB333. Unknown refs are omitted. */
export const GET = handle(async (request: Request) => {
  const refs = (new URL(request.url).searchParams.get("refs") ?? "").split(",").filter(Boolean);
  if (refs.length > MAX_REFS || !refs.every(isOrderRef)) throw new HttpError(400, "Invalid order references");
  const orders = await Promise.all(refs.map((ref) => orderService.get(ref)));
  return Response.json({ orders: orders.filter((o) => o !== undefined).map(toPublicOrder) });
});

export const POST = handle(async (request: Request) => {
  const input = await parseBody(request, createOrderRequest);
  const idempotencyKey = request.headers.get("Idempotency-Key") ?? undefined;
  const { order, created } = await orderService.create(input, idempotencyKey);

  if (created && isSimulationEnabled()) simulatePayment(orderService, order);
  return Response.json({ ref: order.ref }, { status: created ? 201 : 200 });
});
