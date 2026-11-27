import { isOrderRef } from "@/core/orders";
import { isLocalLightningAddress } from "@/core/trade/validation";
import { createOrderRequest } from "@/features/orders/order.contract";
import { isSimulationEnabled, scheduleSimulation } from "@/server/jobs/payment-simulation";
import { handle, HttpError, parseBody } from "@/server/lib/http";
import { jobScheduler, orderService, paymentWorkflow } from "@/server/orders";
import { providerConfig } from "@/server/providers";
import { toPublicOrder } from "@/server/orders/to-public-order";
import { enforceRateLimit } from "@/server/rate-limit";

const MAX_REFS = 50;

/** Batch lookup for the device's saved orders: ?refs=MOTC-AAA222,MOTC-BBB333. Unknown refs are omitted. */
export const GET = handle(async (request: Request) => {
  const refs = (new URL(request.url).searchParams.get("refs") ?? "").split(",").filter(Boolean);
  if (refs.length > MAX_REFS || !refs.every(isOrderRef)) throw new HttpError(400, "Invalid order references");
  const orders = await Promise.all(refs.map((ref) => orderService.get(ref)));
  return Response.json({ orders: orders.filter((o) => o !== undefined).map(toPublicOrder) });
});

export const POST = handle(async (request: Request) => {
  await enforceRateLimit(request, "orders");
  const input = await parseBody(request, createOrderRequest);
  // Local LNURL test servers (bun run lnurl:dev) only on regtest/testing setups.
  if (input.lightningAddress && isLocalLightningAddress(input.lightningAddress) && !providerConfig().LNURL_ALLOW_HTTP) {
    throw new HttpError(400, "Invalid Lightning address");
  }
  const idempotencyKey = request.headers.get("Idempotency-Key") ?? undefined;
  const { order, created } = await orderService.create(input, idempotencyKey);

  if (created) {
    // Mocks + simulator in dev; real provider jobs otherwise.
    await (isSimulationEnabled() ? scheduleSimulation(jobScheduler, order) : paymentWorkflow.start(order));
  }
  return Response.json({ ref: order.ref }, { status: created ? 201 : 200 });
});
