import { getRepositories } from "@/server/db/repositories";
import { singleton } from "@/server/lib/singleton";
import { paymentWorkflow } from "@/server/orders";
import { providerConfig } from "@/server/providers";
import { createCallbackHandler, type CallbackDeps } from "./callback-handler";
import type { CallbackSource } from "./callback-source";
import { airtelSource, blinkSource, mtnSource } from "./sources";

const deps = (): CallbackDeps =>
  singleton("callback-deps", () => ({
    events: getRepositories().events,
    workflow: paymentWorkflow,
    refForInvoice: (hash) => getRepositories().orders.findRefByInvoiceHash(hash),
  }));

const sources: Record<"mtn" | "airtel" | "blink", () => CallbackSource> = {
  mtn: () => mtnSource(providerConfig().MTN_CALLBACK_TOKEN),
  airtel: () => airtelSource(providerConfig().AIRTEL_CALLBACK_TOKEN),
  blink: () => blinkSource(providerConfig().BLINK_WEBHOOK_SECRET),
};

/** Route handler for one provider's callbacks (built lazily, so config is read at runtime). */
export const callbackRoute = (provider: keyof typeof sources) => (request: Request) =>
  singleton(`callback:${provider}`, () => createCallbackHandler(sources[provider](), deps()))(request);
