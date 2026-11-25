import { IllegalTransitionError, type Order, type OrderStatus } from "@/core/orders";
import { randomHex } from "@/server/lib/random";
import type { OrderPatch, OrderService } from "./order-service";

interface Step {
  afterMs: number;
  to: OrderStatus;
  reason: string;
  patch?: () => OrderPatch;
}

// Stands in for provider webhooks until real sandboxes are wired in.
const SCRIPTS: Record<Order["side"], Step[]> = {
  buy: [
    { afterMs: 6_000, to: "FUNDED", reason: "MoMo collection confirmed (simulated)" },
    { afterMs: 2_000, to: "PAYING_OUT", reason: "Paying Lightning address (simulated)" },
    { afterMs: 3_000, to: "COMPLETED", reason: "Lightning payment settled (simulated)", patch: () => ({ preimage: randomHex(32) }) },
  ],
  sell: [
    { afterMs: 15_000, to: "FUNDED", reason: "Invoice paid (simulated)" },
    { afterMs: 2_000, to: "PAYING_OUT", reason: "Sending MoMo disbursement (simulated)" },
    { afterMs: 3_000, to: "COMPLETED", reason: "Disbursement confirmed (simulated)" },
  ],
};

export const isSimulationEnabled = () =>
  process.env.MOTC_SIMULATE_PAYMENTS === "true" ||
  (process.env.NODE_ENV !== "production" && process.env.MOTC_SIMULATE_PAYMENTS !== "false");

/** Plays an order's happy path on timers. Stops quietly if the order moved elsewhere (e.g. expired). */
export function simulatePayment(service: OrderService, order: Order) {
  let delay = 0;
  for (const step of SCRIPTS[order.side]) {
    delay += step.afterMs;
    setTimeout(() => {
      service.advance(order.ref, step.to, step.reason, step.patch?.()).catch((error) => {
        if (!(error instanceof IllegalTransitionError)) console.error(error);
      });
    }, delay).unref?.();
  }
}
