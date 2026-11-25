import { z } from "zod";
import { isOrderRef } from "@/core/orders";
import { handle, parseBody } from "@/server/lib/http";
import type { PaymentWorkflow } from "./payment-workflow";

/** MTN sends the whole transaction; we only read our own reference back (sent as externalId). */
const callbackSchema = z.object({
  externalId: z.string().refine(isOrderRef, "externalId is not an order reference"),
});

/**
 * MTN MoMo callback (PUT or POST to the X-Callback-Url). MTN does not sign callbacks, so the
 * reported status is ignored: the callback only triggers an immediate status query.
 */
export function createMtnCallbackHandler(workflow: Pick<PaymentWorkflow, "onMomoCallback">) {
  return handle(async (request: Request) => {
    const { externalId } = await parseBody(request, callbackSchema);
    await workflow.onMomoCallback(externalId);
    return Response.json({ ok: true });
  });
}
