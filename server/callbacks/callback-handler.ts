import { handle, HttpError } from "@/server/lib/http";
import type { PaymentWorkflow } from "@/server/payments/payment-workflow";
import type { CallbackSource } from "./callback-source";
import type { ProviderEventRepository } from "./provider-event-repository";

export interface CallbackDeps {
  events: ProviderEventRepository;
  workflow: Pick<PaymentWorkflow, "onMomoCallback" | "onLightningCallback">;
  /** Lightning callbacks name an invoice; this finds its order. */
  refForInvoice: (paymentHash: string) => Promise<string | undefined>;
}

/**
 * One pipeline for every provider: authenticate → store raw event (dedupe) → queue an
 * immediate status query → 200. The callback's reported status is never trusted; only the
 * status query moves an order. Replies fast so providers don't retry needlessly.
 */
export function createCallbackHandler(source: CallbackSource, deps: CallbackDeps) {
  return handle(async (request: Request) => {
    const raw = await request.text();
    if (!source.authenticate(request, raw)) throw new HttpError(401, "Unauthenticated callback");

    let payload: unknown;
    try {
      payload = JSON.parse(raw);
    } catch {
      throw new HttpError(400, "Callback body is not JSON");
    }
    const parsed = source.parse(payload, request);
    if (!parsed) return Response.json({ ok: true, ignored: true });

    const orderRef = parsed.orderRef ?? (parsed.paymentHash ? await deps.refForInvoice(parsed.paymentHash) : undefined);
    const isNew = await deps.events.record({ provider: source.provider, eventId: parsed.eventId, payload, orderRef });
    if (!isNew) return Response.json({ ok: true, duplicate: true });

    if (orderRef) {
      await (source.kind === "momo" ? deps.workflow.onMomoCallback(orderRef) : deps.workflow.onLightningCallback(orderRef));
    }
    await deps.events.markProcessed(source.provider, parsed.eventId);
    return Response.json({ ok: true });
  });
}
